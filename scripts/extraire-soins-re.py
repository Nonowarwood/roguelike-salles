"""Soins du pack « Retro PSX Horror Healing Item Pack » (Unity, ~/Desktop) vers
public/sprites/soins/, pour les dessiner en 3D dans le jeu comme les cartons
(rendu/modele3d.js).

Lit le .unitypackage directement (une archive tar : chaque dossier y a son
`pathname` et son `asset`), les modèles FBX avec scripts/fbx.py. Sorties :
 - soins.json : pour chaque objet, ses faces (polygones de sommets
   [x, y, z, u, v] en blocs de 16 px, centrés en x et z, posés en y = 0), sa
   taille en blocs et le nom de sa texture ;
 - <objet>.png : sa texture, réduite à environ un texel par pixel du jeu
   (à la taille voulue, `HAUT`).
"""
import colorsys, io, json, math, os, sys, tarfile
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
import fbx  # noqa: E402

PACK = os.path.expanduser('~/Desktop/RetroPSXHorrorHealingItemPackIconLowPoly-2025-06-12--21-15-31.unitypackage')
SORTIE = os.path.join(os.path.dirname(__file__), '..', 'public', 'sprites', 'soins')
B = 'Assets/HorrorHealingPack/'

# objet du jeu -> (modèle, texture, hauteur ou largeur voulue en px du jeu,
# mesure, options). Options : 'couche' (le modèle, debout dans le pack, est
# couché au sol : son axe y devient l'axe x), 'clair' (gamma < 1 : texture
# éclaircie, pour qu'on le voie bien dans la pénombre des salles), 'sature'
# (couleurs plus vives).
# (La seringue et les herbes en pot ne viennent pas du pack : la seringue y
# est un fin tube de métal, illisible à cette taille, et les feuilles des
# herbes des plans plats sans relief ; rendu/plante3d.js les construit en
# volumes.)
OBJETS = {
    'melangeVV': ('HerbMix/Models/HerbMix.fbx', 'HerbMix/Textures/HerbMix_Green.png', 18, 'large'),
    'melangeVR': ('HerbMix/Models/HerbMix.fbx', 'HerbMix/Textures/HerbMix_GreenRed.png', 18, 'large'),
    'melangeVB': ('HerbMix/Models/HerbMix.fbx', 'HerbMix/Textures/HerbMix_GreenBlue.png', 18, 'large'),
    'melangeBB': ('HerbMix/Models/HerbMix.fbx', 'HerbMix/Textures/HerbMix_Blue.png', 18, 'large'),
    'melangeRB': ('HerbMix/Models/HerbMix.fbx', 'HerbMix/Textures/HerbMix_RedBlue.png', 18, 'large'),
    'spray': ('Spray/Models/Spray_Fat.fbx', 'Spray/Textures/Spray_Green.png', 22, 'haut', {'clair': 0.62, 'sature': 4}),
    'trousse': ('FirstAid/Models/FirstAid.fbx', 'FirstAid/Textures/FirstAid_Red.png', 14, 'haut'),
}

def fichiers():
    t = tarfile.open(PACK, 'r:gz')
    noms, contenus = {}, {}
    for m in t.getmembers():
        if not m.isfile():
            continue
        dossier, f = m.name.split('/')[-2:] if m.name.count('/') >= 1 else ('', m.name)
        data = t.extractfile(m).read()
        if f == 'pathname':
            noms[dossier] = data.decode('utf8').split('\n')[0]
        elif f == 'asset':
            contenus[dossier] = data
    return {noms[d]: contenus[d] for d in noms if d in contenus}

