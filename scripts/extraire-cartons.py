"""Cartons (« Cardboard Boxes » de T4Kum, ~/Desktop/CARDBOARD_BOXES) vers public/sprites/cartons/.

Le modèle (Blockbench, 16 px par bloc) contient 8 cartons fermés et les 8
mêmes ouverts (rabats levés), dans le même ordre. Sorties :
 - cartons.json : pour chaque carton, ses faces fermé et ouvert (polygones de
   sommets [x, y, z, u, v], en blocs, centrés en x et z, posés en y = 0) et
   sa taille [largeur x, hauteur y, profondeur z] ;
 - texture.png : la texture réduite à 16 texels par bloc (le jeu dessine un
   bloc sur 16 px : un texel par pixel, net).
Le jeu les dessine en 3D lui-même (rendu/carton.js).
"""
import json, os
from PIL import Image

P = os.path.expanduser('~/Desktop/CARDBOARD_BOXES/')
SORTIE = os.path.join(os.path.dirname(__file__), '..', 'public', 'sprites', 'cartons')

V, VT, objets = [], [], []
for l in open(P + 'MODELS/BOXES_OBJ.obj'):
    p = l.split()
    if not p:
        continue
    if p[0] == 'o':
        objets.append([])
    elif p[0] == 'v':
        V.append([float(x) for x in p[1:4]])
    elif p[0] == 'vt':
        VT.append([float(x) for x in p[1:3]])
    elif p[0] == 'f':
        objets[-1].append([[int(i) - 1 for i in q.split('/')[:2]] for q in p[1:]])

def faces(obj):
    pts = [V[i] for f in obj for i, _ in f]
    cx = (min(p[0] for p in pts) + max(p[0] for p in pts)) / 2
    cz = (min(p[2] for p in pts) + max(p[2] for p in pts)) / 2
    r = lambda x: round(x, 4)
    F = [[[r(V[i][0] - cx), r(V[i][1]), r(V[i][2] - cz), r(VT[t][0]), r(1 - VT[t][1])] for i, t in f] for f in obj]
    taille = [r(max(p[0] for p in pts) - min(p[0] for p in pts)), r(max(p[1] for p in pts)), r(max(p[2] for p in pts) - min(p[2] for p in pts))]
    return F, taille

tex = Image.open(P + 'TEXTURE/CARBOARD_BOXES TEXTURE.png').convert('RGBA')
# Texels par bloc : la 1re face du 1er cuboïde fait 1 bloc de large
f0 = objets[0][0]
us = [VT[t][0] for _, t in f0]
xs = [V[i][0] for i, _ in f0]
zs = [V[i][2] for i, _ in f0]
ys = [V[i][1] for i, _ in f0]
cote = max(max(xs) - min(xs), max(zs) - min(zs), max(ys) - min(ys))
par_bloc = (max(us) - min(us)) * tex.width / cote
k = 16 / par_bloc
print('texels par bloc', par_bloc, 'réduction', k)
petite = tex.resize((round(tex.width * k), round(tex.height * k)), Image.BOX)
# Alpha net
px = petite.load()
for y in range(petite.height):
    for x in range(petite.width):
        c = px[x, y]
        px[x, y] = (c[0], c[1], c[2], 255 if c[3] >= 128 else 0)
os.makedirs(SORTIE, exist_ok=True)
petite.save(os.path.join(SORTIE, 'texture.png'))

n = len(objets) // 2
modeles = []
for i in range(n):
    ferme, taille = faces(objets[i])
    ouvert, _ = faces(objets[n + i])
    modeles.append({'ferme': ferme, 'ouvert': ouvert, 'taille': taille})
    print(i, 'taille (blocs)', taille, len(ferme), 'faces /', len(ouvert))
with open(os.path.join(SORTIE, 'cartons.json'), 'w') as f:
    json.dump({'modeles': modeles}, f, separators=(',', ':'))
