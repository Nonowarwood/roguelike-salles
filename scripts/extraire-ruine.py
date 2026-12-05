"""Décor « ville en ruine » : « PSX Post-Apocalypse Asset & Building Pack »
(~/Desktop/3d/PSX_Apocalypse_GLB) vers public/sprites/ruine/.

Les modèles du pack sont déjà légers (40 à 600 triangles, style PSX) : on
les garde tels quels, avec leurs textures.
 - Lecture du .glb sans dépendance (struct) : positions, UV, triangles, et
   pour chaque primitive sa texture (par son nom : Textures/T_*.png).
 - Mise à l'échelle commune (ECHELLE blocs de 16 px par mètre), centrés en
   x et z, posés en y = 0 ; quarts de tour (`lacet`) au besoin.
 - Les textures utilisées (128 px) sont réduites à CASE px, ramenées à 16
   couleurs et rangées dans un atlas (atlas.png, 8 par rangée). Chaque
   triangle garde ses UV d'origine (elles peuvent dépasser 0-1 : le moteur
   les replie dans la case de sa texture, rendu/modele3d.js).
Sortie : modeles.json = { cases: [[u0, v0, du, dv]…], modeles: { nom: { s:
[x, y, z, u, v…] (sommets, blocs), f: [a, b, c, case…], taille: [x, y, z] } } }.

Aussi, pour le sol et les murs (rendu/sol-ruine.js, rendu/murs.js) :
 - sol-asphalte.png, sol-beton.png, sol-trottoir.png : textures de sol
   réduites à SOL px (elles se répètent, 16 couleurs) ;
 - detritus.png : petits décors au sol découpés dans T_Litter (détourés) ;
   detritus.json : leurs rectangles ;
 - murs.png : un gabarit de salle à la place de public/sprites/murs/salle.png
   (même découpe, CONFIG.murs) : briques, béton sur le dessus.

Usage : python3 scripts/extraire-ruine.py
"""
import io, json, math, os, struct
from PIL import Image, ImageFilter

PACK = os.path.expanduser('~/Desktop/3d/PSX_Apocalypse_GLB/')
RACINE = os.path.join(os.path.dirname(__file__), '..')
SORTIE = os.path.join(RACINE, 'public', 'sprites', 'ruine')
ECHELLE = 1.2  # blocs par mètre
CASE = 32  # px d'une texture dans l'atlas
SOL = 48  # px d'une texture de sol (trois tuiles)

# nom du jeu -> (fichier, options) ; 'lacet' : quarts de tour
MODELES = {
    'sacs': ('Fort_SandbagWall_Straight', {}),
    'sacsCoin': ('Fort_SandbagWall_Corner', {}),
    'barriere': ('Fort_JerseyBarrier', {}),
    'barricade': ('Fort_ScrapBarricade', {}),
    'pneus': ('Street_TireStack', {}),
    'baril': ('Prop_HazmatBarrel', {}),
    'barils': ('Prop_HazmatBarrel_Cluster', {}),
    'benne': ('Street_Dumpster_Rusted', {}),
    'voiture': ('Veh_Sedan_Teal', {'lacet': 1}),
    'voitureBrulee': ('Veh_Sedan_Red_Burned', {'lacet': 1}),
    'distributeur': ('Prop_VendingMachine', {}),
    'generateur': ('Prop_Generator_Scrap', {}),
    'munitions': ('Prop_AmmoBox_Military', {}),
    'cantine': ('Prop_Footlocker_Steel', {}),
    'gravats': ('Nature_RubbleMound', {}),
    'arbre': ('Nature_DeadTree_Gnarled', {}),
    'caddie': ('Prop_ShoppingCart_Rusted', {}),
    'cabine': ('Struct_BusStop_Shelter', {}),
}


