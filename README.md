# Roguelike · salle d'essai

Prototype d'un roguelike salle par salle, en vue de dessus façon twin-stick.

## Déroulement

- La partie commence dans **la planque** (`CONFIG.planque`,
  `src/jeu/planque.js`, `src/rendu/planque.js`), hors de l'étage : un stand
  de tir à gauche (ligne au sol, trois cibles avec leurs DPS) et, contre le
  mur du haut, trois cartons ouverts : armes de poing, pistolets
  mitrailleurs, fusils d'assaut, mitrailleuse et fusils à pompe ensemble (`famille` de chaque arme). Toutes leurs armes (sauf celles déjà dans la mallette ;
  l'essai ne les donne pas) flottent au-dessus ; devant un
  carton, arme suivante / précédente (E / A en AZERTY) les font défiler, la
  touche de la mallette (TAB ou I) prend l'arme pour l'essayer ou la repose.
  L'arme essayée reste à la planque en partant, et la jauge du dé remplie
  sur les cibles est rendue telle qu'en arrivant. On descend par la
  **trappe**, au milieu : le héros tombe du plafond dans la 1re salle de
  l'étage.
- Un **étage** est un plan de 8 à 12 salles reliées par des portes, sans
  boucle. On part de la salle de départ ; le **boss** (le jeton géant) attend
  dans le cul-de-sac le plus éloigné. Une fois battu, la même trappe sort du
  sol au milieu de sa salle et les portes se rouvrent : on descend quand on
  veut. Elle ramène à la planque, d'où on repart pour l'étage suivant
  (`CONFIG.planque.entreEtages: false` : droit à l'étage suivant). Ennemis
  plus nombreux et plus solides à chaque étage, boss plus costaud.
- Les salles n'ont pas toutes la même **forme** (`CONFIG.etage.formes`,
  `src/jeu/forme.js`) : carrée (la plus courante), en L, couloir (avec une
  niche vers chaque porte de côté), croix, anneau (gros bloc au milieu),
  piliers. Les murs arrêtent tout le monde et les tirs ; un ennemi qui ne
  voit pas le héros le contourne, une bouteille ne tire qu'à vue. Le départ
  et le boss sont toujours carrés.
