"""Prépare les touches « Simple Keys » (@beamedeighth, ~/Desktop/SimpleKeys)
pour l'écran des touches du menu pause.

- sombre.png / clair.png : toutes les planches « Classic » (2 images côte à
  côte : relâchée, enfoncée), empilées les unes sous les autres.
- police.png : les lettres et chiffres des touches (5 px de haut), en blanc,
  pour écrire sur une touche vide ce que le pack n'a pas (CLIC G, F1, ECHAP…).
- touches.json : où est chaque touche dans les planches, et chaque lettre
  dans la police.
"""
import json, os
from PIL import Image

SOURCE = os.path.expanduser('~/Desktop/SimpleKeys/Classic')
SORTIE = os.path.join(os.path.dirname(__file__), '..', 'public', 'sprites', 'touches')


def communes():
    """Touches présentes en sombre et en clair (le clair a une touche PLUS en plus)."""
    lister = lambda st: {f[:-4] for f in os.listdir(os.path.join(SOURCE, st, 'Spritesheets')) if f.endswith('.png')}
    return sorted(lister('Dark') & lister('Light'))


def planches(style):
    dossier = os.path.join(SOURCE, style, 'Spritesheets')
    noms = communes()
    images = {n: Image.open(os.path.join(dossier, n + '.png')).convert('RGBA') for n in noms}
    largeur = max(im.width for im in images.values())
    hauteur = sum(im.height for im in images.values())
    atlas = Image.new('RGBA', (largeur, hauteur), (0, 0, 0, 0))
    infos = {}
    y = 0
    for n, im in images.items():
        atlas.paste(im, (0, y))
        infos[n] = [y, im.width // 2, im.height]  # y, largeur d'une image, hauteur
        y += im.height
    return atlas, infos, images


def police(images):
    """Lettres des touches sombres : les pixels qui diffèrent de la touche vide."""
    vide = images['EMPTY1']
    glyphes = {}
    for c in list('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'):
        k = images[c]
        px = [(x, y) for y in range(16) for x in range(17) if k.getpixel((x, y)) != vide.getpixel((x, y))]
        x0 = min(p[0] for p in px)
        x1 = max(p[0] for p in px)
        y0 = min(p[1] for p in px)
        g = Image.new('RGBA', (x1 - x0 + 1, 5), (0, 0, 0, 0))
        for x, y in px:
            if 0 <= y - y0 < 5:
                g.putpixel((x - x0, y - y0), (255, 255, 255, 255))
        glyphes[c] = g
    # Quelques signes dessinés à la main, au même format
    for c, motif in {
        '-': ['...', '...', '###', '...', '...'],
        '.': ['.', '.', '.', '.', '#'],
        '?': ['###.', '...#', '.##.', '....', '.#..'],
        '+': ['...', '.#.', '###', '.#.', '...'],
    }.items():
        g = Image.new('RGBA', (len(motif[0]), 5), (0, 0, 0, 0))
        for y, ligne in enumerate(motif):
            for x, v in enumerate(ligne):
                if v == '#':
                    g.putpixel((x, y), (255, 255, 255, 255))
        glyphes[c] = g
    largeur = sum(g.width for g in glyphes.values())
    feuille = Image.new('RGBA', (largeur, 5), (0, 0, 0, 0))
    infos = {}
    x = 0
    for c, g in glyphes.items():
        feuille.paste(g, (x, 0))
        infos[c] = [x, g.width]
        x += g.width
    return feuille, infos


def main():
    os.makedirs(SORTIE, exist_ok=True)
    sombre, infos, images = planches('Dark')
    clair, infos_clair, _ = planches('Light')
    assert infos == infos_clair
    sombre.save(os.path.join(SORTIE, 'sombre.png'))
    clair.save(os.path.join(SORTIE, 'clair.png'))
    feuille, lettres = police(images)
    feuille.save(os.path.join(SORTIE, 'police.png'))
    with open(os.path.join(SORTIE, 'touches.json'), 'w') as f:
        json.dump({'touches': infos, 'police': lettres}, f, indent=1)
    with open(os.path.join(SORTIE, 'SOURCE.txt'), 'w') as f:
        f.write('Touches : « Simple Keys » par @beamedeighth (dossier SimpleKeys, version Classic, sombre et claire).\n'
                'Assemblées par scripts/extraire-touches.py. Licence du pack à vérifier sur sa page.\n')
    print(len(infos), 'touches,', len(lettres), 'lettres')


if __name__ == '__main__':
    main()
