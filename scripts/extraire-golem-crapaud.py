"""Golem et tireur (crapaud) : les gardiens de Moutons de poussière (packs
« Gollux » et « Frogger », ~/Desktop/moutons-de-poussiere-main/public/sprites/),
dont les cases font 384 × 128 (tournés vers la droite, pieds au milieu en bas,
x = 192). Le jeu veut des cases carrées : on garde 128 × 128 autour du
personnage, à partir de x0.

 - golem : marche (8), repos (5), frappe (19 : 0-4 il lève les bras, 5-6 il
   frappe le sol, puis se relève) ;
 - crapaud (boss, décembre 2026 ; il a été le tireur avant les soldats) :
   marche (8 : un bond), repos (5), crachat (images 0 à 6 : il se gonfle
   puis ouvre la bouche ; le jet d'eau des images suivantes est remplacé
   par les bulles du jeu, et sa langue est dessinée par le jeu,
   rendu/dessin.js, dans n'importe quelle direction).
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


h = lambda t: tuple(int(t[i:i + 2], 16) for i in (1, 3, 5))
DORE = {
    h('#165b31'): h('#f0bd45'),  # vert du corps → or
    h('#0a3b2a'): h('#c48a26'),  # vert sombre → or sombre
    h('#0e2321'): h('#6e4612'),  # vert le plus sombre → bronze
    h('#c8b884'): h('#fff1c1'),  # ventre → crème
    h('#b8835f'): h('#f0cd6e'),  # ombre du ventre → or clair
    h('#7a4841'): h('#9a641c'),  # dessous brun → bronze
    h('#f7db35'): h('#ff4d5e'),  # œil → rubis
    h('#e99b2f'): h('#b3263a'),
    h('#73bed3'): h('#e86a8a'),  # filet d'eau → langue
}

for dest, src, x0, images in [
    ('golem/marche.png', 'golem/marche.png', 140, None),
    ('golem/repos.png', 'golem/repos.png', 140, None),
    ('golem/frappe.png', 'golem/frappe.png', 140, None),
    ('crapaud/marche.png', 'crapaud/marche.png', 130, None),
    ('crapaud/repos.png', 'crapaud/repos.png', 130, None),
    ('crapaud/crachat.png', 'crapaud/crachat.png', 130, list(range(7))),
]:
    p = planche(src, x0, images)
    if dest.startswith('crapaud/'):
        # Le Crapaud doré : ses verts passent à l'or (du plus clair au plus
        # sombre), son ventre au crème, son œil au rubis ; le filet d'eau bleu
        # de la bouche ouverte devient le rose de sa langue
        px = p.load()
        for y in range(p.height):
            for x in range(p.width):
                c = px[x, y][:3]
                if c in DORE:
                    px[x, y] = DORE[c] + (px[x, y][3],)
    p.save(os.path.join(S, dest))
    print(dest, p.size)
