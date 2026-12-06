"""Tireur : les trois soldats des planches « vietnam_war1/2/3.png »
(~/Desktop/evil geargeon/, les mêmes que les armes de scripts/extraire-armes.py).

Chaque planche suit une grille de 32 px : ligne 1 (pieds à y = 32) le repos,
4 images ; ligne 2 (pieds à y = 64) la marche, 4 images ; en bas, le soldat
debout (x 0, pieds à y = 126) puis couché, mort (x 32). Vus de face.
On les range en cases de 36 × 36, pieds à y = 34 (CONFIG.ennemis.tireur) :
public/sprites/tireur/repos{n}.png, marche{n}.png, mort{n}.png (n = 1, 2, 3).
L'arme du soldat est dessinée à part par le jeu (public/sprites/armes/).
"""
import os
from PIL import Image

SRC = os.path.expanduser('~/Desktop/evil geargeon/')
S = os.path.join(os.path.dirname(__file__), '..', 'public', 'sprites', 'tireur')
C, PIED = 36, 34


def rangee(im, bas, n, x0=0):
    """n images de la ligne de 32 px de haut dont les pieds sont à y = bas,
    colonnes de 32 px (rien des lignes voisines)"""
    out = Image.new('RGBA', (C * n, C))
    for k in range(n):
        x = x0 + k * 32
        out.paste(im.crop((x, bas - 32, x + 32, bas)), (k * C + 2, PIED - 32))
    return out


def tache(im, boite):
    """le morceau `boite` de la planche, ses seuls pixels"""
    return im.crop(boite)


os.makedirs(S, exist_ok=True)
for n in (1, 2, 3):
    im = Image.open(f'{SRC}vietnam_war{n}.png').convert('RGBA')
    rangee(im, 32, 4).save(f'{S}/repos{n}.png')
    rangee(im, 64, 4).save(f'{S}/marche{n}.png')
    # Mort : debout (touché), puis couché ; le corps couché posé sur la ligne des pieds
    mort = Image.new('RGBA', (C * 2, C))
    debout = im.crop((0, 96, 32, 128))
    mort.paste(debout, (2, PIED - 30), debout)
    corps = im.crop((30, 104, 64, 136))  # (avant x = 65 : l'arme de la planche 1)
    bb = corps.getbbox()
    corps = corps.crop(bb)
    mort.paste(corps, (C + (C - corps.width) // 2, PIED + 1 - corps.height), corps)
    mort.save(f'{S}/mort{n}.png')
    print(n, 'ok')