def main():
    F = fichiers()
    os.makedirs(SORTIE, exist_ok=True)
    sortie = {}
    for nom, (modele, texture, cible, mesure, *opt) in OBJETS.items():
        opt = opt[0] if opt else {}
        chemin = os.path.join(SORTIE, '_tmp.fbx')
        open(chemin, 'wb').write(F[B + modele])
        G = fbx.lire(chemin)
        os.remove(chemin)
        if opt.get('couche'):
            # Couché sur le flanc : (x, y, z) -> (y, -x, z) (rotation, l'orientation des faces est gardée)
            for g in G:
                g['sommets'] = [(v[1], -v[0], v[2]) for v in g['sommets']]
        V = [s for g in G for s in g['sommets']]
        x0, x1 = min(v[0] for v in V), max(v[0] for v in V)
        y0, y1 = min(v[1] for v in V), max(v[1] for v in V)
        z0, z1 = min(v[2] for v in V), max(v[2] for v in V)
        cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
        k = cible / ((y1 - y0) if mesure == 'haut' else max(x1 - x0, z1 - z0)) / 16  # unités -> blocs
        gamma = opt.get('clair', 1)
        sature = opt.get('sature', 1)
        r = lambda a: round(a, 4)
        faces = []
        aire3, aireuv = 0, 0
        for g in G:
            S = g['sommets']
            for p in g['polys']:
                f = [[r((S[i][0] - cx) * k), r((S[i][1] - y0) * k), r((S[i][2] - cz) * k), r(uv[0]), r(1 - uv[1])] for i, uv in p]
                faces.append(f)
                # Aires (triangle en éventail) pour la densité de texture
                for j in range(1, len(f) - 1):
                    a, b, c = f[0], f[j], f[j + 1]
                    u = [b[q] - a[q] for q in range(3)]
                    w = [c[q] - a[q] for q in range(3)]
                    cr = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
                    aire3 += math.sqrt(sum(q * q for q in cr)) / 2 * 256  # px²
                    aireuv += abs((b[3] - a[3]) * (c[4] - a[4]) - (c[3] - a[3]) * (b[4] - a[4])) / 2
        tex = Image.open(io.BytesIO(F[B + texture])).convert('RGBA')
        # Texels par pixel du jeu : sqrt(aire uv en texels / aire 3D en px) ; on vise ~1,3
        tpp = math.sqrt(aireuv * tex.width * tex.height / max(1e-6, aire3))
        red = min(1, 1.3 / tpp)
        l, h = max(24, round(tex.width * red)), max(24, round(tex.height * red))
        # Réduction en alpha prémultiplié (les bords des feuilles ne virent pas au noir)
        pm = Image.new('RGBA', tex.size)
        px, pp = tex.load(), pm.load()
        for y in range(tex.height):
            for x in range(tex.width):
                c = px[x, y]
                a = c[3] / 255
                pp[x, y] = (round(c[0] * a), round(c[1] * a), round(c[2] * a), c[3])
        pm = pm.resize((l, h), Image.BOX)
        q = pm.load()
        for y in range(h):
            for x in range(l):
                c = q[x, y]
                a = c[3]
                q[x, y] = (0, 0, 0, 0) if a < 70 else tuple(round(255 * (min(255, c[i] * 255 / a) / 255) ** gamma) for i in range(3)) + (255,)
        if sature != 1:
            for y in range(h):
                for x in range(l):
                    c = q[x, y]
                    if c[3]:
                        hh, ss, vv = colorsys.rgb_to_hsv(*(v / 255 for v in c[:3]))
                        rr = colorsys.hsv_to_rgb(hh, min(1, ss * sature), vv)
                        q[x, y] = tuple(round(v * 255) for v in rr) + (255,)
        pm.save(os.path.join(SORTIE, nom + '.png'))
        taille = [r((x1 - x0) * k), r((y1 - y0) * k), r((z1 - z0) * k)]
        sortie[nom] = {'faces': faces, 'taille': taille, 'texture': nom + '.png'}
        print(nom, len(faces), 'faces, taille (blocs)', taille, 'texture', (l, h), 'texels/px avant', round(tpp, 1))
    with open(os.path.join(SORTIE, 'soins.json'), 'w') as f:
        json.dump({'modeles': sortie}, f, separators=(',', ':'))

if __name__ == '__main__':
    main()
