"""Garde et rat : packs gratuits de Phewcumber (même auteur que le zombie et le
squelette), dans ~/Desktop/project/Monstre/. Copiés tels quels (planches de 6
images de 64 × 64, tournées vers la gauche ; le jeu ajoute le contour).

 - garde : « FREE Skeleton Pack », version Default, épée seule ; son bouclier
   (la différence entre la planche « épée + bouclier » et « épée seule »,
   première image) à part, dans bouclier.png : le jeu le tient du côté où il
   pare (rendu/dessin.js) ;
 - rat : « RatPack_v1-00 », version grise (la course pour la marche).
"""
import os, shutil
from PIL import Image

M = os.path.expanduser('~/Desktop/project/Monstre/')
S = os.path.join(os.path.dirname(__file__), '..', 'public', 'sprites')
SQ = M + 'FREE_SkeletonPack_ByPhewcumber/Default/'
COPIES = {
    'garde/marche.png': SQ + 'Walk/Sword/MP_Skeleton_Default_Walk_Sword.png',
    'garde/repos.png': SQ + 'Idle/Sword/Skeleton_Default_Idle_Sword.png',
    'rat/marche.png': M + 'RatPack_v1-00/1_Gray/Rat_Gray_Run.png',
    'rat/mort.png': M + 'RatPack_v1-00/1_Gray/Rat_Gray_Dead.png',
}
for dest, src in COPIES.items():
    shutil.copyfile(src, os.path.join(S, dest))
    print(dest)

# Le bouclier : les pixels de la planche « épée + bouclier » qui changent,
# dans la première image, recadrés au plus juste
a = Image.open(SQ + 'Walk/Sword/MP_Skeleton_Default_Walk_Sword+Shield.png').convert('RGBA')
b = Image.open(SQ + 'Walk/Sword/MP_Skeleton_Default_Walk_Sword.png').convert('RGBA')
d = Image.new('RGBA', (64, 64), (0, 0, 0, 0))
for y in range(64):
    for x in range(64):
        p = a.getpixel((x, y))
        if p[3] > 0 and p != b.getpixel((x, y)):
            d.putpixel((x, y), p)
d.crop(d.getbbox()).save(os.path.join(S, 'garde/bouclier.png'))
print('garde/bouclier.png', d.getbbox())
