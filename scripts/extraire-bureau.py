"""Bureau de la planque : « Detective Office » d'Aleksand Cazal (~/Desktop/
Detecitive_Office_Pack.obj, palettes ~/Desktop/Col_Shemes) et le sol « Worn
Beige Floor » d'Assetalchemist (~/Desktop/Worn_Beige_Floor_Pixel_Art_Tileset)
vers public/sprites/bureau/.

Le pack est en mètres ; on passe en blocs de 16 px (ECHELLE blocs par mètre :
un mur de 4 m fait la hauteur des faces de mur du jeu). Les pièces du pack
sont regroupées en meubles (MEUBLES : nom → objets du .obj, par préfixe).
Sorties :
 - bureau.json : pour chaque meuble, ses faces (polygones de sommets
   [x, y, z, u, v], en blocs, centrés en x et z, posés en y = 0) et sa
   taille [largeur x, hauteur y, profondeur z] ;
 - palette.png, palette-retro.png : les deux palettes du pack (12 × 12, des
   aplats : un texel suffit, le moteur lit la couleur sous chaque pixel) ;
 - sol-*.png : les dalles de sol (64 × 64, raccordables) ;
 - LICENCE.txt : les crédits.
Le jeu les dessine en 3D lui-même (rendu/modele3d.js).
"""
import json, os, shutil

BUREAU = os.path.expanduser('~/Desktop/')
SOL = os.path.expanduser('~/Desktop/Worn_Beige_Floor_Pixel_Art_Tileset/64x64/')
SORTIE = os.path.join(os.path.dirname(__file__), '..', 'public', 'sprites', 'bureau')
ECHELLE = 1.5  # blocs par mètre

MEUBLES = {
    'mur': ['=Wall'],
    'murFenetre': ['Wall_Window', 'Window'],
    'murPorte': ['Wall_Door', 'Door', 'Builds_Door'],
    'casiers': ['Lockers_05'],
    'casiersEmpiles': ['Lockers_01', 'Lockers_02', 'Lockers_03', 'Lockers_04'],
    'etagere': ['Slelf', 'Book_', 'Books_', 'Boxe.', 'Boxe_'],
    'cartonBas': ['Big_Boxe_01'],
    'cartonHaut': ['Big_Boxe_02'],
    'cartonMoyen': ['Big_Boxe_03'],
    'portemanteau': ['Coat_Hanger'],
    'liege': ['Pinboard'],
    'cadre1': ['Photography_Frame_001'],
    'cadre2': ['Photography_Frame_002'],
    'cadre3': ['Photography_Frame_003'],
    'cadre4': ['Photography_Frame_004'],
    'ventilateur': ['Ceilling_Fan'],
}

V, VT, objets = [], [], []
for l in open(BUREAU + 'Detecitive_Office_Pack.obj'):
    p = l.split()
    if not p:
        continue
    if p[0] == 'o':
        objets.append((p[1], []))
    elif p[0] == 'v':
        V.append([float(x) for x in p[1:4]])
    elif p[0] == 'vt':
        VT.append([float(x) for x in p[1:3]])
    elif p[0] == 'f':
        objets[-1][1].append([[int(i) - 1 for i in q.split('/')[:2]] for q in p[1:]])

# Les panneaux de mur (`cale`) sont centrés et posés d'après leur 1re pièce,
# le mur lui-même (le chambranle de la porte descend un peu sous le sol)
def faces(liste, cale=False):
    pts = [V[i] for F in liste for f in F for i, _ in f]
    ref = [V[i] for f in liste[0] for i, _ in f] if cale else pts
    cx = (min(p[0] for p in ref) + max(p[0] for p in ref)) / 2
    cz = (min(p[2] for p in ref) + max(p[2] for p in ref)) / 2
    y0 = min(p[1] for p in ref)
    r = lambda x: round(x, 4)
    E = ECHELLE
    F = [[[r((V[i][0] - cx) * E), r((V[i][1] - y0) * E), r((V[i][2] - cz) * E), r(VT[t][0]), r(1 - VT[t][1])] for i, t in f] for F_ in liste for f in F_]
    taille = [r((max(p[k] for p in pts) - min(p[k] for p in pts)) * E) for k in range(3)]
    return F, taille

# Nom exact, nom suivi de « _ » (copie : Lockers_02_Lockers_01), ou préfixe
# s'il finit par « _ » ou « . » (Book_001, Boxe.003_Cube.001…)
# (« =Nom » : le nom exact seulement)
def va(n, p):
    if p[0] == '=':
        return n == p[1:]
    return n == p or n.startswith(p + '_') or (p[-1] in '_.' and n.startswith(p))

modeles = {}
pris = set()
for nom, prefixes in MEUBLES.items():
    liste = [F for n, F in objets if any(va(n, p) for p in prefixes)]
    pris.update(n for n, F in objets if any(va(n, p) for p in prefixes))
    F, taille = faces(liste, nom.startswith('mur'))
    modeles[nom] = {'faces': F, 'taille': taille}
    print(f'{nom:16s} {len(liste):3d} objets {len(F):4d} faces  taille (blocs) {taille}')
reste = [n for n, _ in objets if n not in pris]
if reste:
    print('non repris :', reste)

os.makedirs(SORTIE, exist_ok=True)
with open(os.path.join(SORTIE, 'bureau.json'), 'w') as f:
    json.dump({'modeles': modeles}, f, separators=(',', ':'))
shutil.copy(BUREAU + 'Col_Shemes/Col_Office.png', os.path.join(SORTIE, 'palette.png'))
shutil.copy(BUREAU + 'Col_Shemes/Col_Office_02.png', os.path.join(SORTIE, 'palette-retro.png'))
for n in ['clean', 'worn', 'dirty', 'stained', 'cracked']:
    shutil.copy(SOL + f'worn_beige_floor_{n}_64.png', os.path.join(SORTIE, f'sol-{n}.png'))
with open(os.path.join(SORTIE, 'LICENCE.txt'), 'w') as f:
    f.write("""Meubles et murs : « Detective Office - Assets Pack » par Aleksand Cazal
https://aleksandcazal.itch.io/detective-room
Utilisation libre avec crédit : Aleksand Cazal.

Sol : « Worn Beige Floor - Pixel Art Tileset » par Assetalchemist
(voir ~/Desktop/Worn_Beige_Floor_Pixel_Art_Tileset/LICENSE.txt).
""")
