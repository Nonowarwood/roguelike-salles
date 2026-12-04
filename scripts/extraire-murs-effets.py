"""Prépare les murs et les fumées.

Murs : dans Wall.png du pack « Resurrected RPG 1.1 » (Immunity), le gabarit de
salle en (240, 64) → (433, 211) : dessus des murs, face du mur du haut
(corniche, bande lisse, briques moussues), côtés, coins et rebord du bas.
Rangé tel quel dans public/sprites/murs/salle.png ; le jeu le découpe en
tranches (CONFIG.murs).

Fumées : planches « Smoke Effect 01 » et « Smoke N Dust 03 » (dossier
moutons de poussiere/Monstre), copiées dans public/sprites/effets/.

    python3 scripts/extraire-murs-effets.py
"""
import shutil
from pathlib import Path
from PIL import Image

BUREAU = Path.home() / 'Desktop'
JEU = Path(__file__).resolve().parent.parent / 'public' / 'sprites'

mur = Image.open(BUREAU / 'environnement et upadate du matin' / 'Resurrected RPG 1.1' / 'Wall.png').convert('RGBA')
(JEU / 'murs').mkdir(parents=True, exist_ok=True)
mur.crop((240, 64, 433, 211)).save(JEU / 'murs' / 'salle.png')

M = BUREAU / 'moutons de poussiere' / 'Monstre'
EFFETS = {
    'Smoke Effect 01/Smoke VFX3.png': 'pas.png',  # 10 × (32 × 16) : petites bouffées
    'Smoke Effect 01/Smoke VFX 1.png': 'elan.png',  # 9 × (48 × 32) : trait de fumée qui part vers la gauche
    'Smoke N Dust 03/SmokeNDust P03 VFX 3.png': 'freinage.png',  # 7 × (64 × 64) : poussière rasante vers la gauche
    'Smoke N Dust 03/SmokeNDust P03 VFX 5.png': 'bouffee.png',  # 8 × (32 × 32)
}
(JEU / 'effets').mkdir(parents=True, exist_ok=True)
for src, dst in EFFETS.items():
    shutil.copy(M / src, JEU / 'effets' / dst)
print('ok')
