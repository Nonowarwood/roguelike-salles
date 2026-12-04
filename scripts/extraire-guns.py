"""Extrait les armes de ~/Desktop/guns vers public/sprites/guns/.

- « original sized » : armes à leur taille de pixel (1x) dans une image 128x128.
- « other guns » : même dessin agrandi x4 en 512x512 -> réduit /4.
- « animations » : planches de recharge en cases de 512 (x4) -> /4, même cadrage
  que « original sized ».

Pour chaque arme : l'ombre portée semi-transparente est retirée, les noirs
passent au violet sombre du héros, une main blanche (la même que celle du pistolet)
est posée sur la poignée. Sortie : une planche (ligne 0 = repos, ligne 1 = animation)
et guns.json avec la case, la poignée (pivot) et la bouche de chaque arme.
Le contour blanc est ajouté par le jeu au chargement.
"""
import json, math, os
from PIL import Image

G = os.path.expanduser('~/Desktop/guns/')
SORTIE = os.path.join(os.path.dirname(__file__), '..', 'public', 'sprites', 'guns')
SOMBRE = (0x2e, 0x22, 0x2f, 255)
BLANC = (255, 255, 255, 255)

# nom de fichier -> (identifiant, dossier, animation éventuelle)
ARMES = [
    ('colt m1911', 'colt', 'original sized', 'colt m1911 reload sprite sheet'),
    ('fn 509 tac pistol', 'fn509', 'original sized', 'fn 509 reload sprite sheet'),
    ('mauser c96', 'mauser', 'original sized', 'mauser reload sprite sheet'),
    ('mk25', 'mk25', 'original sized', None),
    ('silenced a205', 'a205', 'original sized', 'silenced a205 reload'),
    ('colt revolver', 'revolver-colt', 'original sized', None),
    ('mac', 'mac', 'original sized', 'MAC reload 2 sprite sheet'),
    ('vector', 'vector', 'original sized', 'vector reload sprite sheet'),
    ('idk', 'idk', 'original sized', None),
    ('AR', 'ar', 'original sized', None),
    ('LMG', 'lmg', 'original sized', None),
    ('winchester shotgun ww2 version', 'winchester', 'original sized', 'winchester charge sprite sheet'),
    ('50 bmg sniper', 'bmg', 'original sized', '50 BMG sniper reload sprite sheet'),
]

# Poignée (où se pose la main), placée à l'œil : coordonnées depuis le coin
# haut-gauche du dessin de l'arme. Sinon, estimation automatique.
POIGNEE = {
    'colt': (4, 7), 'fn509': (4, 7), 'mauser': (4, 8), 'mk25': (4, 8), 'a205': (6, 9),
    'revolver-colt': (3, 8), 'mac': (9, 8), 'vector': (11, 9), 'idk': (7, 10), 'ar': (13, 10),
    'lmg': (11, 10), 'winchester': (14, 8), 'bmg': (15, 12), 'pistol': (5, 9), 'sidearm': (6, 9),
    'old-gun': (3, 10), 'freedom-glock': (3, 8), 'revolver': (2, 8), 'red-revolver': (2, 9),
    'ant-gun': (9, 10), 'goober': (6, 11), 'worm': (4, 10), 'smg': (6, 11), 'big-goob': (15, 13),
}
BOUCHE = {}
# Animations coupées : nombre d'images gardées (la fin du Vector affiche un
# texte « RELOAD » et reste décalée de 5 px) ; on finit sur l'image de repos.
GARDER = {'vector': 21}


def charger(dossier, nom):
    im = Image.open(os.path.join(G, dossier, nom + '.png')).convert('RGBA')
    if im.width == 512:
        im = im.resize((128, 128), Image.NEAREST)
    return im


def nettoyer(im):
    im = im.copy()
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a < 200:
                px[x, y] = (0, 0, 0, 0)
            elif max(r, g, b) < 24:
                px[x, y] = SOMBRE
            else:
                px[x, y] = (r, g, b, 255)
    return im


def plein(im, x, y):
    return 0 <= x < im.width and 0 <= y < im.height and im.getpixel((x, y))[3] > 0