- On peut **revenir sur ses pas** : une salle vidée le reste, ses portes
  restent ouvertes. Une plaque au-dessus de chaque porte dit où elle mène
  (« ? » tant que ce n'est pas révélé).
- **Minimap** en haut à droite : salles visitées, salles devinées derrière
  leurs portes, salle actuelle qui clignote, boss en violet, trésor en rose,
  salle dorée en or.
- **Dé de destin** (rouge et or, lancé tout seul) :
  - à la fin du combat de la salle de départ, il fixe la forme de l'étage :
    1 → une porte, 2 → deux, 3 → trois, 4 → quatre, 5 → trois portes et
    tout le plan révélé, 6 → quatre portes et une **salle dorée** cachée
    dans l'étage (c'est la seule façon d'en avoir une) ;
  - à l'entrée de chaque salle de combat, il fixe la difficulté, sans aucun
    bonus : 6 sans surprise, 5 vigilants (+1 ennemi), 4 nerveux (+1, tirent
    plus vite), 3 renforts (+2), 2 élite (+1, et deux élites), 1 embuscade
    (+3, plus rapides).
- On commence avec le seul **pistolet**. Les autres armes se trouvent dans
  les **trésors** (deux par étage) : une arme pas encore vue dans la partie
  (de plus en plus fortes d'un étage à l'autre : `rang` de chaque arme, au
  plus étage + 1) et un soin (spray, seringue ou trousse : `CONFIG.butin`). Après un
  combat, un spray tombe parfois. **Salle dorée** : un cœur de plus au
  maximum, une **extension de mallette** (deux colonnes, puis une rangée de plus, à tour de rôle)
  et la jauge du dé.
- **Cartons** (`CONFIG.cartons`, `src/jeu/carton.js`, `src/rendu/carton.js`) :
  dans les trésors et la salle dorée, chaque objet attend dans un carton en
  3D (modèles texturés dessinés pixel par pixel, un texel par pixel, cernés
  de sombre). On le crève en tirant dessus (il tremble et perd des bouts,
  puis s'écrase au sol) ou on l'ouvre avec la touche de la mallette (il se
  tasse, ses rabats s'ouvrent) ; l'objet saute dehors, devant lui. F2 ›
  OBJETS pose des cartons n'importe où pour les essayer.
- **Soins en 3D, herbes à la Resident Evil** (`CONFIG.soins`,
  `CONFIG.melanges`, `CONFIG.herbes`, `src/rendu/soins3d.js`) : spray,
  trousse, seringue, herbes en pot et mélanges sont des modèles 3D posés au
  sol (ils ne flottent plus), et leurs icônes de la mallette en sont tirées.
  Spray, trousse et mélanges viennent du pack ; les herbes et la seringue
  sont construites en volumes (`src/rendu/volumes3d.js` : pot à huit pans,
  feuilles cambrées avec nervure, dessous et épaisseur ; seringue de verre au
  liquide vert). **Seringue** : soigne 1 et fait marcher 35 % plus vite
  pendant 15 s (traînée verte derrière le héros). Une salle
  de combat sur trois environ a une herbe en pot contre un mur : verte
  (soigne 1), rouge (rien seule), bleue (jauge du dé +50 %). Dans la
  mallette, poser une herbe sur une autre les mélange (cadre bleu, « CLIC
  COMBINER ») : verte + verte soigne 2, verte + rouge soigne tout, verte +
  bleue soigne 1 et remplit la jauge, bleue + bleue remplit la jauge, rouge
  + bleue donne +1 cran de LIFE max.
- **Accessoires d'arme** (`CONFIG.accessoires`, à la Resident Evil) : un
  trésor sur deux a un carton de plus avec un accessoire. Dans la mallette,
  on le pose sur une arme (cadre bleu, « COMBINER ») pour l'y monter, un par
  emplacement (celui qui y était revient en main) ; R sur l'arme le retire.
  Premier accessoire : le **laser** (sous le canon) : dispersion ×0,4 et un
  trait rouge de la bouche au viseur ; un petit boîtier apparaît sous le
  canon sur l'icône. F2 › OBJETS › CARTON : UN LASER. À venir : crosses,
  chargeurs, silencieux, lunettes du dossier DIY du « Basic gun pack ».
- **Ennemis de Moutons de poussière** (`CONFIG.ennemis`, dès l'étage 2 :
  `nouveaux`, 55 % des ennemis) : le **zombie cracheur** garde ses
  distances, tourne autour du héros et crache (il se penche avant) ; le
  **squelette** s'arrête, lève son épée en visant (ligne rouge au sol) puis
  fonce ; le **fantôme** traverse les murs en ondulant et s'efface par
  moments (intouchable, inoffensif, plus rapide). Sprites repris du premier
  jeu (`public/sprites/zombie`, `squelette`, `fantome`, voir leurs SOURCE.txt).
- **Juice** : hitstop (le monde se fige 55 ms sur un ennemi tué, 200 ms
  sur le boss, 90 ms quand on est touché : `m.gel`), recul de la caméra
  dans l'axe de chaque tir (plus fort pour les grosses armes et les fusils à
  pompe : `m.coup`), onde de choc à la mort des ennemis (`m.ondes`).
- Interactions plus tolérantes : on prend un objet au sol jusqu'à 26 px
  (`CONFIG.mallette.portee`), cœurs et jauges à 15 px ; trappe, présentoir
  et cartons ont chacun une large zone (jeu/planque.js, `prise`).
- **La mallette** (TAB ou I ; `CONFIG.mallette`, `src/jeu/mallette.js`,
  `src/rendu/mallette.js`) : l'inventaire, façon attaché-case. Elle tombe à
  l'écran en 3D (rendue comme le dé), les fermoirs claquent, le couvercle
  s'ouvre ; le jeu est figé tant qu'elle est ouverte. Chaque arme y prend sa
  place (`place` : 2×2 ou 3×2 pour un pistolet, 5×2 pour un fusil, 7×2 pour
  le calibre .50) et les soins aussi : il faut agencer la grille (7×4 au
  départ) et choisir quoi garder. Elle grandit avec chaque extension et
  chaque boss battu (jusqu'à 12×7) et change de modèle en s'élargissant :
  attaché-case, valise militaire (9 colonnes, sangles), malle blindée
  (11 colonnes, vert armée, coins et ferrures argent, matricule au pochoir).
  Ouverte, elle penche un peu vers la souris et « respire » (oscillations à
  peine visibles, `respiration`) ;
  la fiche de l'objet visé (dégâts, cadence, portée, chargeur, place) est
  dans un panneau à côté. Les armes portées sont celles de la mallette,
  numérotées dans l'ordre de lecture (touches 1 à 9). Près d'une arme ou
  d'un soin posé au sol, TAB ouvre la mallette avec l'objet en main.
  - clic : prendre / poser (poser sur un seul objet = l'échanger) ;
  - R ou clic droit : tourner l'objet tenu d'un quart de tour ;
  - E ou clic droit sur un objet : utiliser le soin, prendre l'arme en main ;
  - X, ou lâcher hors de la mallette : poser au sol (il reste dans la salle) ;
    on garde toujours au moins une arme ;
  - flèches + Entrée : tout se fait aussi au clavier ; TAB / Échap : fermer.
- Ennemis : le jeton fonce sur le héros ; la bouteille garde ses distances et
  lance des bulles (en éventail dès l'étage 2). Le **jeton géant** a trois
  phases (seuils marqués sur sa barre) ; à chaque phase il rugit, efface les
  bulles, repousse le héros, puis enchaîne plus vite des attaques plus
  denses : spirale de bulles, salves en éventail, anneaux avec un trou,
  ruées (ligne rouge pointillée avant ; il renvoie les balles pendant et
  projette des éclats en heurtant un mur), invocation de jetons.
- **Élites** (`CONFIG.ennemis.elite`) : un ennemi ordinaire sur ~12 à
  l'étage 1, plus souvent ensuite ; liseré rouge, braises, ×2,5 PV, plus
  rapides, tirent plus souvent (la bouteille élite lance un éventail).
- 3 cœurs, affichés en haut à gauche comme une barre LIFE à crans (sous le nom de code `CONFIG.interface.nom`) ; un coup en enlève un (invincible un instant après, et pendant la
  roulade). À zéro : PERDU, Entrée ou clic pour recommencer.
- En haut à gauche, un seul bloc sur une même grille : le nom (MR. DICE),
  LIFE et sa barre, puis la mallette (`CONFIG.mallette.hud`) : la petite
  mallette en 3D à la place d'une étiquette, sous LIFE (fermée, elle balance
  comme le dé prêt, sautille et s'entrouvre quand son contenu change), une
  barre de même départ et de même largeur que LIFE (cases prises / libres) et
  les cases libres dessous. Près d'une arme ou d'un soin au sol, la barre
  montre en clignotant la place qu'il prendrait, ou passe au rouge avec
  PLEINE s'il ne tient pas.
- Les panneaux (fiche de la mallette, arme en main) sont des écrans projetés :
  fond un peu transparent, lignes de balayage, bande claire qui descend
  (`CONFIG.interface.projection`, `src/rendu/projection.js`).

Réglages : `CONFIG.vie`, `CONFIG.ennemis`, `CONFIG.etage`, `CONFIG.destin`
(code : `src/jeu/etage.js`, `src/jeu/ennemis.js`, `src/rendu/portes.js`).
Le zombie d'entraînement (`CONFIG.mannequin`) n'est plus placé dans les salles,
mais son code est gardé.

Interface « agent secret » (`CONFIG.interface`) : polices MGS1 partout
(`police` : codec par défaut, hud pour les panneaux), vert néon pour ce qui
est choisi ou mis en valeur (menus, arme en main, chargeur, barre de vie,
tour du panneau de l'arme, mallette).

Lumière et post-traitement (WebGL) : `src/rendu/lumiere.js`, copié du premier
jeu (ombres de nuages tramées, lumières, halo, brume, bloom, étalonnage,
vignette), réglé par `CONFIG.lumiere` et `CONFIG.post`. Le ciel change à
chaque étage (jour, heure dorée, crépuscule, nuit) ; `?post=0` dans l'adresse
coupe tout pour comparer.

**Le vide** autour de la salle (`CONFIG.vide`, `src/rendu/vide.js`) : au
lieu d'un aplat noir, un abîme de peinture calculé dans la passe de lumière
(là où la toile est restée transparente). Des volutes qui tournent lentement
autour de la salle, ramenées à 5 tons (pour l'instant le vert du menu à tous les étages ;
d'autres palettes attendent en commentaire) avec une lisière tramée entre deux tons ; parallaxe (il ne suit qu'une
part du mouvement de la caméra), grande ombre douce de la salle (d'après son
masque de sol), poussières qui montent et scintillent sur deux plans. Il
s'agite en combat, vire au rouge sombre face au boss, la lumière du héros
l'éclaire près des bords ; il bouge en temps réel, même en pause.

Le sol et le vent dans l'herbe viennent du premier jeu (Moutons de poussière) :
`src/rendu/sol.js` et `src/rendu/vent.js` sont copiés tels quels.

## Lancer

```sh
npm install
npm run dev     # http://127.0.0.1:5180
```

## Commandes

| touche | action |
|---|---|
| ZQSD / WASD / flèches | se déplacer (8 directions) |
| souris | viser (le héros et le pistolet suivent le viseur) |
| clic gauche | tirer (plus vite en cliquant qu'en gardant appuyé) |
| clic droit / espace | roulade d'esquive (invincible au début) |
| R | recharger (automatique quand le chargeur est vide) |
| F | lancer le dé quand sa jauge est pleine (elle se remplit avec les dégâts infligés, en bas à gauche) : un dé en 3D roule à l'écran, le monde ralentit, la face du dessus donne un effet (1 : chargeur jeté · 2 : recharge éclair · 3 : vitesse · 4 : cadence · 5 : dégâts · 6 : jackpot) — réglages dans `CONFIG.de` |
| 1 à 9 / molette | changer d'arme (parmi celles de la mallette) |
| TAB / I | ouvrir la mallette (et prendre l'objet à portée) |
| + / − / 0 | zoom plus fort / moins fort / automatique (gardé dans le navigateur) |
| Échap / P | pause (flèches ou molette pour choisir, Entrée ou clic pour valider) ; TOUCHES pour changer les touches |
| F1 | boîtes de collision |
| F2 | menu de debug (jeu figé) : poser une arme au sol ou la ranger, taille et modèle de la mallette, la remplir ou la vider, poser soins / cœurs / jauge / extension, soigner, invincible, jauge du dé, tuer les ennemis, descendre (comme par la trappe) — `src/jeu/debug.js`, `src/rendu/debug.js` |
| N | nouveau pré (autre graine de sol) |
| H | cacher l'aide · M couper le son |

## Régler

Tout est dans `src/config.js` : vitesse, roulade (distance, durée,
invincibilité), cadence, chargeur, recharge, dégâts, PV du mannequin, caméra…
L'effet de prairie (brins qui ondulent au vent, ombres de nuages) est dans
`src/rendu/prairie.js`, réglé par `sol.brins` et `sol.nuages`.

## Couleur des mains

Les mains du pistolet prennent la couleur du héros au chargement : `pistolet.mains` dans `src/config.js` (couleurs de la planche → couleurs du héros).

## Ressources

- Héros : Dicehead, du « Dicehead and Casino Asset Pack » de [HungryGator](https://hungrygator.itch.io/dicehead-and-casino-asset-pack). Usage commercial permis en créditant HungryGator ; **interdit de redistribuer les images**, même modifiées : pas de dépôt public avec ces PNG. Ses ennemis et son décor de casino sont rangés dans `public/sprites/casino/`.
- Ancien héros (gardé dans `public/sprites/heros/`) : « Snoblin Pixel RPG Prototype Characters ».
- Pistolet : « Gun-Sprite-Sheet ».
- Touches de l'écran TOUCHES : « Simple Keys » de @beamedeighth (`public/sprites/touches/`, assemblées par `scripts/extraire-touches.py`) ; licence à vérifier sur la page du pack.
- Menu pause : d'après « Simple Pause Menu for Gamemaker » de jasontomlee (https://jasontomlee.itch.io/pause-menu-gamemaker-1-2), licence CC BY 4.0 ; refait en JS, aucun fichier du pack n'est utilisé.
- Cible : le zombie de « Moutons de poussière » (« ZombiePack_FREE », voir `public/sprites/zombie/SOURCE.txt`). L'ancien mannequin « Training Dummy 2D Pixel Art » reste dans `public/sprites/mannequin/` mais n'est plus utilisé.
- Sol : pack « Forgotten Memories » (TileSet.png), repris du premier jeu.
- Armes M16, fusil et AK-47 (retirées du jeu pour l'instant, images gardées dans `public/sprites/armes/`) : découpées des planches « vietnam_war1/2/3.png » par `scripts/extraire-armes.py`.
- Icônes des armes sans les mains (mallette, panneau, armes au sol) : `scripts/extraire-icones.py`, depuis les dessins d'origine du même pack, vers `public/sprites/guns/icones/` ; la poignée du pistolet de départ est redessinée à la main.
- 21 armes du « Basic gun pack » (Bureau ; G18 et variantes, P320, Desert Eagle, Chippa Rhino, PPG-22 et PPG-36 plasma, pistolet en mousse Gerf, TMP, PPSh-41, ACR, AUG, SR15, Vintorez, KS-23, Trench gun, Barrett) : extraites par `scripts/extraire-basic-guns.py` vers `public/sprites/guns/` et `icones/` (même nettoyage et même main que les autres ; poignées placées à l'œil dans `POIGNEE`). Pas d'animation de recharge dans ce pack ; les pièces du dossier DIY (crosses, chargeurs, lunettes, silencieux) ne sont pas encore utilisées. Une arme peut avoir `balle` (couleur du tir : plasma, mousse) et `douille: false`. Origine et licence du pack à noter ici (aucun fichier de licence dans le dossier).
- 13 armes du dossier « guns » (Bureau, jusqu’au Calibre .50 ; les « other guns » ne sont pas gardées) : extraites par `scripts/extraire-guns.py` vers `public/sprites/guns/` (ombre retirée, noirs passés au violet du héros, main blanche posée sur la poignée ; `POIGNEE` dans le script pour la déplacer). Les grenades du pack ne sont pas encore utilisées. Origine et licence du pack à noter ici.
- Polices de l'interface « agent secret » (panneau de l'arme) : « MGS1 Fonts » d'Andrew Gleeson (https://gleeson.itch.io/mgs1-fonts), recréations des polices de Metal Gear Solid (1998), licence CC BY-SA 4.0 : usage libre, même commercial, en créditant l'auteur ; si on modifie les polices elles-mêmes, les modifications se partagent sous la même licence. Fichiers dans `public/polices/` (licence et lisez-moi à côté). Pas d'accents ni de minuscules : `texteNet` les retire (voir `src/rendu/texte.js`).
- Murs : gabarit de salle de Wall.png du pack « Resurrected RPG 1.1 » d'Immunity (`scripts/extraire-murs-effets.py`).
- Fumées et poussière : « Smoke Effect 01 » et « Smoke N Dust 03 » (dossier moutons de poussiere/Monstre).
- Cartons : « Cardboard Boxes // PixelArt game assets » de T4Kum (https://t4kum.itch.io), CC BY 4.0 en créditant T4Kum ; les versions modifiées ne doivent pas être revendues ni redistribuées seules. Modèles et texture extraits par `scripts/extraire-cartons.py` vers `public/sprites/cartons/` (licence à côté).
- Soins en 3D : « Retro PSX Horror Healing Item Pack (Icon & Low Poly) » (Unity, Bureau) ; modèles FBX lus par `scripts/fbx.py`, extraits avec leurs textures réduites (le spray éclairci et saturé) par `scripts/extraire-soins-re.py` vers `public/sprites/soins/`. Herbes en pot et seringue : construites dans le code (`src/rendu/volumes3d.js`). Origine et licence du pack à noter ici (aucun fichier de licence dans le paquet).
- Police : Fibberish de Nathan Scott (CC BY 3.0), version accentuée du premier jeu.
