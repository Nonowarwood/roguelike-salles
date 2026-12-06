"""Meubles de bureau en 3D (modèles gratuits de Sketchfab, téléchargés en .glb
dans ~/Desktop/sketchfab/) vers public/sprites/bureau3d/, pour les étages de
la tour de bureaux (jeu/decor.js, rendu/ruine.js : même format que les
modèles de la ville en ruine).

 - Lecture du .glb sans dépendance (struct) : l'arbre des nœuds (matrices ou
   translation / rotation / échelle), positions, UV, triangles ; pour chaque
   primitive sa texture de couleur (intégrée au .glb) et sa couleur de base
   (linéaire → sRVB). Les matériaux transparents sans texture (vitres) sont
   laissés de côté : ils cacheraient ce qu'il y a derrière.
 - Chaque modèle est mis à la `hauteur` voulue (mètres, ECHELLE blocs de
   16 px par mètre, comme la ruine), centré en x et z, posé en y = 0 ;
   `lacet` : quarts de tour (dans le sens du moteur, rendu/modele3d.js) pour
   qu'il nous montre sa face ; `z` : profondeur × (la tour d'ordinateur
   devenue baie de serveurs) ; `noeuds` : ne garder que ces nœuds (un modèle
   d'un pack qui en contient plusieurs) ; `sature` : saturation × de ses
   textures (le classeur turquoise, vu d'en haut, faisait une flaque).
 - Les textures sont réduites à CASE px, ramenées à 24 couleurs et rangées
   dans un atlas.
Sortie : modeles.json = { cases, modeles: { nom: { s, f, taille } } } et
atlas.png ; src/jeu/tailles-bureau3d.js : leurs tailles, pour poser les
obstacles (jeu/ruine.js) ; SOURCE.txt : auteurs et licences (CC BY : à
créditer).

Et le décor de chaque service de la tour (CONFIG.decors) :
 - murs-<service>.png : un gabarit de salle à la place de
   public/sprites/murs/salle.png (même découpe, CONFIG.murs). Le dessus des
   murs est le bleu nuit de la planque (le même dans toute la tour) ; la
   face change d'un service à l'autre ;
 - sol-<service>-<sorte>.png : les dalles de la planque (« Worn Beige
   Floor », public/sprites/bureau/sol-*.png) repeintes (la salle de pause
   garde les dalles beiges d'origine).

Usage : python3 scripts/extraire-bureau3d.py [--voir]  (--voir : les tailles
brutes, sans rien écrire)
"""
import io, json, math, os, struct, sys
from PIL import Image, ImageEnhance

PACK = os.path.expanduser('~/Desktop/sketchfab/')
RACINE = os.path.join(os.path.dirname(__file__), '..')
SORTIE = os.path.join(RACINE, 'public', 'sprites', 'bureau3d')
ECHELLE = 1.6  # blocs par mètre (plus que la ruine : à côté des cartons, du héros)
CASE = 64  # px d'une texture dans l'atlas

