"""Atlas des polices pixel du jeu (public/polices/atlas.json + atlas-<police>.png).

Le jeu dessinait ses textes avec les polices du navigateur, puis tranchait les
bords (tout ou rien). Chaque système lisse et « hinte » les polices à sa façon
(Windows ≠ macOS) : les lettres changeaient d'un ordinateur à l'autre. Ici,
chaque lettre est rendue une fois pour toutes, en pixels nets (FreeType, sans
lissage, 16 px : un pixel de police = un pixel du jeu), avec son avance et
le crénage de la police ; rendu/texte.js compose les textes avec ces images.

Usage : python3 scripts/atlas-polices.py
"""

import json
from pathlib import Path

from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

RACINE = Path(__file__).resolve().parent.parent
DOSSIER = RACINE / 'public' / 'polices'
TAILLE = 16
POLICES = {
    'fibberish': 'fibberish-fr.ttf',
    'hud': 'mgs1-hud.ttf',
    'codec': 'mgs1-codec.ttf',
    'munitions': 'mgs1-ammo.ttf',
}
LARGEUR_ATLAS = 256


def crenage(tt, cmap):
    """Paires de crénage (table kern, format 0) en px : {"AV": -1}"""
    if 'kern' not in tt:
        return {}
    nom_vers_car = {}
    for code, nom in cmap.items():
        nom_vers_car.setdefault(nom, chr(code))
    upm = tt['head'].unitsPerEm
    paires = {}
    for table in tt['kern'].kernTables:
        for (a, b), v in getattr(table, 'kernTable', {}).items():
            if a in nom_vers_car and b in nom_vers_car and v:
                px = round(v * TAILLE / upm)
                if px:
                    paires[nom_vers_car[a] + nom_vers_car[b]] = px
    return paires


def atlas(cle, fichier):
    chemin = DOSSIER / fichier
    tt = TTFont(chemin)
    cmap = tt.getBestCmap()
    police = ImageFont.truetype(str(chemin), TAILLE)
    car = [chr(c) for c in sorted(cmap) if c >= 32 and not (0x7F <= c < 0xA0)]
    glyphes = {}
    images = []
    for ch in car:
        avance = police.getlength(ch)
        x0, y0, x1, y1 = police.getbbox(ch, anchor='ls', mode='1')
        l, h = x1 - x0, y1 - y0
        im = None
        if l > 0 and h > 0:
            im = Image.new('L', (l, h), 0)
            d = ImageDraw.Draw(im)
            d.fontmode = '1'  # pas de lissage
            d.text((-x0, -y0), ch, font=police, anchor='ls', fill=255)
            if not im.getbbox():
                im = None
        glyphes[ch] = {'avance': round(avance), 'ox': x0, 'oy': y0, 'im': im}
        if im is not None:
            images.append(ch)
    # Rangées de glyphes, 1 px d'écart
    x = y = rangee = 0
    for ch in images:
        im = glyphes[ch]['im']
        if x + im.width > LARGEUR_ATLAS:
            x, y, rangee = 0, y + rangee + 1, 0
        glyphes[ch]['pos'] = (x, y)
        x += im.width + 1
        rangee = max(rangee, im.height)
    planche = Image.new('RGBA', (LARGEUR_ATLAS, y + rangee + 1), (0, 0, 0, 0))
    for ch in images:
        G = glyphes[ch]
        blanc = Image.new('RGBA', G['im'].size, (255, 255, 255, 255))
        planche.paste(blanc, G['pos'], G['im'])
    planche.save(DOSSIER / f'atlas-{cle}.png')
    sortie = {}
    for ch, G in glyphes.items():
        if G['im'] is None:
            sortie[ch] = [0, 0, 0, 0, 0, 0, G['avance']]
        else:
            sortie[ch] = [*G['pos'], G['im'].width, G['im'].height, G['ox'], G['oy'], G['avance']]
    upm = tt['head'].unitsPerEm
    return {
        'image': f'atlas-{cle}.png',
        'ascendante': round(tt['hhea'].ascent * TAILLE / upm),
        'glyphes': sortie,
        'crenage': crenage(tt, cmap),
    }


def main():
    tout = {cle: atlas(cle, f) for cle, f in POLICES.items()}
    (DOSSIER / 'atlas.json').write_text(json.dumps(tout, ensure_ascii=False, separators=(',', ':')))
    for cle, A in tout.items():
        print(cle, len(A['glyphes']), 'glyphes,', len(A['crenage']), 'paires de crénage')


main()
