"""Armes du « Basic gun pack » (~/Desktop/Basic gun pack) vers public/sprites/guns/.

Même traitement que scripts/extraire-guns.py (dont on reprend les fonctions) :
l'ombre semi-transparente retirée, les noirs passés au violet sombre du héros,
la main blanche posée sur la poignée. Le pack n'a pas d'animation de recharge :
chaque planche n'a que l'image de repos (le jeu lève l'arme pendant la
recharge, CONFIG.maniement.recharge). Sorties, pour chaque arme :
 - public/sprites/guns/<ident>.png : l'arme et la main ;
 - public/sprites/guns/icones/<ident>.png : l'arme seule, recadrée (mallette,
   panneau, au sol ; le liseré blanc est ajouté par le jeu) ;
 - son entrée dans public/sprites/guns/guns.json (case, pivot, bouche), et la
   place qu'elle prendrait dans la mallette (cases de 10 px) à l'écran.
Les pièces du dossier DIY (crosses, chargeurs, lunettes…) ne sont pas utilisées.
"""
import importlib.util, json, math, os
from PIL import Image

ICI = os.path.dirname(__file__)
spec = importlib.util.spec_from_file_location('guns', os.path.join(ICI, 'extraire-guns.py'))
guns = importlib.util.module_from_spec(spec)
spec.loader.exec_module(guns)

P = os.path.expanduser('~/Desktop/Basic gun pack/')
SORTIE = os.path.join(ICI, '..', 'public', 'sprites', 'guns')
ICONES = os.path.join(SORTIE, 'icones')

# fichier (depuis le pack) -> identifiant. Les « original sized images » sont à
# la taille de pixel (128 x 128) ; deux armes n'existent qu'agrandies x4 (512).
ARMES = [
    ('original sized images/pistols/G18 basic pistol.png', 'g18'),
    ('original sized images/pistols/G18 basic pistol silenced.png', 'g18-silencieux'),
    ('original sized images/pistols/G18 basic pistol silencer vertical foregrip laser sight and stock.png', 'g18-tac'),
    ('original sized images/pistols/p320 pistol.png', 'p320'),
    ('original sized images/pistols/silenced auto pistol.png', 'auto-silencieux'),
    ('original sized images/pistols/deagle.png', 'deagle'),
    ('original sized images/pistols/deagle with laser sight.png', 'deagle-laser'),
    ('original sized images/pistols/chippa rhino 6ds double-action revolver.png', 'rhino'),
    ('pistols and sidearms/very super tactical chippa rhino.png', 'rhino-tac'),
    ('original sized images/pistols/PPG-22 plasma pistol.png', 'ppg22'),
    ('original sized images/pistols/Gerf foam revolver singl action.png', 'gerf'),
    ('original sized images/AR and smgs/TMP automatic machine pistol.png', 'tmp'),
    ('original sized images/AR and smgs/PPsh-41 smg automatic.png', 'ppsh'),
    ('original sized images/AR and smgs/ACR automation assault rifle.png', 'acr'),
    ('original sized images/AR and smgs/AUG automatic assault rifle.png', 'aug'),
    ('original sized images/AR and smgs/PPG 36 plasma assault rifle.png', 'ppg36'),
    ('rifles and snipers/SR15 semiauto rifle.png', 'sr15'),
    ('original sized images/snipers/VSS vintorez automatic rifle.png', 'vintorez'),
    ('original sized images/shotguns/Ks 23   4 gauge pump action shotgun.png', 'ks23'),
    ('original sized images/shotguns/winchester m1897 shotgun (trench gun).png', 'trench'),
    ('original sized images/snipers/50cal barret rifle.png', 'barrett'),
]

# Poignée (où se pose la main), placée à l'œil depuis le coin haut-gauche du
# dessin ; sinon l'estimation automatique de extraire-guns.py.
POIGNEE = {
    'g18-tac': (16, 11), 'rhino-tac': (5, 8), 'ppg36': (8, 11), 'sr15': (15, 10), 'vintorez': (12, 10),
    'barrett': (14, 11), 'aug': (11, 9), 'tmp': (4, 8), 'ppsh': (9, 8), 'ks23': (9, 8), 'trench': (11, 8),
}


def charger(chemin):
    im = Image.open(os.path.join(P, chemin)).convert('RGBA')
    if im.width == 512:
        im = im.resize((128, 128), Image.NEAREST)
    return im


def main():
    os.makedirs(ICONES, exist_ok=True)
    chemin_json = os.path.join(SORTIE, 'guns.json')
    with open(chemin_json) as f:
        infos = json.load(f)
    for chemin, ident in ARMES:
        base = guns.nettoyer(charger(chemin))
        # Icône : l'arme seule, recadrée
        base.crop(base.getbbox()).save(os.path.join(ICONES, ident + '.png'))
        poignee, bouche = guns.estimer(base)
        bx, by = base.getbbox()[:2]
        if ident in POIGNEE:
            poignee = [bx + POIGNEE[ident][0], by + POIGNEE[ident][1]]
        im = base.copy()
        guns.poser_main(im, *poignee)
        x0, y0, x1, y1 = im.getbbox()
        x0, y0, x1, y1 = x0 - 2, y0 - 2, x1 + 2, y1 + 2  # (+2 px pour le contour blanc)
        im.crop((x0, y0, x1, y1)).save(os.path.join(SORTIE, ident + '.png'))
        infos[ident] = {
            'case': [x1 - x0, y1 - y0],
            'pivot': [poignee[0] - x0, poignee[1] - y0],
            'bouche': [bouche[0] - x0, bouche[1] - y0],
            'animation': 0,
        }
        l, h = base.getbbox()[2] - bx, base.getbbox()[3] - by
        place = [max(2, math.ceil((l + 2) / 10)), max(2, math.ceil((h + 2) / 10))]
        print(ident, infos[ident], 'icône', (l, h), 'place', place, 'poignée (dessin)', (poignee[0] - bx, poignee[1] - by))
    with open(chemin_json, 'w') as f:
        json.dump(infos, f, indent=1)


if __name__ == '__main__':
    main()
