"""Placeholders des nouveaux ennemis (décembre 2026), dessinés ici en pixels
en attendant de vrais sprites : des silhouettes simples, lisibles, qui disent
ce que fait l'ennemi (le bouclier du garde, le fusil du tireur…).

Chaque planche est une ligne d'images carrées (CONFIG.ennemis[…].case), le
personnage posé en bas, cerné d'un pixel sombre (le jeu ajoute le liseré
blanc au chargement). Les images ne diffèrent que par un petit rebond de
marche. Sorties : public/sprites/<sorte>/marche.png.

Pour les remplacer : poser de vraies planches au même endroit, et régler
`case`, `pied`, `corps` et `planches` dans CONFIG.ennemis.

Usage : python3 scripts/placeholders-ennemis.py
"""
import os
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'sprites')
SOMBRE = (10, 7, 13, 255)


def cerner(im):
    """Un pixel sombre autour de tout ce qui est dessiné."""
    px = im.load()
    c = im.copy()
    pc = c.load()
    for y in range(im.height):
        for x in range(im.width):
            if px[x, y][3]:
                continue
            if any(0 <= x + dx < im.width and 0 <= y + dy < im.height and px[x + dx, y + dy][3] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                pc[x, y] = SOMBRE
    return c


def planche(nom, case, dessin, images=4):
    """dessin(g, i) dessine l'image i dans une case case × case."""
    b = Image.new('RGBA', (case * images, case), (0, 0, 0, 0))
    for i in range(images):
        im = Image.new('RGBA', (case, case), (0, 0, 0, 0))
        dessin(ImageDraw.Draw(im), i)
        b.paste(cerner(im), (i * case, 0))
    os.makedirs(os.path.join(OUT, nom), exist_ok=True)
    b.save(os.path.join(OUT, nom, 'marche.png'))


BOND = [0, -1, 0, 1]  # rebond de marche, par image


def rat(g, i):
    # (tourné vers la gauche) corps ovale, oreille, œil rouge, queue rose
    y = 18 + (1 if i % 2 else 0)
    g.ellipse((5, y - 6, 17, y), fill=(122, 104, 96, 255))
    g.ellipse((3, y - 5, 8, y - 1), fill=(150, 130, 120, 255))
    g.point((4, y - 4), fill=(255, 60, 70, 255))
    g.rectangle((9, y - 8, 10, y - 6), fill=(200, 150, 150, 255))
    g.line((17, y - 2, 21, y - 4 + (i % 2) * 2), fill=(230, 150, 160, 255))
    for k, dx in enumerate((7, 14)):
        g.point((dx + (1 if (i + k) % 2 else 0), y), fill=(80, 64, 60, 255))


def garde(g, i):
    # (tourné vers la droite) tunique rouge, casque, grand bouclier doré devant
    b = BOND[i]
    g.rectangle((14, 15 + b, 23, 31 + b), fill=(170, 40, 46, 255))
    g.ellipse((15, 6 + b, 22, 14 + b), fill=(190, 196, 206, 255))
    g.rectangle((19, 9 + b, 22, 10 + b), fill=(40, 40, 50, 255))
    g.rectangle((15, 32 + b, 17, 35), fill=(60, 50, 60, 255))
    g.rectangle((20, 32 + b, 22, 35 - (i % 2)), fill=(60, 50, 60, 255))
    g.rounded_rectangle((23, 13 + b, 29, 32 + b), radius=2, fill=(230, 180, 70, 255))
    g.line((26, 15 + b, 26, 30 + b), fill=(170, 120, 40, 255))


def golem(g, i):
    # (tourné vers la droite) gros bloc de pierre, yeux qui brillent, bras
    b = BOND[i]
    g.rectangle((12, 14 + b, 42, 46 + b), fill=(112, 100, 92, 255))
    g.rectangle((16, 10 + b, 38, 16 + b), fill=(132, 120, 110, 255))
    g.line((18, 24 + b, 26, 32 + b), fill=(80, 70, 66, 255))
    g.line((34, 36 + b, 38, 42 + b), fill=(80, 70, 66, 255))
    g.rectangle((28, 18 + b, 30, 20 + b), fill=(255, 140, 60, 255))
    g.rectangle((35, 18 + b, 37, 20 + b), fill=(255, 140, 60, 255))
    g.rectangle((6, 22 + b - (i % 2), 11, 40 + b), fill=(98, 88, 82, 255))
    g.rectangle((43, 22 + b + (i % 2), 48, 40 + b), fill=(98, 88, 82, 255))
    g.rectangle((15, 47 + b, 23, 53), fill=(90, 80, 76, 255))
    g.rectangle((31, 47 + b, 39, 53), fill=(90, 80, 76, 255))


def tireur(g, i):
    # (tourné vers la droite) manteau vert sombre, capuche, long fusil, lunette
    b = BOND[i]
    g.rectangle((13, 16 + b, 21, 32 + b), fill=(52, 84, 64, 255))
    g.ellipse((13, 8 + b, 21, 16 + b), fill=(40, 64, 50, 255))
    g.point((19, 12 + b), fill=(255, 80, 80, 255))
    g.rectangle((10, 20 + b, 34, 21 + b), fill=(70, 60, 56, 255))
    g.rectangle((20, 18 + b, 23, 19 + b), fill=(30, 30, 36, 255))
    g.point((23, 18 + b), fill=(140, 220, 255, 255))
    g.rectangle((14, 33 + b, 16, 36), fill=(40, 40, 46, 255))
    g.rectangle((18, 33 + b, 20, 36 - (i % 2)), fill=(40, 40, 46, 255))


def soigneur(g, i):
    # petite boule blanche qui flotte, croix verte, halo
    h = [0, -1, -2, -1][i]
    g.ellipse((7, 6 + h, 21, 20 + h), fill=(236, 244, 240, 255))
    g.rectangle((13, 9 + h, 15, 17 + h), fill=(61, 255, 127, 255))
    g.rectangle((10, 12 + h, 18, 14 + h), fill=(61, 255, 127, 255))
    g.ellipse((9, 25, 19, 27), fill=(61, 255, 127, 90))


def bombe(g, i):
    # boule noire, reflet, mèche et étincelle (elle sautille)
    h = [0, 0, -3, -1][i]
    l = 8 if i == 1 else 7
    g.ellipse((12 - l, 24 - 2 * 7 + h + (1 if i == 1 else 0), 12 + l, 24 + h), fill=(44, 40, 52, 255))
    g.ellipse((7, 13 + h, 10, 16 + h), fill=(120, 116, 136, 255))
    g.rectangle((11, 7 + h, 13, 10 + h), fill=(150, 140, 130, 255))
    g.line((12, 7 + h, 15, 4 + h), fill=(200, 170, 120, 255))
    g.point((15 + (i % 2), 3 + h), fill=(255, 230, 120, 255))
    g.point((16, 4 + h - (i % 2)), fill=(255, 120, 60, 255))


# (rat et garde : de vrais sprites, scripts/extraire-garde-rat.py)
planche('golem', 56, golem)
planche('tireur', 40, tireur)
planche('soigneur', 28, soigneur)
planche('bombe', 24, bombe)
print('ok')
