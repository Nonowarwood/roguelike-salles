"""Garde et rat : packs gratuits de Phewcumber (même auteur que le zombie et le
squelette), dans ~/Desktop/project/Monstre/. Copiés tels quels (planches de 6
images de 64 × 64, tournées vers la gauche ; le jeu ajoute le contour).

 - garde : « FREE Skeleton Pack », version Default, épée + bouclier ;
 - rat : « RatPack_v1-00 », version grise (la course pour la marche).
"""
import os, shutil

M = os.path.expanduser('~/Desktop/project/Monstre/')
S = os.path.join(os.path.dirname(__file__), '..', 'public', 'sprites')
SQ = M + 'FREE_SkeletonPack_ByPhewcumber/Default/'
COPIES = {
    'garde/marche.png': SQ + 'Walk/Sword/MP_Skeleton_Default_Walk_Sword+Shield.png',
    'garde/repos.png': SQ + 'Idle/Sword/Skeleton_Default_Idle_Sword+Shield.png',
    'rat/marche.png': M + 'RatPack_v1-00/1_Gray/Rat_Gray_Run.png',
    'rat/mort.png': M + 'RatPack_v1-00/1_Gray/Rat_Gray_Dead.png',
}
for dest, src in COPIES.items():
    shutil.copyfile(src, os.path.join(S, dest))
    print(dest)
