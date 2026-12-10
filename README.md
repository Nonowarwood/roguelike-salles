# Roguelike · salle d'essai

Prototype d'un roguelike salle par salle, en vue de dessus façon twin-stick.

## Déroulement

- La partie commence dans **la planque** (`CONFIG.planque`,
  `src/jeu/planque.js`, `src/rendu/planque.js`), hors de l'étage : un stand
  de tir à gauche (ligne au sol, cibles avec leurs DPS), à droite **la
  boutique** (voir plus bas), et quelques meubles (juke-box, machine à sous,
  borne d'arcade, aquarium, fauteuil). La jauge du dé remplie sur les cibles
  est rendue telle qu'en arrivant. On descend par la
  **trappe**, au milieu : le héros tombe du plafond dans la 1re salle de
  l'étage.
- **Machine à sous** (`CONFIG.machine`, `src/jeu/machine.js`,
  `src/rendu/rouleaux.js`), dans la planque près de la boutique : la touche
  d'action mise (20 $, +10 $ par étage), trois rouleaux tournent au-dessus
  d'elle et s'arrêtent l'un après l'autre. L'issue est tirée au poids
  d'abord (`issues`), les rouleaux la montrent : trois pareils paient la
  mise × 3 à × 8, trois 7 (jackpot) × 5 et un choix d'atouts au sol, trois
  jetons un soin, une paire de cerises rend la mise ; trois crânes maudissent
  (la prochaine salle de combat a 2 élites et un ennemi de plus, `m.maudit`).
  Perdante en moyenne ; ses gains ne passent pas par l'avidité.
- **Argent et boutique** (`CONFIG.argent`, `CONFIG.boutique`,
  `src/jeu/argent.js`, `jeu/planque.js`) : chaque ennemi tué lâche des
  1 $ environ (plus pour les élites, 25 $ pour le boss, +20 % par étage :
  ~130 $ au 1er étage), en billets qui jaillissent puis filent vers le héros
  le plus proche ; salle vidée, ils viennent tout seuls. La cagnotte (sous
  LIFE, à côté d'une liasse en 3D qui se balance comme la petite mallette) est celle de l'équipe. Au comptoir de
  la planque, sous l'enseigne néon : arme suivante / précédente (E / A en
  AZERTY) font défiler le stock, TAB / I achète ; l'article tombe devant le
  comptoir, à ramasser. Stock refait à chaque passage : 2 armes qu'on n'a
  pas (prix selon le rang), 2 soins, une extension de mallette (si elle peut
  grandir) et un cœur max. Pas assez : le prix clignote en rouge et le
  comptoir tremble. F2 › OBJETS › +100 $ / BILLETS pour essayer.
- Un **étage** est un plan de 8 à 12 salles reliées par des portes, sans
  boucle. On part de la salle de départ ; le **boss** (le jeton géant) attend
  dans le cul-de-sac le plus éloigné. Une fois battu, la même trappe sort du
  sol au milieu de sa salle et les portes se rouvrent : on descend quand on
  veut. Elle ramène à la planque, d'où on repart pour l'étage suivant
  (`CONFIG.planque.entreEtages: false` : droit à l'étage suivant). Ennemis
  plus nombreux et plus solides à chaque étage, boss plus costaud.
- **Salles en ville en ruine** (`CONFIG.ruine`, `src/jeu/ruine.js`,
  `src/rendu/sol-ruine.js`, `src/rendu/ruine.js`) : une salle sur deux
  (`part`) et, pour l'essai, la salle de départ de chaque étage (`depart`)
  deviennent une rue : trottoirs le long des murs, asphalte fissuré (peu
  contrasté, pour que les obstacles se lisent), ligne jaune, quelques
  détritus, murs de briques. Des **obstacles** en 3D (sacs de sable,
  barrières en béton, barricades, voitures, barils, pneus, gravats) arrêtent
  héros, ennemis et balles : leurs cases
  passent à 2 dans le masque de la salle (un mur pour les collisions, du
  sol pour le dessin) ; les ennemis les contournent. Contre le mur du haut :
  bennes, distributeurs, groupes électrogènes, gravats, un arbre mort. Il
  reste toujours trois cases libres autour (et devant les portes, au
  milieu) ; un même modèle deux fois au plus par salle, loin l'un de l'autre.
- **Mobilier du casino** (`CONFIG.mobilier`, `src/jeu/mobilier.js`,
  `src/rendu/mobilier.js`) : chaque zone du casino (`CONFIG.zones[i].mobilier`)
  a ses meubles du pack « Modern Interiors » de LimeZu. Contre le mur du
  haut : plantes, palmiers, fauteuils et guéridons (le hall), étagères à
  bouteilles, lampadaires et piano (le salon privé), bornes d'arcade, frigo
  et casiers (la salle des machines), vitrines, vases sur socle et portes
  blindées (la chambre forte), piano, bar et fauteuils clairs (le
  penthouse). Au milieu des combats, seulement des tables qui couvrent
  (billards, guéridons ; pas chez le boss, aux trésors ni chez le
  croupier) : les plantes et le reste restent contre les murs, et il n'y a
  pas de colonnes. Comme les obstacles de la ruine, leurs cases arrêtent
  héros, ennemis et balles, et les ennemis les contournent ; ils se posent
  loin des portes, avant les cartons. Des tableaux à cadre doré
  s'accrochent au papier peint, entre les appliques (les mêmes à chaque
  visite). Le pack n'est pas publié : `python3 scripts/extraire-interieurs.py`
  refait `public/sprites/interieurs/` depuis le zip ; sans lui, les salles
  restent nues.
- L'étage est une **grille de modules** de 20 × 13 tuiles (`CONFIG.salle`,
  `src/jeu/etage.js`) : chaque salle en couvre un rectangle (1 × 1, 2 × 1,
  1 × 2, 2 × 2, 3 × 2, 2 × 3) ou un L (2 × 2 moins un coin, qui est du vide),
  au hasard selon `empreintes`. Une porte peut s'ouvrir au milieu de chaque
  côté de module qui donne dehors : une grande salle a plusieurs portes sur
  un même côté (4 portes par salle au plus, `portesMax`). Le départ est un
  2 × 2 ; le boss un 2 × 2 ou un 3 × 2, accroché à la salle la plus
  éloignée ; trésor et salle dorée sont des 1 × 1 en culs-de-sac. Deux
  salles peuvent se toucher sans porte entre elles (l'étage reste un arbre).
- Les salles n'ont pas toutes la même **forme** (`CONFIG.etage.formes`,
  `src/jeu/forme.js`) : carrée (la plus courante), en L, couloir (avec une
  niche vers chaque porte de côté), croix, anneau (gros bloc au milieu),
  piliers. Les murs arrêtent tout le monde et les tirs ; un ennemi qui ne
  voit pas le héros le contourne, une bouteille ne tire qu'à vue. Le départ
  et le boss sont toujours carrés, comme les salles d'un seul module de
  large ou de haut et celles en L ; une forme qui boucherait une porte ou
  couperait la salle en deux est retirée.
