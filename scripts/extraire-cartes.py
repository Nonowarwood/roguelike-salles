"""Cartes à jouer (« Pixelated Deck », déjà utilisé par Moutons de poussière,
~/Desktop/moutons-de-poussiere-main/public/sprites/cartes/) vers
public/sprites/cartes/cartes.png : une planche de cases de 48 × 64.

  case (col, rang) : carte n (1 à 52) en ((n - 1) % 13, (n - 1) // 13)
    rangs : 0 trèfle, 1 cœur, 2 pique, 3 carreau ; colonnes : as, 2 … 10, valet, dame, roi
  (13, 0) : le joker ; (13, 1) : le dos (dessiné ici, aux couleurs du paquet).

Le jeu s'en sert pour les atouts (CONFIG.atouts.liste[ref].carte, rendu/atouts.js).
"""
import os
from PIL import Image

SRC = os.path.expanduser('~/Desktop/moutons-de-poussiere-main/public/sprites/cartes/')
SORTIE = os.path.join(os.path.dirname(__file__), '..', 'public', 'sprites', 'cartes')
L, H = 48, 64

ROUGE = (143, 39, 66, 255)
ROUGE_CLAIR = (188, 80, 80, 255)
ARDOISE = (60, 74, 84, 255)
BLANC = (242, 242, 242, 255)
OMBRE = (210, 215, 211, 255)


def dos(masque):
    """Le dos : la forme d'une carte (coins arrondis), cadre blanc, fond
    rouge du paquet, treillis de losanges et un losange au milieu."""
    c = Image.new('RGBA', (L, H), (0, 0, 0, 0))
    px = c.load()
    a = masque.load()
    x0, y0, x1, y1 = masque.getbbox()  # (1, 1, 47, 63)
    for y in range(H):
        for x in range(L):
            if a[x, y][3] < 128:
                continue
            bord = min(x - x0, x1 - 1 - x, y - y0, y1 - 1 - y)
            if bord < 3:
                # le liseré clair de la carte, ombré en bas comme les faces
                px[x, y] = OMBRE if y >= y1 - 2 else BLANC
                continue
            if bord == 3:
                px[x, y] = ROUGE
                continue
            # treillis : losanges de 6 px
            u, v = (x - x0) % 6, (y - y0) % 6
            px[x, y] = ROUGE_CLAIR if abs(u - 3) + abs(v - 3) == 3 else ROUGE
    # Losange blanc au milieu, cerné de rouge
    cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
    for y in range(cy - 9, cy + 10):
        for x in range(cx - 7, cx + 8):
            d = abs(x - cx) / 7 + abs(y - cy) / 9
            if d <= 1:
                px[x, y] = ARDOISE if d > 0.8 else BLANC if d > 0.45 else ROUGE
    return c


def main():
    os.makedirs(SORTIE, exist_ok=True)
    planche = Image.new('RGBA', (14 * L, 4 * H), (0, 0, 0, 0))
    for n in range(1, 53):
        c = Image.open(f'{SRC}{n}.png').convert('RGBA')
        planche.paste(c, (((n - 1) % 13) * L, ((n - 1) // 13) * H))
    joker = Image.open(f'{SRC}joker.png').convert('RGBA')
    planche.paste(joker, (13 * L, 0))
    planche.paste(dos(joker), (13 * L, H))
    planche.save(os.path.join(SORTIE, 'cartes.png'))
    print('cartes.png', planche.size)


main()