def lire_glb(chemin):
    b = open(chemin, 'rb').read()
    lj = struct.unpack_from('<I', b, 12)[0]
    J = json.loads(b[20:20 + lj])
    p = 20 + lj
    lb = struct.unpack_from('<I', b, p)[0]
    BIN = b[p + 8:p + 8 + lb]

    def acces(i):
        A = J['accessors'][i]
        V = J['bufferViews'][A['bufferView']]
        n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[A['type']]
        f = {5126: 'f', 5125: 'I', 5123: 'H', 5121: 'B'}[A['componentType']]
        taille = struct.calcsize('<' + f)
        pas = V.get('byteStride', n * taille)
        o = V.get('byteOffset', 0) + A.get('byteOffset', 0)
        cnt = A['count']
        if pas == n * taille:
            vals = struct.unpack_from('<' + f * (n * cnt), BIN, o)
            return [vals[k * n:(k + 1) * n] for k in range(cnt)] if n > 1 else list(vals)
        return [struct.unpack_from('<' + f * n, BIN, o + k * pas) for k in range(cnt)]

    prims = []
    for m in J['meshes']:
        for pr in m['primitives']:
            pos = acces(pr['attributes']['POSITION'])
            uv = acces(pr['attributes']['TEXCOORD_0']) if 'TEXCOORD_0' in pr['attributes'] else [(0, 0)] * len(pos)
            idx = acces(pr['indices']) if 'indices' in pr else list(range(len(pos)))
            mat = J['materials'][pr['material']] if 'material' in pr else {}
            pbr = mat.get('pbrMetallicRoughness', {})
            tex = None
            if 'baseColorTexture' in pbr:
                im = J['images'][J['textures'][pbr['baseColorTexture']['index']]['source']]
                tex = im.get('name') or im.get('uri')
            prims.append((pos, uv, idx, tex, pbr.get('baseColorFactor', [1, 1, 1, 1])))
    return prims


def texture(nom, facteur):
    im = Image.open(os.path.join(PACK, 'Textures', nom + '.png')).convert('RGBA')
    if facteur[:3] != [1, 1, 1]:
        r, g, b, a = im.split()
        r, g, b = [c.point(lambda v, k=k: min(255, round(v * k))) for c, k in zip((r, g, b), facteur[:3])]
        im = Image.merge('RGBA', (r, g, b, a))
    return im


def pixeliser(im, taille, couleurs=16):
    """Réduit et ramène à `couleurs` couleurs (l'alpha : tout ou rien)."""
    p = im.resize(taille, Image.LANCZOS)
    a = p.getchannel('A').point(lambda v: 255 if v >= 110 else 0)
    q = p.convert('RGB').quantize(couleurs, method=Image.Quantize.MEDIANCUT).convert('RGB')
    q.putalpha(a)
    return q


os.makedirs(SORTIE, exist_ok=True)

# --- Modèles et atlas ---
cases = {}  # (nom de texture, facteur) -> numéro
images = []
modeles = {}
for nom, (fichier, opts) in MODELES.items():
    prims = lire_glb(PACK + 'GLB/' + fichier + '.glb')
    sommets = []
    faces = []
    for pos, uv, idx, tex, fac in prims:
        cle = (tex, tuple(fac))
        if cle not in cases:
            cases[cle] = len(images)
            images.append(pixeliser(texture(tex, list(fac)), (CASE, CASE)) if tex else Image.new('RGBA', (CASE, CASE), tuple(round(c * 255) for c in fac)))
        base = len(sommets)
        for (x, y, z), (u, v) in zip(pos, uv):
            for _ in range(opts.get('lacet', 0) % 4):
                x, z = -z, x
            sommets.append([x * ECHELLE, y * ECHELLE, z * ECHELLE, u, v])
        for k in range(0, len(idx) - 2, 3):
            faces.append((base + idx[k], base + idx[k + 1], base + idx[k + 2], cases[cle]))
    xs = [s[0] for s in sommets]
    ys = [s[1] for s in sommets]
    zs = [s[2] for s in sommets]
    cx = (min(xs) + max(xs)) / 2
    cz = (min(zs) + max(zs)) / 2
    y0 = min(ys)
    s = []
    for x, y, z, u, v in sommets:
        s += [round(x - cx, 3), round(y - y0, 3), round(z - cz, 3), round(u, 4), round(v, 4)]
    f = [n for t in faces for n in t]
    taille = [round(max(xs) - min(xs), 3), round(max(ys) - y0, 3), round(max(zs) - min(zs), 3)]
    modeles[nom] = {'s': s, 'f': f, 'taille': taille}
    print(f'{nom:14s} {fichier:28s} {len(faces):4d} triangles  taille (blocs) {taille}')