- On peut **revenir sur ses pas** : une salle vidée le reste, ses portes
  restent ouvertes. Une plaque au-dessus de chaque porte dit où elle mène
  (« ? » tant que ce n'est pas révélé).
- **Minimap** en haut à droite : salles visitées (à leur taille, une case
  par module, avec leur forme), salles devinées derrière leurs portes, un
  couloir à chaque porte, salle actuelle qui clignote, boss en violet,
  trésor en rose, salle dorée en or.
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
- **Table du croupier** (`CONFIG.salles.croupier`, `src/jeu/croupier.js`) :
  sur ~55 % des étages, une salle 1 × 1 en cul-de-sac (pique vert sur la
  plaque et la minimap) avec une table de poker. Devant elle, la main de
  l'équipe (ses atouts) s'étale en éventail : arme suivante / précédente
  choisit une carte, la touche d'action la défausse en payant (40 $, +15 $
  par étage, +50 % au 2e échange ; ×1,5 pour tirer sans aucune carte).
  L'atout est perdu (tous ses niveaux) et le croupier distribue 3 cartes
  qu'on n'a pas, dont on prend une. Deux échanges par table. F2 › OBJETS ›
  TABLE DU CROUPIER en pose une.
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
- **Accessoires d'arme** (`CONFIG.accessoires`, à la Resident Evil) : **mis
  de côté pour l'instant** (`CONFIG.butin.accessoire: 0` : on n'en trouve
  plus ; 0.5 = un trésor sur deux a un carton de plus avec un accessoire). Dans la mallette,
  on le pose sur une arme (cadre bleu, « COMBINER ») pour l'y monter, un par
  emplacement (celui qui y était revient en main) ; R sur l'arme le retire.
  Premier accessoire : le **laser** (sous le canon) : dispersion ×0,4 et un
  trait rouge de la bouche au viseur. Les accessoires visibles (laser,
  poignée, silencieux, lunette, holo) sont collés au pixel sur l'icône de la
  mallette et le panneau de l'arme (`src/rendu/pieces-arme.js`) ; sur l'arme
  en main, c'est en pause (`CONFIG.maniement.piecesEnMain: false`). F2 › OBJETS › CARTON : UN LASER. À venir : crosses,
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
  (`CONFIG.mallette.portee`), cœurs et jauges à 15 px ; trappe, comptoir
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
- **Taille des salles** : de 20 × 13 à 60 × 26 tuiles (modules, plus haut ;
  la planque garde 30 × 20). Le nombre d'ennemis suit le sol de la salle
  (`CONFIG.etage.surface`, `densite`) ; une troupe de 5 ou plus arrive en
  deux vagues, les **renforts** entrant quand la moitié de la première est
  tombée (`CONFIG.etage.renforts`). Une **flèche** rouge au bord de l'écran
  montre chaque ennemi hors champ (blanche et clignotante quand il va tirer
  ou foncer).