# nom du jeu -> (fichier, hauteur en m, options)
MODELES = {
    'casiers': ('cabinets', 1.85, {'lacet': 3}),
    'classeur': ('old_filing_cabinet', 1.0, {'sature': 0.35}),
    'etagere': ('psx_old_metal_shelf', 1.1, {}),
    'etagereHaute': ('low-poly_metal_shelf', 1.9, {'lacet': 1}),
    'papiers': ('paper_stack', 0.4, {}),
    'vestiaire': ('dirty_locker_256x256_retro', 1.8, {'noeuds': ['Locker']}),
    'bureauMetal': ('old_metal_table_low_poly', 0.78, {'lacet': 3}),
    'bureauBleu': ('office_table', 0.78, {}),
    'chaise': ('psx_office_chair', 1.1, {}),
    'ecranTour': ('retro_monitor__pc_tower__psx_style', 0.45, {}),
    'ordinateur': ('psx_retro_computer', 0.45, {'noeuds': ['RetroComputer', 'RetroKeyboard', 'RetroMonitor', 'RetroMouse']}),
    'plante': ('office_plants_pack_lowpoly', 1.1, {'noeuds': ['Boxwood1']}),
    'haie': ('office_plants_pack_lowpoly', 0.9, {'noeuds': ['boxwood3'], 'lacet': 1}),
    'planteHaute': ('office_plants_pack_lowpoly', 1.6, {'noeuds': ['Boxwood4']}),
    'distributeur': ('90s_retro_vending_machine', 1.85, {'lacet': 3}),
    'distributeurRouge': ('vending_machine_-_ps1_low_poly', 1.85, {}),
    'canape': ('sofa', 0.85, {}),
    'imprimante': ('printer', 0.4, {}),
    'serveur': ('old_computer_tower-01', 1.9, {'z': 0.45}),
    'bureauPC': ('desk_and_pc', 1.25, {'lacet': 3}),
}

SOURCES = {
    'cabinets': ('Cabinets', 'lagesnpiet', 'CC BY 4.0', '0510bb5872b54e53a4204d1728e1db07'),
    'old_filing_cabinet': ('Old Filing Cabinet', 'mikelkel2', 'CC BY 4.0', '89729ff6718840d6a10e5ea20d6904ce'),
    'psx_old_metal_shelf': ('psx old metal shelf', 'BrainsickGames', 'CC BY 4.0', 'f07241b5d17641bfbb88b91d7c578a97'),
    'low-poly_metal_shelf': ('Low-Poly Metal Shelf', 'Ronstu', 'CC BY 4.0', 'd9f0169a2a254d5a8668d4cf598c743e'),
    'paper_stack': ('Paper Stack', 'SketchyB0t_3D_Fabrication', 'Sketchfab Standard', '1196e5db893e4f7c89d7927ab943e99a'),
    'dirty_locker_256x256_retro': ('Dirty Locker (256x256 Retro)', 'xylvnking', 'CC BY 4.0', '1a7f6eb46ebc452a9b6d33ffc05f5bca'),
    'old_metal_table_low_poly': ('Old Metal Table (Low Poly)', 'berkgedik', 'CC BY 4.0', '92a14c8d231b4812bc7b97d03da6ddd9'),
    'office_table': ('Office Table', 'juliantannic', 'CC BY 4.0', '6378e0c1ca9a4a4aa2ed638419eb6fde'),
    'psx_office_chair': ('PSX Office Chair', 'emnix', 'CC BY 4.0', '715256fa219e46ef9e793f2a06f04904'),
    'retro_monitor__pc_tower__psx_style': ('Retro Monitor & PC Tower | PSX Style', '410prod', 'CC BY 4.0', '36b9d8a6018c493282916df39e149365'),
    'psx_retro_computer': ('PSX Retro Computer', 'Tomitos_', 'CC BY 4.0', '7e7f8a9dfa1f4b34abde94bb02b9f46c'),
    'office_plants_pack_lowpoly': ('Office Plants pack LOWPOLY', 'evan4129', 'CC BY 4.0', '7e55084ba28e49adaa8c22a817863475'),
    '90s_retro_vending_machine': ('90s Retro Vending Machine', 'MadeByYeshe', 'CC BY 4.0', 'dfd9838c7475422099d8d435d08102fe'),
    'vending_machine_-_ps1_low_poly': ('Vending Machine - PS1 Low Poly', 'wersaus33', 'CC BY 4.0', '1dd16274855e4da7b6dc332a30bf438c'),
    'sofa': ('Sofa', 'MaX3Dd', 'Sketchfab Standard', '8a89fc765c5f406f87b7ee93ba253f67'),
    'printer': ('Printer', 'igor-tkachenko', 'CC BY 4.0', '235b537091e54281ada1ba3692816e0b'),
    'old_computer_tower-01': ('Old Computer Tower-01', 'SketchyB0t_3D_Fabrication', 'CC BY 4.0', 'e274624ab21b4e63a65709ed30e387b2'),
    'desk_and_pc': ('desk and pc', 'linus1178', 'CC BY 4.0', '76f7abaa49014cc8a9e2aab39cabf628'),
}


