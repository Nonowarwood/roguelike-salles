"""Mobilier du casino : « Modern Interiors » de LimeZu (version complète,
achetée : https://limezu.itch.io/moderninteriors) vers public/sprites/interieurs/.

La licence permet de s'en servir dans le jeu, pas de redistribuer le pack :
le dossier de sortie n'est pas publié (.gitignore) ; il se refait depuis le
zip avec ce script. Crédit : LimeZu (README).

On lit les planches « Theme_Sorter_Shadowless » en 16 px (sans ombre : le jeu
dessine ses ombres lui-même) dans le zip, on y découpe les meubles de PIECES
(rectangles relevés sur les planches), recadrés au plus juste, et on les
range dans un atlas.

Sortie : atlas.png ; interieurs.json = { nom: [x, y, l, h] } (dans l'atlas).

Usage : python3 scripts/extraire-interieurs.py [chemin du zip]
"""
import io, json, os, sys, zipfile
from PIL import Image

ZIP = os.path.expanduser('~/Desktop/content/assets de jeux payées/moderninteriors-win.zip')
SORTIE = os.path.join(os.path.dirname(__file__), '..', 'public', 'sprites', 'interieurs')
F = '1_Interiors/16x16/Theme_Sorter_Shadowless/'
FEUILLES = {
    'sous-sol': F + '14_Basement_Shadowless.png',
    'musee': F + '22_Museum_Shadowless.png',
    'salon': F + '2_LivingRoom_Shadowless.png',
    'musique': F + '6_Music_and_sport_Shadowless.png',
}

