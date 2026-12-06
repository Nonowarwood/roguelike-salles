"""Golem et tireur (crapaud) : les gardiens de Moutons de poussière (packs
« Gollux » et « Frogger », ~/Desktop/moutons-de-poussiere-main/public/sprites/),
dont les cases font 384 × 128 (tournés vers la droite, pieds au milieu en bas,
x = 192). Le jeu veut des cases carrées : on garde 128 × 128 autour du
personnage, à partir de x0.

 - golem : marche (8), repos (5), frappe (19 : 0-4 il lève les bras, 5-6 il
   frappe le sol, puis se relève) ;
 - tireur : le crapaud ; marche (8 : un bond), repos (5), tir (crachat, images
   0 à 6 : il se gonfle puis ouvre la bouche ; le jet d'eau des images
   suivantes est remplacé par la balle du jeu).
"""
import os
from PIL import Image

M = os.path.expanduser('~/Desktop/moutons-de-poussiere-main/public/sprites/')
S = os.path.join(os.path.dirname(__file__), '..', 'public', 'sprites')
C = 128


def planche(src, x0, images=None):
    im = Image.open(M + src).convert('RGBA')
    n = im.width // 384
    idx = list(range(n)) if images is None else images
    out = Image.new('RGBA', (C * len(idx), C), (0, 0, 0, 0))
    for k, i in enumerate(idx):
        out.paste(im.crop((i * 384 + x0, 0, i * 384 + x0 + C, C)), (k * C, 0))
    return out


for dest, src, x0, images in [
    ('golem/marche.png', 'golem/marche.png', 140, None),
    ('golem/repos.png', 'golem/repos.png', 140, None),
    ('golem/frappe.png', 'golem/frappe.png', 140, None),
    ('tireur/marche.png', 'crapaud/marche.png', 130, None),
    ('tireur/repos.png', 'crapaud/repos.png', 130, None),
    ('tireur/tir.png', 'crapaud/crachat.png', 130, list(range(7))),
]:
    p = planche(src, x0, images)
    p.save(os.path.join(S, dest))
    print(dest, p.size)