COL = 8
rangs = math.ceil(len(images) / COL)
atlas = Image.new('RGBA', (COL * CASE, rangs * CASE))
liste = []
for i, im in enumerate(images):
    atlas.paste(im, ((i % COL) * CASE, (i // COL) * CASE))
    liste.append([round((i % COL) / COL, 6), round((i // COL) / rangs, 6), round(1 / COL, 6), round(1 / rangs, 6)])
atlas.save(os.path.join(SORTIE, 'atlas.png'))
with open(os.path.join(SORTIE, 'modeles.json'), 'w') as fo:
    json.dump({'cases': liste, 'modeles': modeles}, fo, separators=(',', ':'))
print('atlas', atlas.size, len(images), 'textures')

# --- Sols ---
# (contraste réduit : un sol calme, sur lequel les obstacles se détachent)
from PIL import ImageEnhance
for nom, tex, k in [('asphalte', 'T_AsphaltCracked', 0.55), ('beton', 'T_ConcreteRuined', 0.6), ('trottoir', 'T_SidewalkWasteland', 0.8)]:
    im = texture(tex, [1, 1, 1])
    im = Image.merge('RGBA', (*ImageEnhance.Contrast(im.convert('RGB')).enhance(k).split(), im.getchannel('A')))
    pixeliser(im, (SOL, SOL)).save(os.path.join(SORTIE, f'sol-{nom}.png'))


# --- Petits décors au sol : morceaux détourés d'une texture ---
def decouper(tex, hauteur, mini=40):
    im = texture(tex, [1, 1, 1])
    W, H = im.size
    A = im.getchannel('A').load()
    vu = [[False] * W for _ in range(H)]
    morceaux = []
    for y in range(H):
        for x in range(W):
            if vu[y][x] or A[x, y] < 110:
                continue
            pile = [(x, y)]
            vu[y][x] = True
            x0 = x1 = x
            y0 = y1 = y
            n = 0
            while pile:
                px, py = pile.pop()
                n += 1
                x0, x1, y0, y1 = min(x0, px), max(x1, px), min(y0, py), max(y1, py)
                for qx, qy in ((px + 1, py), (px - 1, py), (px, py + 1), (px, py - 1), (px + 1, py + 1), (px - 1, py - 1), (px + 1, py - 1), (px - 1, py + 1)):
                    if 0 <= qx < W and 0 <= qy < H and not vu[qy][qx] and A[qx, qy] >= 110:
                        vu[qy][qx] = True
                        pile.append((qx, qy))
            if n >= mini:
                morceaux.append((x0, y0, x1 + 1, y1 + 1))
    sorties = []
    for b in morceaux:
        m = im.crop(b)
        k = hauteur / 128
        t = (max(2, round(m.width * k)), max(2, round(m.height * k)))
        sorties.append(pixeliser(m, t, 12))
    return sorties


def planche(nom, morceaux):
    L = sum(m.width + 1 for m in morceaux)
    H = max(m.height for m in morceaux)
    p = Image.new('RGBA', (L, H))
    rects = []
    x = 0
    for m in morceaux:
        p.paste(m, (x, 0))
        rects.append([x, 0, m.width, m.height])
        x += m.width + 1
    p.save(os.path.join(SORTIE, nom + '.png'))
    with open(os.path.join(SORTIE, nom + '.json'), 'w') as fo:
        json.dump(rects, fo)
    print(nom, len(rects), 'morceaux')


planche('detritus', decouper('T_Litter', 22))

# --- Gabarit des murs (même découpe que public/sprites/murs/salle.png) ---
modele = Image.open(os.path.join(RACINE, 'public', 'sprites', 'murs', 'salle.png')).convert('RGBA')
GW, GH = modele.size
brique = pixeliser(texture('T_BrickRuined', [1, 1, 1]), (40, 40))
dessus = pixeliser(texture('T_ConcreteStained', [0.62, 0.6, 0.6]), (48, 48))
bandeau = pixeliser(texture('T_ConcreteRuined', [0.85, 0.83, 0.8]), (48, 48))


# Briques dessinées au pixel : 8 × 4 px, joints d'un pixel, rangées
# décalées ; couleur par brique (rouges passés), arête claire en haut, plus
# sombre en bas ; quelques briques manquantes, de la suie par endroits
# (le noir de T_BrickScorched)
import random
_h = random.Random(7)
ROUGES = [(122, 59, 44), (138, 70, 50), (107, 51, 38), (147, 77, 54), (94, 46, 36), (128, 66, 52)]
JOINT = (58, 50, 46)
suie = texture('T_BrickScorched', [1, 1, 1]).resize((48, 48), Image.LANCZOS).convert('L')
_briques = {}


def briques(x, y):
    rang = y // 5
    dx = (x + (4 if rang % 2 else 0))
    col = dx // 8
    if y % 5 == 4 or dx % 8 == 7:
        c = JOINT
    else:
        cle = (rang, col)
        if cle not in _briques:
            r = _h.random()
            _briques[cle] = (None if r < 0.04 else ROUGES[_h.randrange(len(ROUGES))], 0.9 + 0.2 * _h.random())
        base, k = _briques[cle]
        if base is None:
            return (36, 29, 28, 255)  # brique tombée
        ly = y % 5
        k *= 1.15 if ly == 0 else 0.85 if ly == 3 else 1
        k *= 0.94 + 0.12 * ((x * 7 + y * 13) % 5) / 4
        c = tuple(min(255, round(v * k)) for v in base)
    s = suie.getpixel((x % 48, y % 48)) / 255
    k = 0.55 + 0.45 * min(1, s * 2.2)
    return tuple(round(v * k) for v in c) + (255,)


def tuile(im, x, y):
    return im.getpixel((x % im.width, y % im.height))


g = Image.new('RGBA', (GW, GH))
P = g.load()
for y in range(GH):
    for x in range(GW):
        cote = x < 16 or x >= GW - 16
        if cote or y < 16 or y >= 129 or 48 <= y < 80:
            c = tuile(dessus, x, y)  # dessus du mur (vu d'en haut)
        elif 16 <= y < 48:
            c = tuile(bandeau, x, y)  # bandeau de béton en haut de la face
            if y >= 45:
                c = tuple(round(v * 0.55) for v in c[:3]) + (255,)  # (son ombre sur les briques)
        else:
            # Face de briques, plus sombre vers le haut, plinthe sombre en bas
            c = briques(x, y - 80)
            k = 0.7 + 0.3 * (y - 80) / 49
            if y >= 125:
                c = tuile(bandeau, x, y)
                k = 0.5
            c = tuple(round(v * k) for v in c[:3]) + (255,)
        P[x, y] = c if modele.getpixel((x, y))[3] else (0, 0, 0, 0)
# Arêtes : le bord du dessus des murs (un pixel clair), comme le gabarit d'origine
for x in range(GW):
    for y in (15, 128):
        if P[x, y][3]:
            P[x, y] = tuple(min(255, round(v * 1.35)) for v in P[x, y][:3]) + (255,)
for y in range(GH):
    for x in (15, GW - 16):
        if P[x, y][3] and (y >= 48):
            P[x, y] = tuple(min(255, round(v * 1.35)) for v in P[x, y][:3]) + (255,)
g.save(os.path.join(SORTIE, 'murs.png'))

with open(os.path.join(SORTIE, 'LICENCE.txt'), 'w') as fo:
    fo.write("""« PSX Post-Apocalypse Asset & Building Pack » : modèles, textures (usage
personnel et commercial, sans crédit obligatoire ; interdit de revendre ou de
redistribuer les modèles et textures bruts, seuls ou dans un autre pack).
Ici : textures réduites (32 / 48 px, 16 couleurs), modèles convertis pour
le jeu (scripts/extraire-ruine.py).
""")
print('écrit dans', SORTIE)