# nom : (feuille, x, y, l, h)
PIECES = {
    # Sous-sol : billards, bornes d'arcade, frigo et casiers, fauteuils, guéridons, tabourets
    'billardVert': ('sous-sol', 72, 409, 48, 37),
    'billardSarcelle': ('sous-sol', 8, 441, 48, 37),
    'billardBleu': ('sous-sol', 72, 457, 48, 37),
    'arcades': ('sous-sol', 0, 665, 32, 34),
    'arcade1': ('sous-sol', 65, 656, 17, 31),
    'arcade2': ('sous-sol', 110, 656, 17, 31),
    'arcade3': ('sous-sol', 142, 656, 17, 31),
    'arcade4': ('sous-sol', 33, 669, 17, 34),
    'frigo': ('sous-sol', 165, 337, 22, 31),
    'casierRouge': ('sous-sol', 213, 337, 22, 31),
    'casierBois': ('sous-sol', 165, 369, 22, 31),
    'casierClair': ('sous-sol', 213, 369, 22, 31),
    'fauteuilBleu': ('sous-sol', 102, 531, 20, 23),
    'fauteuilJaune': ('sous-sol', 134, 531, 20, 23),
    'fauteuilRouge': ('sous-sol', 102, 563, 20, 23),
    'fauteuilBlanc': ('sous-sol', 134, 563, 20, 23),
    'gueridon1': ('sous-sol', 20, 8, 24, 23),
    'gueridon2': ('sous-sol', 20, 56, 24, 23),
    'gueridon3': ('sous-sol', 20, 104, 24, 23),
    'tabouretJaune': ('sous-sol', 168, 410, 8, 16),
    'tabouretRouge': ('sous-sol', 184, 410, 8, 16),
    # Musée : vases sur socle, vitrines, cordon, tableaux, porte de coffre
    'socle1': ('musee', 33, 188, 30, 34),
    'socle2': ('musee', 65, 188, 30, 34),
    'socle3': ('musee', 97, 188, 30, 34),
    'socle4': ('musee', 1, 235, 30, 35),
    'socle5': ('musee', 33, 236, 30, 34),
    'socle6': ('musee', 65, 236, 30, 34),
    'socle7': ('musee', 97, 236, 30, 34),
    'socle8': ('musee', 129, 236, 30, 34),
    'vitrine': ('musee', 1, 427, 30, 51),
    'vitrineOr': ('musee', 33, 427, 30, 51),
    'vitrineHaute': ('musee', 162, 435, 27, 44),
    'vitrineBasse': ('musee', 162, 480, 27, 31),
    'vitrineLongue': ('musee', 194, 499, 59, 44),
    'vitrineArmes': ('musee', 194, 544, 59, 31),
    'cordon': ('musee', 86, 280, 37, 17),
    'porteCoffre': ('musee', 224, 906, 31, 29),
    'palmierPot': ('musee', 3, 716, 27, 26),
    'grandePlante': ('musee', 18, 754, 29, 40),
    'tableau1': ('musee', 80, 311, 16, 23),
    'tableau2': ('musee', 97, 311, 30, 23),
    'tableau3': ('musee', 129, 311, 30, 23),
    'tableau4': ('musee', 161, 312, 30, 22),
    'tableau5': ('musee', 97, 343, 30, 23),
    'tableau6': ('musee', 129, 343, 30, 23),
    'tableau7': ('musee', 225, 343, 30, 23),
    'tableau8': ('musee', 161, 344, 30, 22),
    'tableau9': ('musee', 193, 344, 30, 22),
    'tableau10': ('musee', 80, 375, 16, 23),
    'tableau11': ('musee', 97, 375, 30, 23),
    'tableau12': ('musee', 129, 375, 30, 23),
    'tableau13': ('musee', 193, 375, 30, 23),
    'tableau14': ('musee', 161, 376, 30, 22),
    'tableau15': ('musee', 64, 401, 16, 23),
    'tableau16': ('musee', 81, 402, 30, 22),
    'tableau17': ('musee', 113, 402, 30, 22),
    'tableau18': ('musee', 65, 434, 30, 22),
    'tableau19': ('musee', 97, 432, 30, 24),
    'tableau20': ('musee', 225, 470, 30, 24),
    # Salon : plantes, lampadaires, étagères à bouteilles
    'palmier': ('salon', 213, 0, 23, 30),
    'plante1': ('salon', 167, 9, 18, 30),
    'plante2': ('salon', 192, 8, 16, 30),
    'plante3': ('salon', 213, 345, 22, 30),
    'plante4': ('salon', 241, 348, 14, 29),
    'lampadaireBleu': ('salon', 192, 152, 15, 32),
    'lampadaireRouge': ('salon', 208, 152, 15, 32),
    'lampadaire': ('salon', 176, 183, 15, 25),
    'bar1': ('salon', 160, 390, 32, 33),
    'bar2': ('salon', 192, 390, 32, 33),
    'bar3': ('salon', 224, 390, 32, 33),
    # Musique : piano à queue, batterie
    'piano': ('musique', 1, 204, 27, 34),
    'batterie': ('musique', 4, 289, 43, 31),
}


def recadrer(im):
    b = im.getchannel('A').point(lambda a: 255 if a >= 8 else 0).getbbox()
    return im.crop(b) if b else im


def main():
    zp = sys.argv[1] if len(sys.argv) > 1 else ZIP
    with zipfile.ZipFile(zp) as z:
        feuilles = {k: Image.open(io.BytesIO(z.read(v))).convert('RGBA') for k, v in FEUILLES.items()}
    images = {n: recadrer(feuilles[f].crop((x, y, x + l, y + h))) for n, (f, x, y, l, h) in PIECES.items()}
    # Rangées de 256 px, les plus hautes d'abord, 1 px d'écart
    L = 256
    places = {}
    x = y = hr = 0
    for n in sorted(images, key=lambda n: -images[n].height):
        im = images[n]
        if x + im.width > L:
            x, y, hr = 0, y + hr + 1, 0
        places[n] = [x, y, im.width, im.height]
        x += im.width + 1
        hr = max(hr, im.height)
    atlas = Image.new('RGBA', (L, y + hr), (0, 0, 0, 0))
    for n, (px, py, _, _) in places.items():
        atlas.alpha_composite(images[n], (px, py))
    os.makedirs(SORTIE, exist_ok=True)
    atlas.save(os.path.join(SORTIE, 'atlas.png'))
    with open(os.path.join(SORTIE, 'interieurs.json'), 'w') as f:
        json.dump(places, f, separators=(',', ':'))
    print(f'{len(places)} meubles, atlas {atlas.width}x{atlas.height}')


main()
