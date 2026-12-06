"""Meubles de la boutique et de la planque : « Interiors: Shop, Bar, Casino &
Office - 80 3D Props » d'Akuyzer (~/Desktop/3d/neon-signs-shopfront-pack-glb-fbx,
GLB) vers public/sprites/boutique/.

Les modèles du pack sont lourds (70 000 à 1 200 000 sommets, textures PBR de
2048 px) : on les ramène à la taille du jeu.
 - Lecture du .glb sans dépendance (struct) : positions, UV, triangles, et
   la texture de couleur de base (JPEG, lue avec PIL).
 - Mise à l'échelle (HAUT : hauteur voulue en blocs de 16 px), centrés en x
   et z, posés en y = 0.
 - Réduction par grille : les sommets d'une même case (GRILLE blocs, ~2 px du
   jeu) sont fondus en un seul ; les triangles qui s'écrasent disparaissent,
   les doublons aussi. Chaque triangle restant prend la couleur moyenne de la
   texture sous les triangles d'origine (pondérée par leur aire).
 - Les couleurs de tous les modèles sont ramenées à une palette commune
   (palette.png, 16 × 16 : une couleur par texel) ; chaque face pointe le
   centre de son texel.
Sortie : boutique.json = { modeles: { nom: { s: [x, y, z…] (sommets, blocs),
f: [a, b, c, couleur…] (triangles), taille: [x, y, z] } } }, que le jeu
déplie en faces [x, y, z, u, v] pour rendu/modele3d.js ; palette.png ;
LICENCE.txt.

Usage : python3 scripts/extraire-boutique.py (tous les modèles : la palette est commune)
"""
import io, json, math, os, struct
from PIL import Image

PACK = os.path.expanduser('~/Desktop/3d/neon-signs-shopfront-pack-glb-fbx/GLB/')
SORTIE = os.path.join(os.path.dirname(__file__), '..', 'public', 'sprites', 'boutique')
GRILLE = 1 / 8  # blocs (2 px du jeu)

