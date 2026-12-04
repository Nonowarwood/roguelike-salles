"""Découpe les armes des planches « vietnam_war1/2/3.png » (soldats + leur arme
rangée à part) : l'arme est la plus large tache de pixels opaques de la
planche. Chaque arme est posée dans une case avec 1 px de marge (pour le
contour blanc ajouté par le jeu) et rangée dans public/sprites/armes/.

    python3 scripts/extraire-armes.py ~/Desktop
"""
import sys
from pathlib import Path
from PIL import Image

ARMES = {'vietnam_war1.png': 'm16.png', 'vietnam_war2.png': 'fusil.png', 'vietnam_war3.png': 'ak47.png'}
MARGE = 1


def plus_large_tache(im):
    W, H = im.size
    px = im.load()
    vu = set()
    meilleure = None
    for y in range(H):
        for x in range(W):
            if px[x, y][3] == 0 or (x, y) in vu:
                continue
            pile = [(x, y)]
            vu.add((x, y))
            x0, y0, x1, y1 = x, y, x, y
            while pile:
                a, b = pile.pop()
                x0, y0, x1, y1 = min(x0, a), min(y0, b), max(x1, a), max(y1, b)
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        u, v = a + dx, b + dy
                        if 0 <= u < W and 0 <= v < H and (u, v) not in vu and px[u, v][3] > 0:
                            vu.add((u, v))
                            pile.append((u, v))
            if meilleure is None or x1 - x0 > meilleure[2] - meilleure[0]:
                meilleure = (x0, y0, x1 + 1, y1 + 1)
    return meilleure


source = Path(sys.argv[1]).expanduser()
dest = Path(__file__).resolve().parent.parent / 'public' / 'sprites' / 'armes'
dest.mkdir(parents=True, exist_ok=True)
for nom, sortie in ARMES.items():
    im = Image.open(source / nom).convert('RGBA')
    boite = plus_large_tache(im)
    arme = im.crop(boite)
    case = Image.new('RGBA', (arme.width + 2 * MARGE, arme.height + 2 * MARGE))
    case.paste(arme, (MARGE, MARGE))
    case.save(dest / sortie)
    print(sortie, case.size, 'pris en', boite)