# --- Matrices 4 × 4 (listes de 16, colonne par colonne comme glTF) ---
def mul(a, b):
    return [sum(a[r + 4 * k] * b[k + 4 * c] for k in range(4)) for c in range(4) for r in range(4)]


def trs(n):
    if 'matrix' in n:
        return list(n['matrix'])
    tx, ty, tz = n.get('translation', [0, 0, 0])
    qx, qy, qz, qw = n.get('rotation', [0, 0, 0, 1])
    sx, sy, sz = n.get('scale', [1, 1, 1])
    R = [1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy + qz * qw), 2 * (qx * qz - qy * qw),
         2 * (qx * qy - qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz + qx * qw),
         2 * (qx * qz + qy * qw), 2 * (qy * qz - qx * qw), 1 - 2 * (qx * qx + qy * qy)]
    return [R[0] * sx, R[1] * sx, R[2] * sx, 0, R[3] * sy, R[4] * sy, R[5] * sy, 0, R[6] * sz, R[7] * sz, R[8] * sz, 0, tx, ty, tz, 1]


def appliquer(M, p):
    x, y, z = p
    return (M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14])


def lin_srvb(c):
    return round(255 * (c ** (1 / 2.2) if c > 0 else 0))


def lire_glb(chemin, garder=None):
    b = open(chemin, 'rb').read()
    lj = struct.unpack_from('<I', b, 12)[0]
    J = json.loads(b[20:20 + lj])
    p = 20 + lj
    lb = struct.unpack_from('<I', b, p)[0]
    BIN = b[p + 8:p + 8 + lb]

    def vue(i):
        V = J['bufferViews'][i]
        o = V.get('byteOffset', 0)
        return BIN[o:o + V['byteLength']]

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

    images = {}

    def image(t):
        src = J['textures'][t]['source']
        if src not in images:
            I = J['images'][src]
            images[src] = Image.open(io.BytesIO(vue(I['bufferView']))).convert('RGBA')
        return src, images[src]

    prims = []

    def visiter(ni, M, garde):
        n = J['nodes'][ni]
        M = mul(M, trs(n))
        garde = garde or (garder is None) or (n.get('name') in garder)
        if 'mesh' in n and garde:
            for pr in J['meshes'][n['mesh']]['primitives']:
                if pr.get('mode', 4) != 4:
                    continue
                pos = [appliquer(M, q) for q in acces(pr['attributes']['POSITION'])]
                uv = acces(pr['attributes']['TEXCOORD_0']) if 'TEXCOORD_0' in pr['attributes'] else [(0.5, 0.5)] * len(pos)
                idx = acces(pr['indices']) if 'indices' in pr else list(range(len(pos)))
                mat = J['materials'][pr['material']] if 'material' in pr else {}
                pbr = mat.get('pbrMetallicRoughness', {})
                fac = pbr.get('baseColorFactor', [1, 1, 1, 1])
                tex = image(pbr['baseColorTexture']['index']) if 'baseColorTexture' in pbr else None
                if tex is None and (mat.get('alphaMode') == 'BLEND' or 'KHR_materials_transmission' in mat.get('extensions', {})):
                    continue  # (vitre)
                prims.append((pos, uv, idx, tex, fac, mat.get('name')))
        for c in n.get('children', []):
            visiter(c, M, garde)

    I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    for r in J['scenes'][J.get('scene', 0)]['nodes']:
        visiter(r, I, False)
    return prims