# nom du jeu -> (fichier, hauteur voulue en blocs, options)
# Options : 'lacet' (quart de tours autour de la verticale, pour qu'il nous
# fasse face), 'clair' (gamma < 1 : couleurs éclaircies), 'sature' (×),
# 'sansSocle' (blocs : les triangles tout entiers sous cette hauteur, une
# plaque claire livrée sous le modèle, sont retirés ; le jeu dessine sa
# propre ombre).
MODELES = {
    'comptoir': ('bank_counter', 2.8, {'lacet': 1}),
    'caisse': ('vintage_cash_register', 1.1, {'lacet': 1}),
    'machineASous': ('slot_machine', 2.6, {'lacet': 1}),
    'fauteuil': ('leather_armchair', 1.5, {'sansSocle': 0.1}),
    'jukebox': ('retro_jukebox', 2.5, {}),
    'arcade': ('arcade_cabinet_2', 2.8, {'lacet': 1}),
    'aquarium': ('aquarium', 1.9, {}),
    'liasses': ('money_bundle', 0.7, {'lacet': 1, 'sature': 1.15}),
    'etabli': ('wooden_desk', 1.7, {}),  # (l'établi : on y améliore ses armes)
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

    sommets, uvs, tris = [], [], []
    for m in J['meshes']:
        for pr in m['primitives']:
            base = len(sommets)
            sommets += acces(pr['attributes']['POSITION'])
            uvs += acces(pr['attributes']['TEXCOORD_0'])
            idx = acces(pr['indices'])
            tris += [(base + idx[k], base + idx[k + 1], base + idx[k + 2]) for k in range(0, len(idx), 3)]
    mat = J['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']
    im = J['images'][J['textures'][mat]['source']]
    V = J['bufferViews'][im['bufferView']]
    tex = Image.open(io.BytesIO(BIN[V.get('byteOffset', 0):V.get('byteOffset', 0) + V['byteLength']])).convert('RGB')
    return sommets, uvs, tris, tex


def reduire(nom, fichier, haut, opts):
    S, UV, T, tex = lire_glb(PACK + fichier + '.glb')
    # Quart de tours
    for _ in range(opts.get('lacet', 0) % 4):
        S = [(-z, y, x) for x, y, z in S]
    xs = [s[0] for s in S]
    ys = [s[1] for s in S]
    zs = [s[2] for s in S]
    k = haut / (max(ys) - min(ys))
    cx = (min(xs) + max(xs)) / 2
    cz = (min(zs) + max(zs)) / 2
    y0 = min(ys)
    P = [((x - cx) * k, (y - y0) * k, (z - cz) * k) for x, y, z in S]
    taille = [round((max(xs) - min(xs)) * k, 3), round(haut, 3), round((max(zs) - min(zs)) * k, 3)]

    # Grille : un sommet par case
    cases = {}
    rep = []
    somme = []
    for x, y, z in P:
        c = (round(x / GRILLE), round(y / GRILLE), round(z / GRILLE))
        i = cases.get(c)
        if i is None:
            i = cases[c] = len(somme)
            somme.append([0.0, 0.0, 0.0, 0])
        s = somme[i]
        s[0] += x
        s[1] += y
        s[2] += z
        s[3] += 1
        rep.append(i)
    # Triangles restants et leur couleur (moyenne pondérée par l'aire)
    px = tex.load()
    W, H = tex.size
    gamma = opts.get('clair', 1)
    sat = opts.get('sature', 1)
    faces = {}
    socle = opts.get('sansSocle', 0)
    for a, b, c in T:
        A, B, C = rep[a], rep[b], rep[c]
        if A == B or B == C or A == C:
            continue
        if socle and max(P[a][1], P[b][1], P[c][1]) < socle:
            continue
        cle = tuple(sorted((A, B, C)))
        pa, pb, pc = P[a], P[b], P[c]
        ux, uy, uz = pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]
        vx, vy, vz = pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]
        aire = math.sqrt((uy * vz - uz * vy) ** 2 + (uz * vx - ux * vz) ** 2 + (ux * vy - uy * vx) ** 2) + 1e-9
        u = (UV[a][0] + UV[b][0] + UV[c][0]) / 3 % 1
        v = (UV[a][1] + UV[b][1] + UV[c][1]) / 3 % 1
        r, g, bl = px[min(W - 1, int(u * W)), min(H - 1, int(v * H))]
        f = faces.get(cle)
        if f is None:
            faces[cle] = [(A, B, C), r * aire, g * aire, bl * aire, aire]
        else:
            f[1] += r * aire
            f[2] += g * aire
            f[3] += bl * aire
            f[4] += aire

    def teinte(r, g, b):
        r, g, b = [255 * (c / 255) ** gamma for c in (r, g, b)]
        m = (r + g + b) / 3
        return tuple(max(0, min(255, round(m + (c - m) * sat))) for c in (r, g, b))

    # Sommets utilisés, renumérotés
    utiles = {}
    sommets = []
    tris = []
    for (A, B, C), r, g, b, aire in faces.values():
        idx = []
        for i in (A, B, C):
            if i not in utiles:
                utiles[i] = len(utiles)
                s = somme[i]
                sommets += [round(s[0] / s[3], 3), round(s[1] / s[3], 3), round(s[2] / s[3], 3)]
            idx.append(utiles[i])
        tris.append((idx, teinte(r / aire, g / aire, b / aire)))
    print(f'{nom:13s} {fichier:24s} {len(T):8d} → {len(tris):5d} triangles  taille (blocs) {taille}')
    return {'sommets': sommets, 'tris': tris, 'taille': taille}


os.makedirs(SORTIE, exist_ok=True)
chemin_json = os.path.join(SORTIE, 'boutique.json')
res = {n: reduire(n, *M) for n, M in MODELES.items()}

# Palette commune (256 couleurs), tirée des faces de tous les modèles
toutes = [c for r in res.values() for _, c in r['tris']]
im = Image.new('RGB', (len(toutes), 1))
im.putdata(toutes)
q = im.quantize(colors=256, method=Image.Quantize.MEDIANCUT)
pal = q.getpalette()[:256 * 3]
idx = list(q.getdata())
tex = Image.new('RGB', (16, 16))
tex.putdata([tuple(pal[i * 3:i * 3 + 3]) for i in range(256)])
modeles = {}
k = 0
for n, r in res.items():
    f = []
    for t, _ in r['tris']:
        f += t + [idx[k]]
        k += 1
    modeles[n] = {'s': r['sommets'], 'f': f, 'taille': r['taille']}
tex.save(os.path.join(SORTIE, 'palette.png'))
with open(chemin_json, 'w') as fo:
    json.dump({'modeles': modeles}, fo, separators=(',', ':'))
with open(os.path.join(SORTIE, 'LICENCE.txt'), 'w') as fo:
    fo.write("""« Interiors: Shop, Bar, Casino & Office - 80 3D Props » par Akuyzer
(modèles générés avec Tripo3D, préparés par Akuyzer). Utilisables dans des
projets personnels et commerciaux ; les fichiers d'origine ne doivent pas
être revendus ni redistribués tels quels. Ici : maillages réduits et couleurs
aplaties pour le jeu (scripts/extraire-boutique.py).
""")
print('écrit', chemin_json, os.path.getsize(chemin_json) // 1024, 'Ko')
