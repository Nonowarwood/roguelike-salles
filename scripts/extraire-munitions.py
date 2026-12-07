"""Boîtes de munitions (~/Desktop/free-guns-pixel-art.zip, « Free guns pixel art »
d'Arlantr, libre d'usage) vers public/sprites/munitions/.

Une image par calibre (jeu/munitions.js calibreDe), recadrée au plus juste
(le pack les cerne déjà de noir ; le jeu ajoute le liseré blanc) :
 - poing : la petite boîte rouge ; pm : la petite boîte bleue ;
 - fusil : la boîte orange aux balles longues ; gros : la boîte grise
   (snipers, armes lourdes) ; chevrotine : la boîte verte aux cartouches
   rouges ; plasma : la grosse boîte violette (armes à énergie) ;
 - roquette : la roquette seule ; toutes : un lot (demi-caisse, pour toutes
   les armes) fait de la boîte orange, la rouge et la verte.
"""
import io, os, zipfile
from PIL import Image

PACK = os.path.expanduser('~/Desktop/free-guns-pixel-art.zip')
DOSSIER = 'free-guns-pixel-art/'
SORTIE = os.path.join(os.path.dirname(__file__), '..', 'public', 'sprites', 'munitions')

CALIBRES = {'poing': 'Amo1', 'chevrotine': 'Amo2', 'plasma': 'Amo3', 'pm': 'Amo4', 'fusil': 'Amo5', 'gros': 'Amo6', 'roquette': 'Amo7'}


def main():
    os.makedirs(SORTIE, exist_ok=True)
    with zipfile.ZipFile(PACK) as z:
        lire = lambda n: Image.open(io.BytesIO(z.read(DOSSIER + n + '.png'))).convert('RGBA')
        boites = {}
        for calibre, nom in CALIBRES.items():
            im = lire(nom)
            im = im.crop(im.getbbox())
            boites[calibre] = im
            im.save(os.path.join(SORTIE, calibre + '.png'))
            print(calibre, im.size)
        # Le lot : la verte derrière à gauche, l'orange derrière à droite, la rouge devant
        v, o, r = boites['chevrotine'], boites['fusil'], boites['poing']
        W = max(v.width, o.width + 9, r.width + 5)
        H = max(v.height, o.height) + 6
        lot = Image.new('RGBA', (W, H))
        lot.alpha_composite(v, (0, 0))
        lot.alpha_composite(o, (9, 2))
        lot.alpha_composite(r, (5, H - r.height))
        lot = lot.crop(lot.getbbox())
        lot.save(os.path.join(SORTIE, 'toutes.png'))
        print('toutes', lot.size)
    with open(os.path.join(SORTIE, 'SOURCE.txt'), 'w') as f:
        f.write('Boîtes de munitions : « Free guns pixel art » d’Arlantr (https://arlantr.itch.io/), « Free to use any way you want ».\n'
                'Recadrées par scripts/extraire-munitions.py (une par calibre : jeu/munitions.js calibreDe ; toutes.png : un lot).\n')


if __name__ == '__main__':
    main()