def pixeliser(im, taille, couleurs=24):
    """Réduit, éclaircit (les textures du pack sont sombres : sous la lumière
    du jeu, les meubles devenaient des blocs noirs), ramène à `couleurs`."""
    p = im.resize(taille, Image.LANCZOS)
    a0 = p.getchannel('A')
    rgb = ImageEnhance.Contrast(ImageEnhance.Brightness(p.convert('RGB')).enhance(1.35)).enhance(1.15)
    p = rgb.convert('RGBA')
    p.putalpha(a0)
    a = p.getchannel('A').point(lambda v: 255 if v >= 110 else 0)
    q = p.convert('RGB').quantize(couleurs, method=Image.Quantize.MEDIANCUT).convert('RGB')
    q.putalpha(a)
    return q


def main():
    voir = '--voir' in sys.argv
    if not voir:
        os.makedirs(SORTIE, exist_ok=True)
    cases = {}
    images = []
    modeles = {}
    for nom, (fichier, hauteur, opts) in MODELES.items():
        prims = lire_glb(PACK + fichier + '.glb', opts.get('noeuds'))
        tous = [q for pr in prims for q in pr[0]]
        xs, ys, zs = zip(*tous)
        brut = (max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs))
        if voir:
            print(f'{nom:18s} {len(prims):2d} prims  brut {tuple(round(v, 3) for v in brut)}  mats {[pr[5] for pr in prims]}')
            continue
        k = hauteur * ECHELLE / brut[1]
        cx = (min(xs) + max(xs)) / 2
        cz = (min(zs) + max(zs)) / 2
        y0 = min(ys)
        sommets = []
        faces = []
        for pos, uv, idx, tex, fac, _ in prims:
            cle = (fichier, tex[0] if tex else None, tuple(fac))
            if cle not in cases:
                cases[cle] = len(images)
                if tex:
                    im = tex[1]
                    if fac[:3] != [1, 1, 1]:
                        r, g, b_, a = im.split()
                        r, g, b_ = [c.point(lambda v, f=f: min(255, round(v * f))) for c, f in zip((r, g, b_), fac[:3])]
                        im = Image.merge('RGBA', (r, g, b_, a))
                    if 'sature' in opts:
                        a = im.getchannel('A')
                        im = ImageEnhance.Color(im.convert('RGB')).enhance(opts['sature']).convert('RGBA')
                        im.putalpha(a)
                    images.append(pixeliser(im, (CASE, CASE)))
                else:
                    images.append(Image.new('RGBA', (CASE, CASE), tuple(min(255, round(lin_srvb(c) * 1.2 + 12)) for c in fac[:3]) + (255,)))
            base = len(sommets)
            for (x, y, z), (u, v) in zip(pos, uv):
                x, y, z = (x - cx) * k, (y - y0) * k, (z - cz) * k
                for _ in range((4 - opts.get('lacet', 0)) % 4):
                    x, z = -z, x
                sommets.append([x, y, z * opts.get('z', 1), u, v])
            for t in range(0, len(idx) - 2, 3):
                faces.append((base + idx[t], base + idx[t + 1], base + idx[t + 2], cases[cle]))
        s = [round(v, 3 if i % 5 < 3 else 4) for q in sommets for i, v in enumerate(q)]
        xs2 = [q[0] for q in sommets]
        zs2 = [q[2] for q in sommets]
        taille = [round(max(xs2) - min(xs2), 3), round(hauteur * ECHELLE, 3), round(max(zs2) - min(zs2), 3)]
        modeles[nom] = {'s': s, 'f': [n for t in faces for n in t], 'taille': taille}
        print(f'{nom:18s} {len(faces):5d} triangles  taille (blocs) {taille}')
    if voir:
        return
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
    with open(os.path.join(SORTIE, 'SOURCE.txt'), 'w') as fo:
        fo.write('Modèles 3D de Sketchfab, convertis pour le jeu (scripts/extraire-bureau3d.py :\n'
                 'textures réduites à 64 px, éclaircies, 24 couleurs). À créditer (CC BY 4.0) :\n\n')
        for f, (titre, auteur, lic, uid) in SOURCES.items():
            fo.write(f'- « {titre} » par {auteur} ({lic}) : https://sketchfab.com/3d-models/{uid}\n')
    print('atlas', atlas.size, len(images), 'textures')
    with open(os.path.join(RACINE, 'src', 'jeu', 'tailles-bureau3d.js'), 'w') as fo:
        fo.write('// Taille des meubles de bureau (blocs de 16 px : x, hauteur, z), écrit par\n'
                 '// scripts/extraire-bureau3d.py (modèles : public/sprites/bureau3d/modeles.json)\n'
                 'export const TAILLES_BUREAU3D = {\n')
        for nom, M in modeles.items():
            fo.write(f"  {nom}: [{', '.join(str(v) for v in M['taille'])}],\n")
        fo.write('};\n')
    murs_archives()
    murs_pause()
    sols()


