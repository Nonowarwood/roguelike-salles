"""Icônes des armes pour la mallette, sans les mains.

Les planches de public/sprites/guns/ ont une main posée sur la poignée (pour
le jeu) ; les icônes repartent des dessins d'origine (~/Desktop/guns,
« original sized ») avec le même nettoyage (ombre retirée, noirs passés au
violet du héros), recadrés au plus juste. Le pistolet de départ a ses mains
dessinées dans le pack : sa poignée est redessinée à la main (PISTOLET).
Sortie : public/sprites/guns/icones/<arme>.png (le liseré blanc est ajouté par le jeu).
"""
import importlib.util, os
from PIL import Image

ICI = os.path.dirname(__file__)
spec = importlib.util.spec_from_file_location('guns', os.path.join(ICI, 'extraire-guns.py'))
guns = importlib.util.module_from_spec(spec)
spec.loader.exec_module(guns)
SORTIE = os.path.join(ICI, '..', 'public', 'sprites', 'guns', 'icones')
os.makedirs(SORTIE, exist_ok=True)

for nom, ident, dossier, _ in guns.ARMES:
    im = guns.nettoyer(guns.charger(dossier, nom))
    im.crop(im.getbbox()).save(os.path.join(SORTIE, ident + '.png'))
    print(ident, im.getbbox())

# Pistolet de départ (« Gun-Sprite-Sheet », image de repos) : le haut tel quel,
# la poignée (cachée par la main dans le pack) redessinée en bois.
PISTOLET = [
    '...###.............###.',
    '.#####################.',
    '#mm##nnnndmGGGdnnnnnn#.',
    '###MnMnnndggggdMMLLLL#.',
    '##nmnmnmmnddddnmmmmmm#.',
    '..#mnmnnmmmmmmmmddddd#.',
    '..######ddddddddddddd#.',
    '..#bBbbbb#############.',
    '..#bBbbbb##..#.........',
    '..#bBbbb#.#d.#.........',
    '.#bBbbbb#..###.........',
    '.#bBbbb#...............',
    '#bBbbbb#...............',
    '#bbbbbb#...............',
    '########...............',
]
C = {'#': (0, 0, 0), 'm': (81, 77, 85), 'n': (54, 52, 57), 'd': (31, 31, 35), 'M': (90, 86, 93), 'g': (159, 172, 164),
     'L': (104, 99, 108), 'G': (129, 145, 135), 'b': (91, 63, 62), 'B': (144, 96, 79)}
p = Image.new('RGBA', (len(PISTOLET[0]), len(PISTOLET)))
for y, l in enumerate(PISTOLET):
    for x, c in enumerate(l):
        if c != '.':
            p.putpixel((x, y), C[c] + (255,))
p.save(os.path.join(SORTIE, 'pistolet.png'))