- **Élites** (`CONFIG.ennemis.elite`) : un ennemi ordinaire sur ~12 à
  l'étage 1, plus souvent ensuite ; liseré rouge, braises, ×2,5 PV, plus
  rapides, tirent plus souvent (la bouteille élite lance un éventail).
- 3 cœurs, affichés en haut à gauche comme une barre LIFE à crans (sous le nom de code `CONFIG.interface.nom`) ; un coup en enlève un (invincible un instant après, et pendant la
  roulade). À zéro, ou après le dernier boss, l'**écran de fin**
  (`CONFIG.bilan`, `src/jeu/bilan.js`, `src/rendu/bilan.js`) : le jeu
  tournait sur un Macintosh Plus. L'image reste un instant, puis la caméra
  recule : c'est l'écran du Mac, posé sur le tapis d'une table de poker dans le noir,
  sous une lampe, entre des jetons, deux cartes et un dé rouge
  (`src/rendu/bilan-scene.js`, en Three.js, chargé à part pendant la partie,
  rendu à la résolution du jeu, sans lissage). L'image se brouille et
  s'éteint comme un vieux tube, un terminal vert s'ouvre pendant que la
  caméra revient face à l'écran (un seul mouvement continu), puis il tape
  le rapport de mission ligne à ligne (étage, zone, temps, ennemis abattus,
  précision, coups reçus, argent, mises gagnées, meilleure main, tombé face
  à…), puis un rang de S (ROYAL FLUSH) à D (PIGEON) sur une note sur 100, et
  un nom de code selon le style (FANTOME DU CASINO, OEIL DE LYNX, BALEINE…).
  Les records sont gardés dans le navigateur (`localStorage`) ; un record
  battu clignote en vidéo inverse. Entrée ou clic : tout afficher d'un coup,
  puis nouvelle partie. F2 › BOSS › ÉCRAN DE DÉFAITE / DE VICTOIRE.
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
lieu d'un aplat noir, une mer de nuages calculée dans la passe de lumière
(là où la toile est restée transparente). Un fond uni et trois nappes de
nuages aux bords nets (tramés sur un ou deux pixels) et au cœur plus clair,
un peu transparentes, qui dérivent chacune à sa vitesse et en parallaxe
(pour l'instant le noir et le vert du menu à tous les étages ; d'autres
palettes attendent en commentaire). Grande ombre douce de la salle (d'après
son masque de sol), poussières qui montent et scintillent sur deux plans.
Autour de l'île, une lisière émiettée : rebord vert néon en damier, points
sombres côté vide. Les coins coupés des salles (L, croix, couloir) sont du
dehors : on y voit le vide. Il s'agite en combat, vire au rouge sombre face
au boss, la lumière du héros l'éclaire près des bords ; il bouge en temps
réel, même en pause.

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
- Mobilier du casino : « Modern Interiors » de [LimeZu](https://limezu.itch.io/moderninteriors) (version complète, achetée). Usage commercial permis, **crédit obligatoire** (limezu.itch.io) ; interdit de revendre ou de redistribuer le pack, même modifié : `public/sprites/interieurs/` n'est pas publié (`.gitignore`), `scripts/extraire-interieurs.py` le refait depuis le zip (planches 16 px sans ombre).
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
- Meubles de la boutique et de la planque (comptoir, caisse, machine à sous, fauteuil, juke-box, borne d'arcade, aquarium ; l'arcade et l'aquarium du mur du bas sont tournés vers le haut, vus de dos ; le fauteuil est contre le mur de droite) et la liasse de billets de l'interface : « Interiors: Shop, Bar, Casino & Office - 80 3D Props » d'Akuyzer (modèles générés avec Tripo3D) ; utilisables dans des projets personnels et commerciaux, les fichiers d'origine ne doivent pas être revendus ni redistribués tels quels. Maillages réduits et couleurs aplaties par `scripts/extraire-boutique.py` vers `public/sprites/boutique/` (licence à côté). L'enseigne néon est dessinée en pixels (celle du pack ne se lisait plus une fois réduite).
- Ville en ruine : « PSX Post-Apocalypse Asset & Building Pack » (`~/Desktop/3d/PSX_Apocalypse_GLB`) ; usage personnel et commercial sans crédit obligatoire, interdit de revendre ou redistribuer les modèles et textures bruts. Textures réduites (32 / 48 px, 16 couleurs) et modèles convertis par `scripts/extraire-ruine.py` vers `public/sprites/ruine/` (licence à côté) ; les briques des murs sont dessinées au pixel par le script.
- Cartons : « Cardboard Boxes // PixelArt game assets » de T4Kum (https://t4kum.itch.io), CC BY 4.0 en créditant T4Kum ; les versions modifiées ne doivent pas être revendues ni redistribuées seules. Modèles et texture extraits par `scripts/extraire-cartons.py` vers `public/sprites/cartons/` (licence à côté).
- Macintosh Plus de l'écran de fin : le modèle de « ma-chambre-3d » (notre projet, `src/modeles/reve.js`, `macPlus`, et ses décalques `macplus-*.png`), repris dans `src/rendu/macplus.js` et `public/sprites/macplus/` ; rendu avec [Three.js](https://threejs.org) (licence MIT).
- Chambre de la planque : la chambre de « ma-chambre-3d » (notre projet), cuite par `scripts/cuire-planque.mjs` dans `public/sprites/planque3d/` (images de la pièce, et `chambre.glb` : le coin du bureau en 3D pour l'ordinateur, `src/rendu/ordi-scene.js`). `chambre.glb` n'est pas publié (`.gitignore`) : ses textures sont les photos des affiches, albums et photocards de la chambre ; sans lui, l'ordinateur s'ouvre à plat.
- Soins en 3D : « Retro PSX Horror Healing Item Pack (Icon & Low Poly) » (Unity, Bureau) ; modèles FBX lus par `scripts/fbx.py`, extraits avec leurs textures réduites (le spray éclairci et saturé) par `scripts/extraire-soins-re.py` vers `public/sprites/soins/`. Herbes en pot et seringue : construites dans le code (`src/rendu/volumes3d.js`). Origine et licence du pack à noter ici (aucun fichier de licence dans le paquet).
- Police : Fibberish de Nathan Scott (CC BY 3.0), version accentuée du premier jeu.
