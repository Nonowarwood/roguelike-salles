"""Armes sci-fi (~/Desktop/HALO weapons assest pack teaser.zip, fan art) vers public/sprites/guns/.

Même traitement que scripts/extraire-basic-guns.py : l'ombre semi-transparente
retirée, les noirs passés au violet sombre du héros, la main blanche posée sur
la poignée (placée à l'œil : les formes du pack trompent l'estimation). Le
pack n'a pas d'animation de recharge. On part des « z original sized PNGs »
(taille de pixel, 128 x 128) ; quelques pixels isolés dans les coins sont jetés.
Dans le jeu, les armes ont des noms et des traits à elles (CONFIG.armes,
CONFIG.traits). Sorties, pour chaque arme :
 - public/sprites/guns/<ident>.png : l'arme et la main ;
 - public/sprites/guns/icones/<ident>.png : l'arme seule, recadrée ;
 - son entrée dans public/sprites/guns/guns.json (case, pivot, bouche).
"""
import importlib.util, io, json, math, os, zipfile
from PIL import Image

ICI = os.path.dirname(__file__)
spec = importlib.util.spec_from_file_location('guns', os.path.join(ICI, 'extraire-guns.py'))
guns = importlib.util.module_from_spec(spec)
spec.loader.exec_module(guns)

PACK = os.path.expanduser('~/Desktop/HALO weapons assest pack teaser.zip')
DOSSIER = 'HALO weapons assest pack teaser/z original sized PNGs/'
SORTIE = os.path.join(ICI, '..', 'public', 'sprites', 'guns')
ICONES = os.path.join(SORTIE, 'icones')

# fichier du pack -> (identifiant, poignée depuis le coin haut-gauche du dessin)
ARMES = [
    ('needler.png', 'oursin', (5, 15)),
    ('plasma pistol.png', 'bruleur', (5, 8)),
    ('plasma rifle.png', 'ioniseur', (9, 8)),
    ('brute plasma rifle.png', 'rageur', (8, 9)),
    ('beam rifle.png', 'lance-rayon', (8, 12)),
    ('carbine.png', 'carabine-toxique', (15, 14)),
    ('assault rifle.png', 'fusil-bord', (11, 11)),
    ('assault rifle reach.png', 'patrouille', (11, 12)),
    ('SMG.png', 'arroseuse', (9, 9)),
    ('magnum.png', 'sang-froid', (3, 9)),
    ('magnum 2.png', 'carambole', (4, 7)),
    ('DMR.png', 'designateur', (13, 13)),
    ('sniper.png', 'boomerang', (13, 13)),
    ('shotgun.png', 'aimant', (11, 10)),
    ('rocket launcher m41 SPNkr.png', 'roquettes', (26, 14)),
]


def sans_poussiere(im):
    """Garde les morceaux de plus de 6 pixels (pixels isolés jetés)."""
    garde = {p for g in guns.morceaux(im) if len(g) > 6 for p in g}
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            if (x, y) not in garde:
                px[x, y] = (0, 0, 0, 0)
    return im


def main():
    os.makedirs(ICONES, exist_ok=True)
    chemin_json = os.path.join(SORTIE, 'guns.json')
    with open(chemin_json) as f:
        infos = json.load(f)
    with zipfile.ZipFile(PACK) as z:
        for fichier, ident, (gx, gy) in ARMES:
            base = Image.open(io.BytesIO(z.read(DOSSIER + fichier))).convert('RGBA')
            base = sans_poussiere(guns.nettoyer(base))
            bx, by, bx1, by1 = base.getbbox()
            base.crop(base.getbbox()).save(os.path.join(ICONES, ident + '.png'))
            poignee = [bx + gx, by + gy]
            # bouche : colonne la plus à droite, milieu de ses pixels
            ys = [y for y in range(by, by1) if base.getpixel((bx1 - 1, y))[3] > 0]
            bouche = [bx1 - 1, (ys[0] + ys[-1]) // 2]
            im = base.copy()
            guns.poser_main(im, *poignee)
            x0, y0, x1, y1 = im.getbbox()
            x0, y0, x1, y1 = x0 - 2, y0 - 2, x1 + 2, y1 + 2  # (+2 px pour le contour blanc)
            im.crop((x0, y0, x1, y1)).save(os.path.join(SORTIE, ident + '.png'))
            infos[ident] = {
                'case': [x1 - x0, y1 - y0],
                'pivot': [poignee[0] - x0, poignee[1] - y0],
                'bouche': [bouche[0] - x0, bouche[1] - y0],
                'animation': 0,
            }
            l, h = bx1 - bx, by1 - by
            place = [max(2, math.ceil((l + 2) / 10)), max(2, math.ceil((h + 2) / 10))]
            print(ident, infos[ident], 'place', place)
    with open(chemin_json, 'w') as f:
        json.dump(infos, f, indent=1)


if __name__ == '__main__':
    main()