# --- Décors des services ---
PALETTE = Image.open(os.path.join(RACINE, 'public', 'sprites', 'bureau', 'palette.png')).convert('RGB')


def teinte_palette(col, rang, k=1):
    c = PALETTE.getpixel((int((col + 0.5) * PALETTE.width / 3), int((rang + 0.5) * PALETTE.height / 3)))
    return tuple(round(v * k) for v in c)


def hache(x, y, s=0):
    h = (x * 374761393 + y * 668265263 + s * 2147483647) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffffffff) / 4294967296


def mur_parpaings(x, y, haut, bas, joint):
    """Parpaings peints (16 × 8, joints d'un pixel, rangées décalées) :
    `haut` puis `bas` (la peinture du bas), un peu inégaux."""
    rang = y // 8
    dx = x + (8 if rang % 2 else 0)
    if y % 8 == 7 or dx % 16 == 15:
        return joint
    k = 0.95 + 0.1 * hache(dx // 16, rang, 3)
    if y % 8 == 0:
        k *= 1.06  # (arête claire en haut de chaque bloc)
    k *= 0.97 + 0.06 * hache(x, y, 4)
    return tuple(min(255, round(v * k)) for v in (bas if bas else haut))


def gabarit(nom, face):
    """Un gabarit de murs (la découpe de public/sprites/murs/salle.png) :
    le dessus en bleu nuit, la face par `face(x, f)` (f : 0 à 64, de haut en
    bas de la face montrée : les rangées 32-48 puis 80-129 du gabarit, à la
    suite, CONFIG.murs.bandes ; 16-32 comme 32-48)."""
    modele = Image.open(os.path.join(RACINE, 'public', 'sprites', 'murs', 'salle.png')).convert('RGBA')
    GW, GH = modele.size
    DESSUS = teinte_palette(1, 0)
    ARETE = teinte_palette(1, 2, 0.9)
    g = Image.new('RGBA', (GW, GH))
    P = g.load()
    for y in range(GH):
        for x in range(GW):
            if not modele.getpixel((x, y))[3]:
                continue
            cote = x < 16 or x >= GW - 16
            if cote or y < 16 or y >= 129 or 48 <= y < 80:
                c = DESSUS
            else:
                f = (y - 16) % 16 if y < 48 else y - 64
                c = face(x, f)
                if f < 3:
                    c = tuple(round(v * (0.55 + 0.15 * f)) for v in c)  # (ombre sous le dessus)
            P[x, y] = c + (255,)
    for x in range(GW):
        for y in (15, 128):
            if P[x, y][3]:
                P[x, y] = ARETE + (255,)
    for y in range(48, GH):
        for x in (15, GW - 16):
            if P[x, y][3]:
                P[x, y] = ARETE + (255,)
    g.save(os.path.join(SORTIE, f'murs-{nom}.png'))
    print(f'murs-{nom}.png', g.size)


def murs_archives():
    """Les archives (sous-sol) : parpaings peints, crème en haut, vert
    administration en bas (séparés d'un filet sombre), une plinthe noire ; un
    tuyau court le long du haut, tenu par des colliers."""
    CREME, CREME_J = (196, 189, 160), (160, 152, 126)
    VERT, VERT_J = (74, 102, 86), (56, 78, 66)
    FILET = (38, 52, 46)
    PLINTHE = (34, 32, 38)
    TUYAU = [(70, 74, 80), (150, 156, 160), (118, 124, 130), (92, 98, 104), (60, 64, 70)]

    def face(x, f):
        if f >= 61:
            return PLINTHE
        if f >= 36:
            c = mur_parpaings(x, f, None, VERT, VERT_J)
        elif f >= 34:
            c = FILET
        else:
            c = mur_parpaings(x, f, CREME, None, CREME_J)
        if 6 <= f < 11:
            c = TUYAU[f - 6]
            if x % 48 in (20, 21):
                c = (44, 46, 52) if f in (6, 10) else (176, 170, 150)
        elif f == 11:
            c = tuple(round(v * 0.6) for v in c)  # (son ombre)
        return c

    gabarit('archives', face)


def murs_pause():
    """La salle de pause : les couleurs de la planque. Papier peint vert
    sauge à rayures, une cimaise crème, un lambris prune à panneaux
    moulurés, une plinthe sombre."""
    SAUGE, SAUGE_C = teinte_palette(2, 0), teinte_palette(2, 0, 1.12)
    CIMAISE, CIMAISE_O = teinte_palette(0, 1, 0.82), teinte_palette(0, 1, 0.55)
    PRUNE = teinte_palette(1, 2)
    PRUNE_S, PRUNE_C = teinte_palette(1, 2, 0.72), teinte_palette(1, 2, 1.22)
    PLINTHE = teinte_palette(1, 0, 0.8)

    def face(x, f):
        if f >= 61:
            return PLINTHE if f > 61 else PRUNE_C
        if f >= 34:
            # Lambris : panneaux de 24 px, moulure claire en haut et à gauche,
            # sombre en bas et à droite
            u, v = x % 24, f - 34
            if 3 <= u <= 20 and 4 <= v <= 23:
                if u == 3 or v == 4:
                    return PRUNE_S
                if u == 20 or v == 23:
                    return PRUNE_C
                return PRUNE
            return tuple(round(c * 1.08) for c in PRUNE)
        if f >= 30:
            return CIMAISE if f < 32 else CIMAISE_O if f == 33 else teinte_palette(0, 1, 0.68)
        # Papier peint : rayures de 6 px, un fin liseré, et un petit motif
        r = x % 12
        c = SAUGE_C if r < 6 else SAUGE
        if r in (0, 6):
            c = tuple(round(v * 0.9) for v in SAUGE)
        if r == 9 and f % 8 == 4:
            c = teinte_palette(0, 1, 0.75)
        return c

    gabarit('pause', face)


def sols():
    """Les dalles de la planque repeintes : gris-vert froid (archives)."""
    SRC = os.path.join(RACINE, 'public', 'sprites', 'bureau')
    TEINTES = {'archives': ((54, 60, 58), (150, 158, 150))}  # (sombre, clair) : dégradé
    for service, (a, b) in TEINTES.items():
        for sorte in ('clean', 'cracked', 'dirty', 'stained', 'worn'):
            im = Image.open(os.path.join(SRC, f'sol-{sorte}.png')).convert('RGBA')
            px = im.load()
            for y in range(im.height):
                for x in range(im.width):
                    r, g_, b_, al = px[x, y]
                    l = min(1, (0.3 * r + 0.59 * g_ + 0.11 * b_) / 230)
                    px[x, y] = tuple(round(a[k] + (b[k] - a[k]) * l) for k in range(3)) + (al,)
            im.save(os.path.join(SORTIE, f'sol-{service}-{sorte}.png'))
    print('sols', list(TEINTES))


main()