def estimer(im):
    """Poignée : sous le corps de l'arme, la colonne pleine la plus à gauche
    d'un morceau étroit qui descend ; bouche : extrémité droite du canon."""
    x0, y0, x1, y1 = im.getbbox()
    larg = {y: sum(plein(im, x, y) for x in range(x0, x1)) for y in range(y0, y1)}
    lmax = max(larg.values())
    # première ligne (depuis le haut) où l'arme devient étroite = bas du corps
    corps = next((y for y in range(y0 + 2, y1) if larg[y] < lmax * 0.55), y1 - 3)
    ligne = min(corps + 1, y1 - 2)
    xs = [x for x in range(x0, x1) if plein(im, x, ligne)]
    # morceaux contigus de cette ligne ; poignée = le plus large qui n'est pas la crosse
    morceaux, cur = [], []
    for x in xs:
        if cur and x != cur[-1] + 1:
            morceaux.append(cur)
            cur = []
        cur.append(x)
    if cur:
        morceaux.append(cur)
    pg = morceaux[0] if len(morceaux) == 1 else morceaux[1] if morceaux[0][0] - x0 < 3 and (x1 - x0) > 34 else morceaux[0]
    px = (pg[0] + pg[-1]) // 2
    py = ligne
    # bouche : colonne la plus à droite, milieu de ses pixels
    ys = [y for y in range(y0, y1) if plein(im, x1 - 1, y)]
    return [px, py], [x1 - 1, (ys[0] + ys[-1]) // 2]


# Main : la même que celle du pistolet de départ (« Gun-Sprite-Sheet »),
# recopiée pixel par pixel : la paume (carré 5x5) sur la poignée et les doigts
# devant, plus bas. La paume est centrée sur le point POIGNEE.
MAIN = [
    '#######....',
    '#WWWWW#....',
    '#WWWWW#....',
    '#WWWWW#....',
    '#WWWWW#####',
    '#WWWWW#WWW#',
    '######WWWW#',
    '.....#WWWW#',
    '.....######',
]
CENTRE_MAIN = (3, 3)


def poser_main(im, cx, cy):
    px = im.load()
    for j, ligne in enumerate(MAIN):
        for i, c in enumerate(ligne):
            x, y = cx - CENTRE_MAIN[0] + i, cy - CENTRE_MAIN[1] + j
            if c == '.' or not (0 <= x < im.width and 0 <= y < im.height):
                continue
            px[x, y] = {'#': SOMBRE, 'W': BLANC}[c]


# Seconde main : la paume seule (sans les doigts).
PAUME = [
    '#######',
    '#WWWWW#',
    '#WWWWW#',
    '#WWWWW#',
    '#WWWWW#',
    '#WWWWW#',
    '#######',
]
# Nouveau chargeur dans les animations de recharge : (première image, dernière
# image, taille en pixels, 'dessous' ou 'dessus' = côté où la main le tient).
CHARGEURS = {
    'colt': [(13, 18, 24, 'dessous')],
    'fn509': [(8, 14, 33, 'dessous')],
    'mauser': [(4, 10, 46, 'dessus'), (19, 25, 29, 'dessus')],  # lame-chargeur, puis on retire la lame vide
    'a205': [(14, 19, 40, 'dessous')],
    'mac': [(14, 29, 28, 'dessous')],
    'vector': [(8, 14, 34, 'dessous')],
    'bmg': [(20, 28, 60, 'dessous')],
}
# Main sur la pompe (fusil à pompe), placée à l'œil comme POIGNEE.
POMPE = {'winchester': (33, 9)}


def poser(im, motif, cx, cy, centre, derriere=False):
    px = im.load()
    for j, ligne in enumerate(motif):
        for i, c in enumerate(ligne):
            x, y = cx - centre[0] + i, cy - centre[1] + j
            if c == '.' or not (0 <= x < im.width and 0 <= y < im.height):
                continue
            if derriere and px[x, y][3] > 0:
                continue
            px[x, y] = {'#': SOMBRE, 'W': BLANC}[c]


def morceaux(im):
    """Groupes de pixels pleins qui se touchent (8 voisins), du plus gros au plus petit."""
    vus = set()
    groupes = []
    W, H = im.size
    px = im.load()
    for y in range(H):
        for x in range(W):
            if px[x, y][3] == 0 or (x, y) in vus:
                continue
            pile = [(x, y)]
            vus.add((x, y))
            g = []
            while pile:
                a, b = pile.pop()
                g.append((a, b))
                for da in (-1, 0, 1):
                    for db in (-1, 0, 1):
                        q = (a + da, b + db)
                        if 0 <= q[0] < W and 0 <= q[1] < H and q not in vus and px[q][3] > 0:
                            vus.add(q)
                            pile.append(q)
            groupes.append(g)
    groupes.sort(key=len, reverse=True)
    return groupes


def decalage(ref, im, dxs=range(-9, 10), dys=range(-6, 7)):
    """Décalage (dx, dy) qui pose le mieux les pixels `ref` [(x, y, couleur)] sur l'image."""
    px = im.load()
    W, H = im.size
    proche = lambda c, d: d[3] > 0 and sum(abs(c[k] - d[k]) for k in range(3)) < 60
    meilleur, score = (0, 0), -1
    for dy in dys:
        for dx in dxs:
            n = sum(1 for x, y, c in ref if 0 <= x + dx < W and 0 <= y + dy < H and proche(c, px[x + dx, y + dy]))
            if n > score or (n == score and abs(dx) + abs(dy) < abs(meilleur[0]) + abs(meilleur[1])):
                meilleur, score = (dx, dy), n
    return meilleur


def mains_animees(base, anim, poignee, ident):
    """Pour chaque image de l'animation : où va la main de la poignée (elle suit
    l'arme) et où va la seconde main (elle apporte le nouveau chargeur, ou
    tient la pompe). Renvoie [(poignee, seconde ou None)]."""
    pb = base.load()
    ref = [(x, y, pb[x, y]) for (x, y) in morceaux(base)[0]]
    resultat = []
    corps = []
    for im in anim:
        dx, dy = decalage(ref, im)
        g = (poignee[0] + dx, poignee[1] + dy)
        corps.append(g)
        resultat.append([g, None])
    if ident in POMPE:
        bx, by = base.getbbox()[:2]
        cx, cy = bx + POMPE[ident][0], by + POMPE[ident][1]
        zone = [(x, y, c) for (x, y, c) in ref if abs(x - cx) <= 7 and abs(y - cy) <= 4]
        for k, im in enumerate(anim):
            dx, _ = decalage(zone, im, range(-9, 4), range(0, 1))
            resultat[k][1] = (cx + dx, cy)
        return resultat
    # Seconde main : elle tient le nouveau chargeur (CHARGEURS : images où il
    # est visible et sa taille en pixels, pour ne pas le confondre avec l'ancien
    # qui tombe), arrive juste avant et repart juste après.
    for debut, fin, taille, cote in CHARGEURS.get(ident, []):
        sens = -1 if cote == 'dessus' else 1
        pos = None
        for f in range(debut, fin + 1):
            k = f + 1  # images[0] = l'arme au repos
            cand = [g for g in morceaux(anim[k])[1:] if abs(len(g) - taille) <= 3]
            if cand:
                g = cand[0]
                cx = round(sum(p[0] for p in g) / len(g))
                pos = (cx, (min(p[1] for p in g) - 1) if sens < 0 else (max(p[1] for p in g) + 1))
            elif pos:  # chargeur collé à l'arme cette image-là : la main suit l'arme
                pos = (pos[0] + corps[k][0] - corps[k - 1][0], pos[1] + corps[k][1] - corps[k - 1][1])
            if pos:
                resultat[k][1] = pos
        premier = next((resultat[f + 1][1] for f in range(debut, fin + 1) if resultat[f + 1][1]), None)
        if not premier:
            continue
        for d, f in ((4, debut - 1), (8, debut - 2)):
            if f >= 0 and not resultat[f + 1][1]:
                resultat[f + 1][1] = (premier[0], premier[1] + d * sens)
        for d, f in ((4, fin + 1), (8, fin + 2)):
            k = f + 1
            if k < len(anim) and not resultat[k][1]:
                resultat[k][1] = (pos[0] + corps[k][0] - corps[fin + 1][0], pos[1] + d * sens + corps[k][1] - corps[fin + 1][1])
    return resultat


def main():
    os.makedirs(SORTIE, exist_ok=True)
    infos = {}
    for fichier, ident, dossier, anim in ARMES:
        base = nettoyer(charger(dossier, fichier))
        images = [base]
        if anim:
            planche = Image.open(os.path.join(G, 'animations', anim + '.png')).convert('RGBA')
            n = planche.width // 512
            n = GARDER.get(ident, n)
            images += [nettoyer(planche.crop((i * 512, 0, i * 512 + 512, 512)).resize((128, 128), Image.NEAREST)) for i in range(n)]
            if ident in GARDER:
                images.append(base.copy())
        poignee, bouche = estimer(base)
        bx, by = base.getbbox()[:2]
        if ident in POIGNEE:
            poignee = [bx + POIGNEE[ident][0], by + POIGNEE[ident][1]]
        bouche = BOUCHE.get(ident, bouche)
        if anim or ident in POMPE:
            mains = mains_animees(base, images, poignee, ident)
            for im, (g, autre) in zip(images, mains):
                # La main du pistolet tient l'arme à deux mains (la paume + les
                # doigts de l'autre main dessous) : quand l'autre main part
                # chercher le chargeur ou tient la pompe, il ne reste que la paume.
                if autre:
                    poser(im, PAUME, *g, (3, 3))
                else:
                    poser_main(im, *g)
                if autre:
                    # sur la pompe : devant ; sous un chargeur : derrière lui
                    poser(im, PAUME, *autre, (3, 3), derriere=ident not in POMPE)
        else:
            for im in images:
                poser_main(im, *poignee)
        # cadre commun à toutes les images (+2 px pour le contour blanc)
        boites = [im.getbbox() for im in images if im.getbbox()]
        x0 = min(b[0] for b in boites) - 2
        y0 = min(b[1] for b in boites) - 2
        x1 = max(b[2] for b in boites) + 2
        y1 = max(b[3] for b in boites) + 2
        cl, ch = x1 - x0, y1 - y0
        n = len(images) - 1
        sortie = Image.new('RGBA', (cl * max(1, n), ch * (2 if n else 1)), (0, 0, 0, 0))
        for k, im in enumerate(images):
            case = im.crop((x0, y0, x1, y1))
            sortie.paste(case, ((0 if k == 0 else (k - 1) * cl), 0 if k == 0 else ch))
        sortie.save(os.path.join(SORTIE, ident + '.png'))
        infos[ident] = {
            'case': [cl, ch],
            'pivot': [poignee[0] - x0, poignee[1] - y0],
            'bouche': [bouche[0] - x0, bouche[1] - y0],
            'animation': n,
        }
        print(ident, infos[ident])
    with open(os.path.join(SORTIE, 'guns.json'), 'w') as f:
        json.dump(infos, f, indent=1)


if __name__ == '__main__':
    main()
