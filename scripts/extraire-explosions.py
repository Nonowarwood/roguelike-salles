"""Explosions (« explosion pack 1 », CC0, dans
~/Desktop/dev/jeux /project/Attaque/explosion pack 1.zip) vers
public/sprites/effets/ : une planche horizontale par explosion, les images
recadrées sur le même cadre (l'union de leurs contours, pour qu'elles ne
sautent pas d'une image à l'autre).

 - explosion : « explosion-1-d » (boule de feu en champignon, anneau de
   souffle au sol ; 12 images de 128 × 128) : les roquettes ;
 - petiteExplosion : « explosion-1-g » (étoile de feu ; 7 images de 48 × 48) :
   aiguilles de l'Oursin, fin de chargeur du Fusil de bord.

Le script donne pour chaque planche sa case et le milieu du bas du cadre
(CONFIG.effets : `case`, `ancre`).
"""
import io, os, re, zipfile
from PIL import Image

PACK = os.path.expanduser('~/Desktop/dev/jeux /project/Attaque/explosion pack 1.zip')
DOSSIER = 'explosion pack 1/Explosions pack/'
SORTIE = os.path.join(os.path.dirname(__file__), '..', 'public', 'sprites', 'effets')
PLANCHES = {'explosion': 'explosion-1-d', 'petiteExplosion': 'explosion-1-g'}


def main():
    os.makedirs(SORTIE, exist_ok=True)
    with zipfile.ZipFile(PACK) as z:
        for nom, source in PLANCHES.items():
            prefixe = DOSSIER + source + '/Sprites/'
            fichiers = [n for n in z.namelist() if n.startswith(prefixe) and n.endswith('.png')]
            fichiers.sort(key=lambda n: int(re.findall(r'(\d+)\.png$', n)[0]))
            images = [Image.open(io.BytesIO(z.read(n))).convert('RGBA') for n in fichiers]
            boites = [i.getbbox() for i in images if i.getbbox()]
            x0 = min(b[0] for b in boites)
            y0 = min(b[1] for b in boites)
            x1 = max(b[2] for b in boites)
            y1 = max(b[3] for b in boites)
            l, h = x1 - x0, y1 - y0
            planche = Image.new('RGBA', (l * len(images), h))
            for k, im in enumerate(images):
                planche.paste(im.crop((x0, y0, x1, y1)), (k * l, 0))
            planche.save(os.path.join(SORTIE, nom + '.png'))
            print(f'{nom}: {len(images)} images, case [{l}, {h}], bas au milieu [{l // 2}, {h - 1}]')


main()
