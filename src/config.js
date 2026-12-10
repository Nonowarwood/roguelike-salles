// TOUS LES RÉGLAGES au même endroit : vitesses, roulade, pistolet, mannequin,
// caméra, sol. Les distances sont en pixels du jeu (une tuile = 16 px), les
// durées en secondes. Le monde est dessiné en basse résolution (environ
// `ecran.hauteur` pixels de haut), puis agrandi d'un nombre entier de fois.

// Bandes du mur du haut (voir `murs`) : la face visible fait leur hauteur moins le dessus.
const MURS_BANDES = [[0, 16], [32, 48], [80, 129]];
const MURS_FACE = MURS_BANDES.reduce((n, [a, b]) => n + b - a, 0) - 16;

export const CONFIG = {
  // `hauteur` : hauteur visée de l'image en pixels du jeu ; l'agrandissement
  // est le nombre entier le plus proche. Plus c'est grand, moins c'est zoomé.
  // En jeu : + et − changent le zoom (gardé dans ce navigateur), 0 revient à l'automatique.
  ecran: { hauteur: 330, fond: '#0f0c12' },

  // Le vide autour de la salle (rendu/vide.js), peint par la carte graphique :
  // une mer de nuages autour de la salle-île. 5 tons par étage (`palettes`) :
  // le fond, les trois nappes de nuages (de la plus basse à la plus haute),
  // le cœur des nappes ; `eclat` : les poussières qui montent. Rouge sombre
  // face au boss. `parallaxe` : part du mouvement de la caméra que suit la
  // nappe du milieu (0 : immobile, 1 : collée à la salle ; celle du bas moins,
  // celle du haut plus) ; `echelle` : taille des nuages (px) ; `agitation` :
  // vitesse en plus en combat ; `ombre` : ombre de la salle sur les nuages.
  // `lisiere` : le bord émietté de l'île (rebord `clair` de `largeur` px en
  // moyenne, damier `gris`, points `sombre` côté vide ; largeur 0 : sans).
  // Il est animé : sa largeur ondule de ± `onde` px (un bruit qui défile, comme
  // une flamme néon), et des reflets clairs (`reflet` : 0 à 1) courent le long
  // du bord ; le tout au rythme du vide (plus vite en combat).
  // `actif: false` (ou ?post=0 dans l'adresse) : l'ancien aplat `ecran.fond`.
  vide: {
    actif: true,
    parallaxe: 0.35,
    echelle: 110,
    trame: 0.6, // bord tramé des nappes (0 : net, 1 : ~2 px de trame)
    agitation: 1.4,
    ombre: 0.45,
    lisiere: { largeur: 3, clair: '#8affb8', gris: '#2fb86a', sombre: '#010604', onde: 1.4, reflet: 0.6 },
    // Une palette par étage (la dernière sert ensuite), pour un lieu qui n'a
    // pas la sienne dans `decors` (plus utilisée) : le noir et le vert néon du menu
    palettes: [{ nom: 'néon', couleurs: ['#030706', '#07140e', '#0b2016', '#10301f', '#1f7d48'], eclat: '#9dffc4' }],
    // Essais gardés pour plus tard (à remettre dans `palettes`, une par étage) :
    // { nom: 'rose', couleurs: ['#deafad', '#eabbbd', '#f2c3c6', '#f6cfd5', '#fbe2e8'], eclat: '#fff6f7' }, (lisière crème : '#f3ede4', '#cfc4bb', '#5a2a30')
    // { nom: 'abysse', couleurs: ['#07070d', '#0c1020', '#132038', '#1d3550', '#2f5a6e'], eclat: '#8fe6d0' },
    // { nom: 'braise', couleurs: ['#0a0608', '#170c12', '#2a1420', '#43202a', '#6e3a34'], eclat: '#f6c17a' },
    // { nom: 'orchidée', couleurs: ['#08060e', '#130c22', '#22123a', '#371a52', '#5a2a6e'], eclat: '#ff9ad8' },
    // { nom: 'nuit', couleurs: ['#040509', '#080b16', '#0d1427', '#15203c', '#223860'], eclat: '#a8dcff' },
    boss: { couleurs: ['#080406', '#170609', '#280a10', '#3d0f18', '#ff3b4f'], eclat: '#ff8a6a' },
    // Le vide des étages, selon leur décor (un décor absent d'ici : un aplat
    // sombre) : sa palette, sa lisière (`vif` : la couleur des reflets qui
    // courent dessus), et `figures` : les poussières deviennent des
    // enseignes de cartes qui montent en scintillant (♥ ♦ en `rouge`, ♠ ♣
    // dans la couleur des éclats ; 'bureau' : des papiers).
    decors: {
      // La planque (un bureau) : un ciel de nuit bleu, une lisière crème, et
      // des papiers qui flottent (feuilles, trombones ; les post-it en `rouge`)
      planque: {
        couleurs: ['#05070c', '#0a1220', '#101b2e', '#17263d', '#2c4560'],
        eclat: '#f1e6cf',
        rouge: '#f4d58d',
        figures: 'bureau',
        lisiere: { largeur: 2, clair: '#f1e6cf', gris: '#9c8f7a', sombre: '#05070c', onde: 0.8, reflet: 0.6, vif: '#ffffff' },
      },
      casino: {
        couleurs: ['#06040a', '#100a18', '#181024', '#211630', '#40274f'], // (une fumée de velours prune, plus sombre que la salle)
        eclat: '#f4d58d',
        rouge: '#e0566c',
        figures: 'cartes',
        lisiere: { largeur: 2, clair: '#f4d58d', gris: '#b07a2c', sombre: '#0a070d', onde: 0.9, reflet: 0.7, vif: '#fff6d8' },
      },
    },
  },

  // Les salles : l'étage est une grille de « modules » de `module` tuiles
  // (20 × 13) ; une salle en couvre un rectangle (1 × 1 à 3 × 2), ou un L
  // (2 × 2 moins un) : `empreintes`, et leurs chances relatives. 2 × 2 :
  // l'ancienne salle de 40 × 26 tuiles (plus grande que l'écran, la caméra
  // suit). Une porte peut s'ouvrir au milieu de chaque côté de module qui
  // donne dehors : une grande salle a plusieurs portes par côté. Le départ
  // est un 2 × 2 ; le boss un grand rectangle (`boss`) ; trésor et salle
  // dorée un 1 × 1 (jeu/etage.js). La planque garde sa taille (`planque.taille`).
  // Fermée par des murs (`murs` plus bas). Le mur du haut montre sa face
  // (`face` px de haut, vue de trois quarts, déduite des bandes du gabarit) ;
  // les autres ne montrent que leur dessus.
  salle: {
    module: [20, 13],
    tuile: 16,
    face: MURS_FACE,
    empreintes: { '1x1': 2, '2x1': 2.5, '1x2': 1.5, '2x2': 3, '3x2': 1.2, '2x3': 0.8, L: 2 },
    boss: { '2x2': 1, '3x2': 1 },
    portesMax: 4, // portes d'une salle au plus
  },

  joueur: {
    // Dicehead (« Dicehead and Casino Asset Pack » de HungryGator) : cases de
    // 32 × 32. Chaque planche : `images` par ligne, `fps`, et la ligne de
    // chaque direction (face, dos, gauche, droite). Le repos n'existe que de
    // face : dans les autres directions, il garde la 1re image de la marche.
    // `echelle` : ses pixels sont affichés × echelle (1 = taille réelle).
    // `bob` : l'arme descend d'un pixel une image sur deux (pour un héros qui sautille).
    // Ancien héros : Snoblin, /sprites/heros (idle.png, walk.png : 3 lignes
    // face, profil droite, dos ; echelle 2, pied [16, 23]).
    case: 32,
    echelle: 1,
    pied: [16, 31], // point de l'image posé au sol
    bob: false,
    planches: {
      repos: { image: 'repos', images: 5, fps: 7, lignes: { face: 0 } },
      marche: { image: 'marche', images: 8, fps: 13, lignes: { face: 0, dos: 1, gauche: 2, droite: 3 } },
      // `poids` : part de la roulade donnée à chaque image (les poses debout du
      // début et de la fin sont brèves, le plongeon dure).
      roulade: { image: 'roulade', images: 6, poids: [0.35, 0.8, 1.15, 1.15, 1.1, 0.7], lignes: { droite: 0, gauche: 1, dos: 2, face: 3 } },
    },
    // Les tenues, dans l'ordre du porte-manteau de la planque (null : le
    // costume du pack ; les autres : rendu/skins.js)
    tenues: [null, 'commando'],
    vitesse: 132, // px/s (un peu plus de 8 tuiles par seconde)
    reactivite: 28, // plus c'est haut, plus il démarre et s'arrête net
    rayon: 5, // cercle de collision autour des pieds
    // Côtés vers lesquels il se tourne d'après la visée : dos si la visée est à
    // moins de `dos` radians de la verticale vers le haut, face pour `face` vers le bas.
    cones: { dos: 0.7, face: 0.85 },
    // Roulade d'esquive : `distance` px parcourus en `duree` s (rapide au début,
    // ralentit à la fin), invincible pendant les `invincible` premières
    // secondes, puis `recuperation` avant la suivante. Il saute de `hauteur` px
    // (l'animation du pack montre déjà le plongeon : petit saut en plus). Sans
    // planche `roulade`, il fait un tour sur lui-même. Une roulade demandée un
    // peu trop tôt (`tampon` s avant la fin) part dès qu'elle peut.
    // `freinage` : 2 = démarre fort et freine tout du long, 4 = vitesse presque
    // constante qui ne freine qu'à la fin.
    roulade: { duree: 0.55, distance: 100, freinage: 3.5, invincible: 0.38, recuperation: 0.1, hauteur: 2, tampon: 0.12 },
  },

  // Ce qui vaut pour toutes les armes. `main` : où se tient la poignée par
  // rapport aux pieds du héros (x vers le côté où il vise). `ranger` /
  // `sortir` : secondes pour ranger l'arme au début d'une roulade (ou d'un
  // changement d'arme) et la ressortir, avec un petit `rebond` (part de taille
  // en plus au milieu de la sortie).
  // `couleurs` : au chargement, chaque couleur de la planche d'une arme
  // (à gauche) devient celle du héros (à droite) : peau des mains et contour
  // noir. Dicehead n'a pas de mains dessinées : blanches comme le dé, ombres
  // gris-vert et gris-violet comme ses côtés, contour violet très sombre.
  // (Snoblin : '#f5d094' → '#ad99ac'.) `contour` : liseré extérieur d'un
  // pixel (le blanc de Dicehead), ajouté après la réduction (`taille` de chaque arme).
  maniement: {
    // Recharge des armes sans animation de recharge : l'arme se lève de
    // `angle` radians (et descend de `baisse` px), en douceur, pendant
    // `monte` puis redescend pendant `descend` (parts de la recharge).
    recharge: { angle: 0.32, baisse: 1, monte: 0.25, descend: 0.3 },
    main: [6, -8],
    ranger: 0.07,
    sortir: 0.14,
    rebond: 0.18,
    // Idle commun à toutes les armes, quand le héros est à l'arrêt et qu'il ne
    // tire ni ne recharge depuis `attente` s : l'arme respire avec lui (elle
    // suit la tête de Dicehead dans son animation de repos, 1 px) et un reflet
    // traverse le métal toutes les `periode` s.
    // Accessoires montés dessinés sur l'arme en main et son panneau
    // (rendu/pieces-arme.js). Coupé : le rendu n'est pas au point.
    piecesEnMain: false,
    idle: {
      attente: 0.4,
      // l'arme se balance doucement autour de la main (radians, secondes)
      balance: { angle: 0.07, periode: 2.2 },
      reflet: { periode: 7, duree: 0.55, largeur: 2, pente: 0.6, couleur: 'rgba(255, 255, 255, 0.9)' },
      // étincelle au bout du canon quand le reflet y arrive (secondes)
      etincelle: { duree: 0.35, couleur: '#ffffff' },
    },
    contour: '#ffffff',
    couleurs: {
      '#f5d094': '#ffffff', // pistolet : peau
      '#ffdca3': '#ffffff', // fusils : peau claire
      '#cda372': '#c7dcd0',
      '#da9a5b': '#c7dcd0',
      '#89411f': '#7f708a', // peau dans l'ombre
      '#000000': '#2e222f', // contours noirs
      '#060608': '#2e222f',
      '#050506': '#2e222f',
      '#040405': '#2e222f',
      '#030305': '#2e222f',
      '#0a0a09': '#2e222f',
    },
  },

  // Les armes, dans l'ordre des touches 1, 2, 3, 4 (molette : suivante /
  // précédente). Chaque arme : `image`, `case` (taille d'une image de la
  // planche), `pivot` = la poignée dans la case (l'arme tourne autour),
  // `bouche` = le bout du canon, `taille` (réduction), `images` (facultatif :
  // animations de la planche, [ligne, nombre, images/s]). Sans animation de
  // recharge, l'arme se lève en tournant pendant la recharge.
  // `cadence` : délai mini entre deux tirs en cliquant vite ; `maintenu` :
  // délai en gardant le bouton enfoncé (égal à `cadence` = arme automatique).
  // `dispersion` en radians, `recul` et `secousse` en px, `portee` en px.
  armes: [
    {
      nom: 'Pistolet',
      famille: 'poing', // (planque : carton des armes de poing)
      icone: '/sprites/guns/icones/pistolet.png', // sans les mains (scripts/extraire-icones.py) : mallette, panneau, au sol
      place: [3, 2], // cases occupées dans la mallette (largeur × hauteur)
      rang: 0, // 0 : arme de départ ; 1 à 3 : trouvée dans les trésors (rang ≤ étage + 1)
      // « Gun-Sprite-Sheet » : cases de 48 × 32, ligne 0 = tir (7 images),
      // 1 = recharge (16), 2 = repos (4).
      image: '/sprites/pistolet/pistolet.png',
      case: [48, 32],
      pivot: [19, 17],
      bouche: [36, 10],
      images: { tir: [0, 7, 40], recharge: [1, 16], repos: [2, 1, 1] }, // repos : image fixe, l'idle est commun (maniement.idle)
      taille: 0.85,
      chargeur: 8,
      recharge: 1.1,
      cadence: 0.13,
      maintenu: 0.26,
      degats: 5,
      vitesseBalle: 330,
      portee: 460,
      dispersion: 0.05,
      recul: 2.5,
      secousse: 1.6,
    },
    // Armes de « guns » (scripts/extraire-guns.py) : taille de pixel d'origine,
    // main dessinée sur la poignée ; animation de recharge quand le pack en a une.
    // (Les « other guns » du pack ne sont pas gardées.)
    {
      nom: 'Colt M1911',
      famille: 'poing', // (planque : carton des armes de poing)
      icone: '/sprites/guns/icones/colt.png',
      place: [2, 2],
      rang: 1,
      image: '/sprites/guns/colt.png',
      case: [35, 39],
      pivot: [19, 14],
      bouche: [32, 10],
      images: { recharge: [1, 22] },
      chargeur: 7,
      recharge: 1.1,
      cadence: 0.12,
      maintenu: 0.24,
      degats: 7,
      vitesseBalle: 340,
      portee: 460,
      dispersion: 0.04,
      recul: 2.5,
      secousse: 1.6,
    },
    {
      nom: 'FN 509',
      famille: 'poing', // (planque : carton des armes de poing)
      icone: '/sprites/guns/icones/fn509.png',
      place: [3, 2],
      rang: 1,
      image: '/sprites/guns/fn509.png',
      case: [47, 43],
      pivot: [17, 11],
      bouche: [38, 8],
      images: { recharge: [1, 23] },
      chargeur: 17,
      recharge: 1.15,
      cadence: 0.1,
      maintenu: 0.2,
      degats: 5,
      vitesseBalle: 340,
      portee: 460,
      dispersion: 0.05,
      recul: 2,
      secousse: 1.3,
    },
    {
      nom: 'Mauser C96',
      famille: 'poing', // (planque : carton des armes de poing)
      icone: '/sprites/guns/icones/mauser.png',
      place: [3, 2],
      rang: 1,
      image: '/sprites/guns/mauser.png',
      case: [50, 50],
      pivot: [25, 32],
      bouche: [40, 27],
      images: { recharge: [1, 27] },
      chargeur: 10,
      recharge: 1.35,
      cadence: 0.13,
      maintenu: 0.13,
      degats: 6,
      vitesseBalle: 360,
      portee: 480,
      dispersion: 0.07,
      recul: 2.5,
      secousse: 1.5,
    },
    {
      nom: 'Mk25',
      famille: 'poing', // (planque : carton des armes de poing)
      icone: '/sprites/guns/icones/mk25.png',
      place: [3, 2],
      rang: 1,
      image: '/sprites/guns/mk25.png',
      case: [28, 18],
      pivot: [6, 10],
      bouche: [25, 6],
      chargeur: 15,
      recharge: 1.1,
      cadence: 0.11,
      maintenu: 0.22,
      degats: 6,
      vitesseBalle: 340,
      portee: 460,
      dispersion: 0.05,
      recul: 2,
      secousse: 1.4,
    },
    {
      nom: 'A205 silencieux',
      famille: 'poing', // (planque : carton des armes de poing)
      icone: '/sprites/guns/icones/a205.png',
      place: [4, 2],
      rang: 2,
      image: '/sprites/guns/a205.png',
      case: [53, 53],
      pivot: [21, 16],
      bouche: [45, 12],
      images: { recharge: [1, 28] },
      chargeur: 20,
      recharge: 1.4,
      cadence: 0.1,
      maintenu: 0.2,
      degats: 6,
      vitesseBalle: 360,
      portee: 480,
      dispersion: 0.03,
      recul: 1.5,
      secousse: 0.8,
      son: 'sourd',
    },
    {
      nom: 'Revolver Colt',
      famille: 'poing', // (planque : carton des armes de poing)
      icone: '/sprites/guns/icones/revolver-colt.png',
      place: [3, 2],
      rang: 1,
      image: '/sprites/guns/revolver-colt.png',
      case: [27, 18],
      pivot: [5, 10],
      bouche: [24, 4],
      chargeur: 6,
      recharge: 1.6,
      cadence: 0.2,
      maintenu: 0.38,
      degats: 12,
      vitesseBalle: 380,
      portee: 520,
      dispersion: 0.02,
      recul: 3.5,
      secousse: 2.4,
      son: 'lourd',
    },
    {
      nom: 'MAC-10',
      famille: 'pm', // (planque : carton des pistolets mitrailleurs)
      icone: '/sprites/guns/icones/mac.png',
      place: [4, 2],
      rang: 2,
      image: '/sprites/guns/mac.png',
      case: [53, 44],
      pivot: [20, 16],
      bouche: [39, 11],
      images: { recharge: [1, 41] },
      chargeur: 32,
      recharge: 1.6,
      cadence: 0.055,
      maintenu: 0.055,
      degats: 3,
      vitesseBalle: 330,
      portee: 400,
      dispersion: 0.16,
      recul: 1.5,
      secousse: 1.2,
    },
    {
      nom: 'Vector',
      famille: 'pm', // (planque : carton des pistolets mitrailleurs)
      icone: '/sprites/guns/icones/vector.png',
      place: [4, 2],
      rang: 2,
      image: '/sprites/guns/vector.png',
      case: [54, 44],
      pivot: [27, 23],
      bouche: [48, 19],
      images: { recharge: [1, 22] },
      chargeur: 25,
      recharge: 1.4,
      cadence: 0.06,
      maintenu: 0.06,
      degats: 3,
      vitesseBalle: 350,
      portee: 440,
      dispersion: 0.1,
      recul: 1.5,
      secousse: 1.1,
    },
    {
      nom: 'Prototype',
      famille: 'pm', // (planque : carton des pistolets mitrailleurs)
      icone: '/sprites/guns/icones/idk.png',
      place: [4, 2],
      rang: 2,
      image: '/sprites/guns/idk.png',
      case: [34, 20],
      pivot: [9, 12],
      bouche: [31, 8],
      chargeur: 24,
      recharge: 1.4,
      cadence: 0.08,
      maintenu: 0.08,
      degats: 4,
      vitesseBalle: 390,
      portee: 480,
      dispersion: 0.07,
      recul: 2,
      secousse: 1.4,
    },
    {
      nom: 'AR',
      famille: 'fusil', // (planque : carton des fusils)
      icone: '/sprites/guns/icones/ar.png',
      place: [5, 2],
      rang: 3,
      image: '/sprites/guns/ar.png',
      case: [50, 21],
      pivot: [15, 12],
      bouche: [47, 9],
      chargeur: 30,
      recharge: 1.5,
      cadence: 0.09,
      maintenu: 0.09,
      degats: 5,
      vitesseBalle: 410,
      portee: 560,
      dispersion: 0.05,
      recul: 2.5,
      secousse: 1.6,
    },
    {
      nom: 'Mitrailleuse',
      famille: 'fusil', // (planque : carton des fusils)
      icone: '/sprites/guns/icones/lmg.png',
      place: [5, 2],
      rang: 3,
      image: '/sprites/guns/lmg.png',
      case: [45, 21],
      pivot: [13, 12],
      bouche: [42, 9],
      chargeur: 80,
      recharge: 2.6,
      cadence: 0.07,
      maintenu: 0.07,
      degats: 4,
      vitesseBalle: 400,
      portee: 540,
      dispersion: 0.12,
      recul: 2,
      secousse: 1.5,
    },
    {
      nom: 'Winchester',
      famille: 'fusil', // (planque : carton des fusils)
      icone: '/sprites/guns/icones/winchester.png',
      place: [5, 2],
      rang: 2,
      image: '/sprites/guns/winchester.png',
      case: [64, 17],
      pivot: [22, 10],
      bouche: [55, 5],
      images: { tir: [1, 11, 18] }, // pompe après chaque tir
      chargeur: 6,
      recharge: 1.9,
      cadence: 0.75,
      maintenu: 0.75,
      degats: 4,
      vitesseBalle: 330,
      portee: 230,
      dispersion: 0.24,
      recul: 5,
      secousse: 3.2,
      plombs: 7,
      son: 'chevrotine',
    },
    {
      nom: 'Calibre .50',
      sniper: true, // (pas de grand chargeur)
      famille: 'fusil', // (planque : carton des fusils)
      icone: '/sprites/guns/icones/bmg.png',
      place: [7, 2],
      rang: 3,
      image: '/sprites/guns/bmg.png',
      case: [87, 53],
      pivot: [28, 25],
      bouche: [77, 22],
      images: { recharge: [1, 43] },
      chargeur: 3,
      recharge: 2.2,
      cadence: 0.9,
      maintenu: 0.9,
      degats: 90,
      vitesseBalle: 700,
      portee: 900,
      dispersion: 0,
      recul: 6,
      secousse: 4.5,
      son: 'lourd',
    },
    // Armes du « Basic gun pack » (scripts/extraire-basic-guns.py) : taille de
    // pixel d'origine, main dessinée sur la poignée, pas d'animation de recharge.
    // `balle` : couleur du tir (plasma, mousse) ; `douille: false` : pas de douille.
    {
      nom: 'G18',
      famille: 'poing', // (planque : carton des armes de poing)
      icone: '/sprites/guns/icones/g18.png',
      place: [3, 2],
      rang: 1,
      image: '/sprites/guns/g18.png',
      case: [29, 20],
      pivot: [8, 12],
      bouche: [26, 4],
      chargeur: 17,
      recharge: 1.1,
      cadence: 0.075,
      maintenu: 0.075,
      degats: 3,
      vitesseBalle: 330,
      portee: 420,
      dispersion: 0.12,
      recul: 1.5,
      secousse: 1.1,
    },
    {
      nom: 'G18 silencieux',
      famille: 'poing', // (planque : carton des armes de poing)
      icone: '/sprites/guns/icones/g18-silencieux.png',
      place: [4, 2],
      rang: 1,
      image: '/sprites/guns/g18-silencieux.png',
      case: [39, 19],
      pivot: [9, 11],
      bouche: [36, 6],
      chargeur: 17,
      recharge: 1.15,
      cadence: 0.075,
      maintenu: 0.075,
      degats: 3,
      vitesseBalle: 340,
      portee: 440,
      dispersion: 0.09,
      recul: 1.2,
      secousse: 0.7,
      son: 'sourd',
    },
    {
      nom: 'G18 tactique',
      famille: 'poing', // (planque : carton des armes de poing)
      icone: '/sprites/guns/icones/g18-tac.png',
      place: [5, 2],
      rang: 2,
      image: '/sprites/guns/g18-tac.png',
      case: [48, 21],
      pivot: [18, 13],
      bouche: [45, 8],
      chargeur: 33,
      recharge: 1.4,
      cadence: 0.07,
      maintenu: 0.07,
      degats: 3,
      vitesseBalle: 360,
      portee: 480,
      dispersion: 0.05,
      recul: 1.2,
      secousse: 0.8,
      son: 'sourd',
    },
    {
      nom: 'P320',
      famille: 'poing', // (planque : carton des armes de poing)
      icone: '/sprites/guns/icones/p320.png',
      place: [2, 2],
      rang: 1,
      image: '/sprites/guns/p320.png',
      case: [22, 19],
      pivot: [5, 11],
      bouche: [19, 5],
      chargeur: 12,
      recharge: 1.0,
      cadence: 0.11,
      maintenu: 0.22,
      degats: 6,
      vitesseBalle: 340,
      portee: 460,
      dispersion: 0.04,
      recul: 2,
      secousse: 1.3,
    },
    {
      nom: 'Auto silencieux',
      famille: 'poing', // (planque : carton des armes de poing)
      icone: '/sprites/guns/icones/auto-silencieux.png',
      place: [4, 2],
      rang: 2,
      image: '/sprites/guns/auto-silencieux.png',
      case: [34, 20],
      pivot: [6, 10],
      bouche: [31, 5],
      chargeur: 18,
      recharge: 1.3,
      cadence: 0.08,
      maintenu: 0.08,
      degats: 4,
      vitesseBalle: 350,
      portee: 460,
      dispersion: 0.06,
      recul: 1.3,
      secousse: 0.8,
      son: 'sourd',
    },
    {
      nom: 'Desert Eagle',
      famille: 'poing', // (planque : carton des armes de poing)
      icone: '/sprites/guns/icones/deagle.png',
      place: [3, 2],
      rang: 2,
      image: '/sprites/guns/deagle.png',
      case: [28, 20],
      pivot: [6, 12],
      bouche: [25, 6],
      chargeur: 7,
      recharge: 1.5,
      cadence: 0.22,
      maintenu: 0.4,
      degats: 15,
      vitesseBalle: 400,
      portee: 540,
      dispersion: 0.03,
      recul: 4,
      secousse: 2.8,
      son: 'lourd',
    },
    {
      nom: 'Desert Eagle laser',
      famille: 'poing', // (planque : carton des armes de poing)
      icone: '/sprites/guns/icones/deagle-laser.png',
      place: [3, 2],
      rang: 2,
      image: '/sprites/guns/deagle-laser.png',
      case: [28, 21],
      pivot: [6, 13],
      bouche: [25, 7],
      chargeur: 7,
      recharge: 1.5,
      cadence: 0.22,
      maintenu: 0.4,
      degats: 15,
      vitesseBalle: 420,
      portee: 620,
      dispersion: 0,
      recul: 4,
      secousse: 2.8,
      son: 'lourd',
    },
    {
      nom: 'Chippa Rhino',
      famille: 'poing', // (planque : carton des armes de poing)
      icone: '/sprites/guns/icones/rhino.png',
      place: [3, 2],
      rang: 1,
      image: '/sprites/guns/rhino.png',
      case: [31, 19],
      pivot: [5, 11],
      bouche: [28, 6],
      chargeur: 6,
      recharge: 1.7,
      cadence: 0.18,
      maintenu: 0.34,
      degats: 13,
      vitesseBalle: 390,
      portee: 520,
      dispersion: 0.02,
      recul: 3.5,
      secousse: 2.4,
      son: 'lourd',
    },
    {
      nom: 'Rhino tactique',
      famille: 'poing', // (planque : carton des armes de poing)
      icone: '/sprites/guns/icones/rhino-tac.png',
      place: [4, 2],
      rang: 3,
      image: '/sprites/guns/rhino-tac.png',
      case: [40, 19],
      pivot: [7, 10],
      bouche: [37, 8],
      chargeur: 6,
      recharge: 1.4,
      cadence: 0.15,
      maintenu: 0.28,
      degats: 18,
      vitesseBalle: 420,
      portee: 600,
      dispersion: 0.01,
      recul: 3.5,
      secousse: 2.6,
      son: 'lourd',
    },
    {
      nom: 'PPG-22 plasma',
      famille: 'poing', // (planque : carton des armes de poing)
      icone: '/sprites/guns/icones/ppg22.png',
      place: [3, 2],
      rang: 2,
      image: '/sprites/guns/ppg22.png',
      case: [24, 22],
      pivot: [7, 14],
      bouche: [21, 5],
      chargeur: 14,
      recharge: 1.2,
      cadence: 0.14,
      maintenu: 0.2,
      degats: 8,
      vitesseBalle: 260,
      portee: 480,
      dispersion: 0.03,
      recul: 1.5,
      secousse: 1.2,
      son: 'plasma', balle: { couleur: '#7fe9ff', coeur: '#ffffff', eclat: '#bff6ff' }, douille: false,
    },
    {
      nom: 'Gerf (mousse)',
      famille: 'poing', // (planque : carton des armes de poing)
      icone: '/sprites/guns/icones/gerf.png',
      place: [3, 2],
      rang: 1,
      image: '/sprites/guns/gerf.png',
      case: [25, 18],
      pivot: [6, 10],
      bouche: [22, 5],
      chargeur: 6,
      recharge: 1.3,
      cadence: 0.2,
      maintenu: 0.3,
      degats: 2,
      vitesseBalle: 220,
      portee: 320,
      dispersion: 0.06,
      recul: 1,
      secousse: 0.4,
      son: 'mousse', balle: { couleur: '#ff9a2e', coeur: '#ffe2a8', eclat: '#ffd27a' }, douille: false,
    },
    {
      nom: 'TMP',
      famille: 'pm', // (planque : carton des pistolets mitrailleurs)
      icone: '/sprites/guns/icones/tmp.png',
      place: [3, 3],
      rang: 2,
      image: '/sprites/guns/tmp.png',
      case: [26, 28],
      pivot: [6, 10],
      bouche: [23, 6],
      chargeur: 30,
      recharge: 1.4,
      cadence: 0.05,
      maintenu: 0.05,
      degats: 3,
      vitesseBalle: 340,
      portee: 400,
      dispersion: 0.15,
      recul: 1.4,
      secousse: 1.1,
    },
    {
      nom: 'PPSh-41',
      famille: 'pm', // (planque : carton des pistolets mitrailleurs)
      icone: '/sprites/guns/icones/ppsh.png',
      place: [4, 2],
      rang: 2,
      image: '/sprites/guns/ppsh.png',
      case: [36, 18],
      pivot: [11, 10],
      bouche: [33, 5],
      chargeur: 71,
      recharge: 2.4,
      cadence: 0.06,
      maintenu: 0.06,
      degats: 3,
      vitesseBalle: 340,
      portee: 440,
      dispersion: 0.13,
      recul: 1.5,
      secousse: 1.2,
    },
    {
      nom: 'ACR',
      famille: 'fusil', // (planque : carton des fusils)
      icone: '/sprites/guns/icones/acr.png',
      place: [4, 2],
      rang: 3,
      image: '/sprites/guns/acr.png',
      case: [41, 20],
      pivot: [9, 12],
      bouche: [38, 7],
      chargeur: 30,
      recharge: 1.5,
      cadence: 0.085,
      maintenu: 0.085,
      degats: 5,
      vitesseBalle: 420,
      portee: 560,
      dispersion: 0.045,
      recul: 2.2,
      secousse: 1.5,
    },
    {
      nom: 'AUG',
      famille: 'fusil', // (planque : carton des fusils)
      icone: '/sprites/guns/icones/aug.png',
      place: [4, 2],
      rang: 3,
      image: '/sprites/guns/aug.png',
      case: [40, 19],
      pivot: [13, 11],
      bouche: [37, 7],
      chargeur: 30,
      recharge: 1.4,
      cadence: 0.08,
      maintenu: 0.08,
      degats: 5,
      vitesseBalle: 430,
      portee: 580,
      dispersion: 0.035,
      recul: 2,
      secousse: 1.4,
    },
    {
      nom: 'PPG-36 plasma',
      famille: 'fusil', // (planque : carton des fusils)
      icone: '/sprites/guns/icones/ppg36.png',
      place: [4, 2],
      rang: 3,
      image: '/sprites/guns/ppg36.png',
      case: [34, 21],
      pivot: [10, 13],
      bouche: [31, 7],
      chargeur: 40,
      recharge: 1.6,
      cadence: 0.075,
      maintenu: 0.075,
      degats: 5,
      vitesseBalle: 300,
      portee: 520,
      dispersion: 0.05,
      recul: 1.6,
      secousse: 1.2,
      son: 'plasma', balle: { couleur: '#7fe9ff', coeur: '#ffffff', eclat: '#bff6ff' }, douille: false,
    },
    {
      nom: 'SR15',
      famille: 'fusil', // (planque : carton des fusils)
      icone: '/sprites/guns/icones/sr15.png',
      place: [5, 2],
      rang: 3,
      image: '/sprites/guns/sr15.png',
      case: [49, 22],
      pivot: [17, 12],
      bouche: [46, 10],
      chargeur: 20,
      recharge: 1.5,
      cadence: 0.12,
      maintenu: 0.2,
      degats: 11,
      vitesseBalle: 520,
      portee: 700,
      dispersion: 0.015,
      recul: 2.8,
      secousse: 1.9,
    },
    {
      nom: 'Vintorez',
      famille: 'fusil', // (planque : carton des fusils)
      icone: '/sprites/guns/icones/vintorez.png',
      place: [5, 2],
      rang: 3,
      image: '/sprites/guns/vintorez.png',
      case: [44, 21],
      pivot: [14, 12],
      bouche: [41, 9],
      chargeur: 20,
      recharge: 1.6,
      cadence: 0.1,
      maintenu: 0.1,
      degats: 8,
      vitesseBalle: 460,
      portee: 640,
      dispersion: 0.03,
      recul: 1.8,
      secousse: 1,
      son: 'sourd',
    },
    {
      nom: 'KS-23',
      famille: 'fusil', // (planque : carton des fusils)
      icone: '/sprites/guns/icones/ks23.png',
      place: [5, 2],
      rang: 3,
      image: '/sprites/guns/ks23.png',
      case: [51, 18],
      pivot: [11, 10],
      bouche: [48, 4],
      chargeur: 3,
      recharge: 2,
      cadence: 0.9,
      maintenu: 0.9,
      degats: 9,
      vitesseBalle: 320,
      portee: 240,
      dispersion: 0.2,
      recul: 6,
      secousse: 4,
      plombs: 5,
      son: 'chevrotine',
    },
    {
      nom: 'Trench gun',
      famille: 'fusil', // (planque : carton des fusils)
      icone: '/sprites/guns/icones/trench.png',
      place: [6, 2],
      rang: 2,
      image: '/sprites/guns/trench.png',
      case: [55, 18],
      pivot: [13, 10],
      bouche: [52, 5],
      chargeur: 5,
      recharge: 1.8,
      cadence: 0.6,
      maintenu: 0.6,
      degats: 4,
      vitesseBalle: 330,
      portee: 230,
      dispersion: 0.26,
      recul: 4.5,
      secousse: 3,
      plombs: 6,
      son: 'chevrotine',
    },
    {
      nom: 'Barrett .50',
      sniper: true, // (pas de grand chargeur)
      famille: 'fusil', // (planque : carton des fusils)
      icone: '/sprites/guns/icones/barrett.png',
      place: [6, 2],
      rang: 3,
      image: '/sprites/guns/barrett.png',
      case: [58, 22],
      pivot: [16, 13],
      bouche: [55, 10],
      chargeur: 10,
      recharge: 2.4,
      cadence: 0.45,
      maintenu: 0.45,
      degats: 45,
      vitesseBalle: 680,
      portee: 900,
      dispersion: 0.01,
      recul: 5,
      secousse: 3.8,
      son: 'lourd',
    },
    // Armes sci-fi (scripts/extraire-scifi.py, d'après un pack de fan art) :
    // noms et traits à nous (CONFIG.traits), faits pour orienter le jeu. Les
    // armes à énergie (`reserve: Infinity`) ne manquent jamais de balles mais
    // surchauffent (trait « surchauffe » : le chargeur est ce qu'il reste
    // avant la surchauffe, il remonte quand on ne tire plus).
    { nom: 'Oursin', famille: 'poing', icone: '/sprites/guns/icones/oursin.png', place: [3, 3], rang: 2, image: '/sprites/guns/oursin.png', case: [26, 26], pivot: [7, 17], bouche: [23, 14],
      reserve: 300, chargeur: 21, recharge: 1.4, cadence: 0.09, maintenu: 0.09, degats: 3, vitesseBalle: 240, portee: 420, dispersion: 0.09, recul: 1, secousse: 0.8,
      son: 'plasma', balle: { couleur: '#ff6fb5', coeur: '#ffffff', eclat: '#ffc2e2' }, douille: false },
    { nom: 'Bruleur', famille: 'poing', icone: '/sprites/guns/icones/bruleur.png', place: [2, 2], rang: 1, image: '/sprites/guns/bruleur.png', case: [18, 18], pivot: [7, 10], bouche: [15, 6],
      reserve: Infinity, chargeur: 10, recharge: 1.6, cadence: 0.16, maintenu: 0.2, degats: 5, vitesseBalle: 260, portee: 440, dispersion: 0.04, recul: 1.5, secousse: 1.2,
      son: 'plasma', balle: { couleur: '#9dff6a', coeur: '#ffffff', eclat: '#d8ffb8' }, douille: false },
    { nom: 'Ioniseur', famille: 'pm', icone: '/sprites/guns/icones/ioniseur.png', place: [3, 2], rang: 2, image: '/sprites/guns/ioniseur.png', case: [25, 20], pivot: [11, 10], bouche: [22, 9],
      reserve: Infinity, chargeur: 30, recharge: 1.8, cadence: 0.1, maintenu: 0.1, degats: 4, vitesseBalle: 300, portee: 480, dispersion: 0.06, recul: 1.4, secousse: 1,
      son: 'plasma', balle: { couleur: '#5ad1ff', coeur: '#ffffff', eclat: '#c4f0ff' }, douille: false },
    { nom: 'Rageur', famille: 'pm', icone: '/sprites/guns/icones/rageur.png', place: [3, 2], rang: 3, image: '/sprites/guns/rageur.png', case: [25, 21], pivot: [10, 11], bouche: [22, 9],
      reserve: Infinity, chargeur: 24, recharge: 1.6, cadence: 0.09, maintenu: 0.09, degats: 4, vitesseBalle: 300, portee: 460, dispersion: 0.07, recul: 1.6, secousse: 1.2,
      son: 'plasma', balle: { couleur: '#ff5a3a', coeur: '#fff3b0', eclat: '#ffb08a' }, douille: false },
    { nom: 'Lance-rayon', sniper: true, famille: 'fusil', icone: '/sprites/guns/icones/lance-rayon.png', place: [5, 2], rang: 3, image: '/sprites/guns/lance-rayon.png', case: [49, 22], pivot: [10, 14], bouche: [46, 9],
      reserve: Infinity, chargeur: 4, recharge: 2.2, cadence: 0.5, maintenu: 0.5, degats: 30, vitesseBalle: 900, portee: 900, dispersion: 0.005, recul: 4, secousse: 3,
      son: 'plasma', balle: { couleur: '#d36bff', coeur: '#ffffff', eclat: '#f0c4ff' }, douille: false },
    { nom: 'Carabine toxique', famille: 'fusil', icone: '/sprites/guns/icones/carabine-toxique.png', place: [5, 2], rang: 2, image: '/sprites/guns/carabine-toxique.png', case: [46, 24], pivot: [17, 16], bouche: [43, 10],
      chargeur: 18, recharge: 1.6, cadence: 0.16, maintenu: 0.24, degats: 7, vitesseBalle: 480, portee: 620, dispersion: 0.02, recul: 2.2, secousse: 1.6,
      son: 'plasma', balle: { couleur: '#7dff3a', coeur: '#f4ffd8', eclat: '#c8ff8a' }, douille: false },
    { nom: 'Fusil de bord', famille: 'fusil', icone: '/sprites/guns/icones/fusil-bord.png', place: [4, 2], rang: 1, image: '/sprites/guns/fusil-bord.png', case: [40, 21], pivot: [13, 13], bouche: [37, 6],
      chargeur: 32, recharge: 1.6, cadence: 0.08, maintenu: 0.08, degats: 4, vitesseBalle: 400, portee: 500, dispersion: 0.07, recul: 1.8, secousse: 1.2 },
    { nom: 'Patrouille', famille: 'fusil', icone: '/sprites/guns/icones/patrouille.png', place: [4, 2], rang: 2, image: '/sprites/guns/patrouille.png', case: [40, 22], pivot: [13, 14], bouche: [37, 7],
      chargeur: 32, recharge: 1.5, cadence: 0.25, maintenu: 0.3, degats: 5, vitesseBalle: 440, portee: 560, dispersion: 0.04, recul: 2, secousse: 1.3 },
    { nom: 'Arroseuse', famille: 'pm', icone: '/sprites/guns/icones/arroseuse.png', place: [3, 2], rang: 1, image: '/sprites/guns/arroseuse.png', case: [27, 19], pivot: [11, 11], bouche: [24, 6],
      chargeur: 48, recharge: 1.5, cadence: 0.06, maintenu: 0.06, degats: 3, vitesseBalle: 360, portee: 400, dispersion: 0.12, recul: 1.4, secousse: 0.9 },
    { nom: 'Sang-froid', famille: 'poing', icone: '/sprites/guns/icones/sang-froid.png', place: [2, 2], rang: 2, image: '/sprites/guns/sang-froid.png', case: [19, 19], pivot: [5, 11], bouche: [16, 6],
      chargeur: 8, recharge: 1.2, cadence: 0.22, maintenu: 0.32, degats: 10, vitesseBalle: 420, portee: 560, dispersion: 0.02, recul: 3.5, secousse: 2.8, son: 'lourd' },
    { nom: 'Carambole', famille: 'poing', icone: '/sprites/guns/icones/carambole.png', place: [2, 2], rang: 2, image: '/sprites/guns/carambole.png', case: [18, 17], pivot: [6, 9], bouche: [15, 4],
      chargeur: 8, recharge: 1.2, cadence: 0.2, maintenu: 0.3, degats: 7, vitesseBalle: 380, portee: 520, dispersion: 0.03, recul: 2.8, secousse: 2 },
    { nom: 'Designateur', famille: 'fusil', icone: '/sprites/guns/icones/designateur.png', place: [5, 2], rang: 2, image: '/sprites/guns/designateur.png', case: [47, 23], pivot: [15, 15], bouche: [44, 8],
      chargeur: 15, recharge: 1.6, cadence: 0.2, maintenu: 0.32, degats: 12, vitesseBalle: 560, portee: 760, dispersion: 0.012, recul: 3, secousse: 2.2 },
    { nom: 'Boomerang', sniper: true, famille: 'fusil', icone: '/sprites/guns/icones/boomerang.png', place: [6, 2], rang: 3, image: '/sprites/guns/boomerang.png', case: [58, 23], pivot: [15, 15], bouche: [55, 10],
      reserve: 30, chargeur: 4, recharge: 2.3, cadence: 0.6, maintenu: 0.6, degats: 34, vitesseBalle: 640, portee: 480, dispersion: 0.006, recul: 5, secousse: 3.6, son: 'lourd' },
    { nom: 'Aimant', famille: 'fusil', icone: '/sprites/guns/icones/aimant.png', place: [5, 2], rang: 2, image: '/sprites/guns/aimant.png', case: [48, 20], pivot: [13, 12], bouche: [45, 6],
      chargeur: 6, recharge: 1.9, cadence: 0.7, maintenu: 0.7, degats: 4, plombs: 6, vitesseBalle: 320, portee: 220, dispersion: 0.24, recul: 4.5, secousse: 3, son: 'chevrotine' },
    { nom: 'Lance-roquettes', famille: 'fusil', icone: '/sprites/guns/icones/roquettes.png', place: [6, 3], rang: 3, image: '/sprites/guns/roquettes.png', case: [59, 25], pivot: [28, 16], bouche: [56, 8],
      reserve: 8, chargeur: 2, recharge: 2.6, cadence: 0.8, maintenu: 0.8, degats: 20, vitesseBalle: 260, portee: 600, dispersion: 0.01, recul: 7, secousse: 5, son: 'lourd' },
  ],

  // Munitions limitées (jeu/munitions.js) : chaque arme trouvée a une réserve
  // de balles en plus de son chargeur (la recharge y puise) ; l'arme de
  // départ (rang 0) n'en manque jamais. La réserve est un budget de dégâts :
  // `budget` / (dégâts × plombs) balles (au moins `min` chargeurs), × `parRang`
  // par rang au-dessus du 1er ; `reserve` dans une arme la fixe à la main.
  // À sec, l'arme passe à la suivante qui a des balles.
  // Caisses (au sol, ramassées en passant dessus) : `pleine` remplit l'arme
  // en main (sinon celle qui en manque le plus), `demi` rend `part` de leur
  // réserve à toutes les armes de la mallette.
  // Une salle de combat vidée en lâche une avec `chance` (+`manque` par salle
  // vidée sans caisse depuis la dernière ; `demi` : part des caisses qui
  // sont des demi-caisses) ; boss, mini-boss et défi : une pleine à coup sûr.
  munitions: {
    budget: 1500,
    min: 3,
    parRang: 0.15,
    chance: 0.16,
    manque: 0.07,
    demiPart: 0.6,
    demi: { part: 0.4 },
    couleur: '#f4d58d',
    // Les boîtes (scripts/extraire-munitions.py, public/sprites/munitions/) :
    // la caisse pleine vaut pour toutes les armes, alors elle montre toutes
    // les `boites` tour à tour (rendu/boites.js) : une toutes les `tour` s,
    // `bascule` : part du tour où elle tourne sur elle-même pour changer.
    // La demi-caisse : un lot de boîtes (`toutes`).
    boites: ['poing', 'pm', 'fusil', 'gros', 'chevrotine', 'plasma', 'roquette'],
    tour: 0.9,
    bascule: 0.14,
  },

  // Les traits des armes (jeu/effets-tir.js) : ce qui rend chacune unique,
  // par nom d'arme. `texte` : ce qu'on lit sur la carte de l'arme et en la
  // ramassant. Effets d'une balle :
  //  - rebonds (n), perce (n : ennemis traversés), froid ;
  //  - chercheuse (rad/s : elle tourne vers l'ennemi le plus proche devant) ;
  //  - explose { rayon, part (× les dégâts de la balle) } : à l'impact ;
  //  - eclate { n, part, portee } : au contact, n éclats en étoile ;
  //  - feu { duree, part (dégâts par seconde, × ceux de la balle) } : brûle ;
  //  - chaine { n, part, portee } : un arc électrique saute sur n ennemis ;
  //  - repousse (× le recul de l'ennemi) ; crit (chance de critique en plus) ;
  //  - distance { max, a } : dégâts × jusqu'à `max` à `a` px parcourus ;
  //  - onde { amp, freq } : elle ondule ; rebondEnnemi (n) : elle repart
  //    vers l'ennemi le plus proche après un coup ;
  //  - colle { delai, rayon, part } : elle se plante dans l'ennemi et explose ;
  //  - marque { duree, bonus } : l'ennemi touché prend `bonus` de dégâts en plus ;
  //  - explose.sprite : l'explosion dessinée (CONFIG.effets) ;
  //  - aiguilles { part, rayon, plus } : la balle reste plantée dans
  //    l'ennemi ; quand le tireur recharge, chaque ennemi piqué explose
  //    (n aiguilles × `part` × les dégâts d'une balle, dans `rayon` + `plus`
  //    px par aiguille, 40 au plus) ;
  //  - poison { duree, part } : comme le feu ; nuage { rayon, duree, dps } :
  //    l'ennemi empoisonné qui meurt laisse un nuage toxique au sol, qui
  //    empoisonne ceux qui y passent ;
  //  - ions { portee, part, tic } : un arc électrique relie la balle à la
  //    précédente (moins de `portee` px) et blesse ce qu'il traverse
  //    (`part` × les dégâts, une fois par `tic` s et par ennemi) ;
  //  - faisceau : un rayon instantané (toute sa portée d'un coup, qui
  //    traverse sans faiblir et ricoche selon `rebonds`) ;
  //  - salve { fois } : avec une rafale, si toutes ses balles touchent le
  //    même ennemi, la dernière fait `fois` × ses dégâts ;
  //  - antiBulles : la balle détruit les tirs ennemis qu'elle croise ;
  //  - rebondForce (×) : les dégâts à chaque ricochet sur un mur ;
  //    rebondVise : après un ricochet, elle file vers l'ennemi le plus proche ;
  //  - designe { force } : le premier ennemi touché est désigné (un viseur
  //    rouge) : toutes les balles de l'arme le suivent (rad/s) ; à sa mort
  //    la désignation passe au plus proche ;
  //  - boomerang { retour } : au bout de sa portée (ou contre un mur), elle
  //    revient une fois, × `retour` de dégâts, et peut retoucher les mêmes ;
  //  - singularite { rayon, duree, force, part } : le plomb du milieu ouvre,
  //    où il s'arrête, un trou qui attire les ennemis à moins de `rayon` px
  //    pendant `duree` s, puis claque (`part` × les dégâts du plomb) ;
  //  - pilotee (rad/s) : elle tourne vers le viseur du tireur, et explose
  //    en l'atteignant.
  // Effets de l'arme : rafale { n, ecart (s) } ; chauffe { depart (× délai
  // au début), temps (s pour être à fond) } ; roulette (chaque balle : un
  // effet de `ROULETTE` au hasard) ; charge { duree, max (× dégâts à fond),
  // taille } : on garde le clic, on relâche ; jumelle (px entre 2 balles
  // parallèles, pour une seule de chargeur) ; grenade { tous, rayon, part } :
  // une balle sur `tous` est une grenade ; economie (chance qu'un tir ne
  // coûte rien) ; surchauffe { regen (balles/s), delai (s) } : sans tirer
  // depuis `delai` s, le chargeur remonte seul (arme à énergie, à vide :
  // elle refroidit le temps de sa recharge) ; novaFeu { rayon, part, feu } :
  // à la surchauffe, une onde de feu part du tireur (`part` × les dégâts) ;
  // frenesie { max, duree, cadence, degats } : chaque ennemi abattu ajoute
  // un cran (au plus `max`), qui accélère le tir de `cadence` et ajoute
  // `degats` ; un cran tombe toutes les `duree` s sans tuer ; finChargeur
  // { n, rayon, part } : les `n` dernières balles du chargeur explosent ;
  // derniere { fois } : la dernière balle du chargeur fait `fois` × ses
  // dégâts et traverse tout.
  traits: {
    Pistolet: { texte: 'FIDELE : JAMAIS A SEC' },
    'Colt M1911': { texte: 'STOPPEUR : REPOUSSE FORT', repousse: 3.5 },
    'FN 509': { texte: 'RICOCHE UNE FOIS', rebonds: 1 },
    'Mauser C96': { texte: 'RAFALE DE 3', rafale: { n: 3, ecart: 0.05 } },
    Mk25: { texte: 'DOUBLE CANON', jumelle: 5 },
    'A205 silencieux': { texte: 'DISCRETE : 30 % CRITIQUES', crit: 0.3 },
    'Revolver Colt': { texte: 'ROULETTE : EFFET AU HASARD', roulette: true },
    'MAC-10': { texte: 'INCENDIAIRE', feu: { duree: 2.5, part: 0.6 } },
    Vector: { texte: 'TRAVERSE 1 ENNEMI', perce: 1, crit: 0.1 },
    Prototype: { texte: 'ARC ELECTRIQUE X2', chaine: { n: 2, part: 0.6, portee: 70 } },
    AR: { texte: 'GRENADE : 1 TIR SUR 6', grenade: { tous: 6, rayon: 34, part: 6 } },
    Mitrailleuse: { texte: 'CHAUFFE : ACCELERE', chauffe: { depart: 2.6, temps: 1.6 } },
    Winchester: { texte: 'PLOMBS QUI RICOCHENT', rebonds: 1 },
    'Calibre .50': { texte: 'TRANSPERCE TOUT', perce: 99 },
    G18: { texte: 'ECLATE AU CONTACT', eclate: { n: 2, part: 0.5, portee: 70 } },
    'G18 silencieux': { texte: 'GIVRANTE : RALENTIT', froid: true },
    'G18 tactique': { texte: 'SERPENT : ONDULE, TRAVERSE', onde: { amp: 9, freq: 15 }, perce: 1 },
    P320: { texte: 'PLUS FORTE DE LOIN', distance: { max: 2.2, a: 260 } },
    'Auto silencieux': { texte: 'TETE CHERCHEUSE', chercheuse: 3.5 },
    'Desert Eagle': { texte: 'BALLES EXPLOSIVES', explose: { rayon: 22, part: 0.7 } },
    'Desert Eagle laser': { texte: 'LASER : TRES GUIDEE', chercheuse: 8, crit: 0.15 },
    'Chippa Rhino': { texte: 'REBONDIT SUR 2 ENNEMIS', rebondEnnemi: 2 },
    'Rhino tactique': { texte: 'TRAVERSE 2 ENNEMIS', perce: 2, repousse: 2 },
    'PPG-22 plasma': { texte: 'CHARGE : GARDE, RELACHE', charge: { duree: 0.9, max: 4, taille: 2.2 } },
    'Gerf (mousse)': { texte: 'VENTOUSE EXPLOSIVE', colle: { delai: 0.9, rayon: 26, part: 4 } },
    TMP: { texte: 'MARQUE : +30 % DEGATS', marque: { duree: 4, bonus: 0.3 } },
    'PPSh-41': { texte: '1 TIR SUR 3 GRATUIT', economie: 0.33 },
    ACR: { texte: 'RAFALE DE 3', rafale: { n: 3, ecart: 0.06 } },
    AUG: { texte: 'ECLATE EN 3', eclate: { n: 3, part: 0.4, portee: 80 } },
    'PPG-36 plasma': { texte: 'REBONDIT 2 FOIS', rebonds: 2 },
    SR15: { texte: 'TRAVERSE, FORTE DE LOIN', perce: 1, distance: { max: 1.7, a: 300 } },
    Vintorez: { texte: 'GIVRANTE ET DISCRETE', froid: true, crit: 0.2 },
    'KS-23': { texte: 'PLOMBS EXPLOSIFS', explose: { rayon: 14, part: 0.6 } },
    'Trench gun': { texte: 'SOUFFLE DE DRAGON : FEU', feu: { duree: 2, part: 0.5 } },
    'Barrett .50': { texte: 'TRAVERSE ET EXPLOSE', perce: 3, explose: { rayon: 30, part: 0.5 } },
    // Armes sci-fi : chacune change la façon de jouer
    Oursin: { texte: 'AIGUILLES : EXPLOSENT A LA RECHARGE', chercheuse: 4, aiguilles: { part: 1.2, rayon: 14, plus: 1.5 } },
    Bruleur: { texte: 'SURCHAUFFE : ONDE DE FEU', surchauffe: { regen: 4, delai: 0.4 }, novaFeu: { rayon: 70, part: 3, feu: { duree: 2.5, part: 0.8 } } },
    Ioniseur: { texte: 'UN ARC RELIE LES BALLES', surchauffe: { regen: 10, delai: 0.35 }, ions: { portee: 70, part: 0.6, tic: 0.2 } },
    Rageur: { texte: 'FRENESIE : CHAQUE MORT ACCELERE', surchauffe: { regen: 9, delai: 0.35 }, frenesie: { max: 5, duree: 2.5, cadence: 0.08, degats: 0.15 } },
    'Lance-rayon': { texte: 'RAYON INSTANTANE : RICOCHE 2 FOIS', faisceau: true, perce: 99, rebonds: 2, surchauffe: { regen: 1.2, delai: 0.8 } },
    'Carabine toxique': { texte: 'POISON : NUAGE TOXIQUE A LA MORT', poison: { duree: 4, part: 0.45 }, nuage: { rayon: 28, duree: 3, dps: 6 } },
    'Fusil de bord': { texte: 'LES 6 DERNIERES BALLES EXPLOSENT', finChargeur: { n: 6, rayon: 22, part: 2 } },
    Patrouille: { texte: 'RAFALE DE 4 DANS LA CIBLE : X4', rafale: { n: 4, ecart: 0.05 }, salve: { fois: 4 } },
    Arroseuse: { texte: 'DETRUIT LES TIRS ENNEMIS', antiBulles: true },
    'Sang-froid': { texte: 'DERNIERE BALLE : X4, TRAVERSE', derniere: { fois: 4 } },
    Carambole: { texte: 'RICOCHE VERS L\'ENNEMI · +30 %', rebonds: 3, rebondForce: 1.3, rebondVise: true },
    Designateur: { texte: 'DESIGNE : TOUTES LES BALLES SUIVENT', designe: { force: 7 } },
    Boomerang: { texte: 'BOOMERANG : REVIENT X2', perce: 3, boomerang: { retour: 2 } },
    Aimant: { texte: 'SINGULARITE : REGROUPE LES ENNEMIS', singularite: { rayon: 72, duree: 1.1, force: 1100, part: 3 } },
    'Lance-roquettes': { texte: 'PILOTEE : EXPLOSE AU VISEUR', pilotee: 4.5, explose: { rayon: 46, part: 1.5, sprite: 'explosion' } },
  },

  // Synergies (jeu/synergies.js) : deux choses précises ensemble débloquent un
  // effet caché, annoncé en grand la première fois. `atouts` : il les faut
  // tous ; `arme` : l'arme en main doit avoir ce trait (un nom d'effet de
  // `traits`, ou plombs, sniper, plasma). Leur effet est codé là où il agit
  // (cherche le nom de la synergie).
  synergies: {
    billard: { nom: 'BILLARD', texte: 'APRES UN REBOND : TRAVERSE ET +25 %', atouts: ['ricochet', 'perforant'] },
    artifice: { nom: "FEU D'ARTIFICE", texte: 'LES ECLATS EXPLOSENT', atouts: ['explosif', 'eclats'] },
    esprit: { nom: 'ESPRIT FRAPPEUR', texte: 'BALLES FANTOMES TRES GUIDEES', atouts: ['chercheuse', 'fantome'] },
    tempete: { nom: 'TEMPETE', texte: 'LES ARCS GELENT · UN ARC DE PLUS', atouts: ['arc', 'glace'] },
    quitte: { nom: 'QUITTE OU DOUBLE', texte: 'LA BALLE DOUBLEE EST CRITIQUE', atouts: ['double', 'critique'] },
    puits: { nom: 'PUITS SANS FOND', texte: 'RECYCLAGE +25 %', atouts: ['recyclage', 'chargeur'] },
    coffre: { nom: 'COFFRE-FORT', texte: 'DEUX JETONS GARDES DE PLUS', atouts: ['orbite', 'gilet'] },
    bille: { nom: 'BILLE EN TETE', texte: 'LES PLOMBS REBONDISSENT 2 FOIS DE PLUS', atouts: ['ricochet'], arme: 'plombs' },
    transperce: { nom: 'TRANSPERCE-TOUT', texte: 'LE SNIPER TRAVERSE TOUT · +50 %', atouts: ['perforant'], arme: 'sniper' },
    surcharge: { nom: 'SURCHARGE', texte: 'LE PLASMA FAIT DES ARCS', atouts: ['arc'], arme: 'plasma' },
    brasier: { nom: 'BRASIER', texte: 'LE FEU SE PROPAGE A LA MORT', atouts: ['tapis'], arme: 'feu' },
    dernierMot: { nom: 'DERNIER MOT', texte: 'LA DERNIERE BALLE EXPLOSE', atouts: ['derniere'], arme: 'roulette' },
  },

  // La mallette (jeu/mallette.js, rendu/mallette.js) : l'inventaire, façon
  // attaché-case. Une grille de `colonnes` × `rangees` cases ; chaque arme
  // ou objet y prend sa place (`place` des armes et des soins) et peut être
  // tourné d'un quart de tour. Les armes portées sont celles de la mallette,
  // numérotées dans l'ordre de lecture (de gauche à droite, de haut en bas).
  // Ouverte, elle fige le jeu. Elle grandit (`agrandir` : cases en plus à
  // chaque extension, en alternance, jusqu'à `max`) avec les extensions de
  // la salle dorée et le boss de chaque étage ; selon sa largeur, elle change
  // de modèle (`modeles` : à partir de `colonnes` colonnes). `case` : px
  // d'une case (la mallette est ensuite agrandie d'un nombre entier de fois).
  // `ouverture` / `fermeture` : durée des animations 3D, en s.
  mallette: {
    colonnes: 7,
    rangees: 4,
    agrandir: [[2, 0], [0, 1]], // +2 colonnes, puis +1 rangée, puis…
    max: [12, 7],
    case: 10,
    depart: ['Pistolet'],
    ouverture: 1.05,
    fermeture: 0.45,
    portee: 26, // px : on peut prendre un objet posé au sol à cette distance
    inclinaison: [0.07, 0.05], // rad : la mallette ouverte penche vers la souris (lacet, tangage)
    // Ouverte, elle « respire » : oscillations à peine visibles (rad) du lacet,
    // du tangage et du couvercle, périodes en s (différentes : jamais en phase)
    respiration: { lacet: 0.012, vue: 0.01, couvercle: 0.02, periodes: [6.1, 4.7, 3.9] },
    // La petite mallette du HUD (ligne CASE, sous LIFE) : elle balance comme
    // le dé prêt dans son coin (lacet autour de `lacet`, ± `balance`, et un
    // peu de tangage), sa barre montre les cases prises et libres
    hud: { lacet: 0.45, balance: 0.25, tangage: 0.12 },
    modeles: [
      { nom: 'Attaché-case', colonnes: 0, couleurs: { corps: '#36423d', clair: '#5a6b63', sombre: '#1f2724', metal: '#b9c6bf', metalSombre: '#6f7d76', mousse: '#121817', alveole: '#19211f', ligne: '#0b0f0e', occupe: '#1f2c28' } },
      { nom: 'Valise militaire', colonnes: 9, sangles: true, couleurs: { corps: '#4b5a2f', clair: '#6d7f45', sombre: '#2c351b', metal: '#c9c2a0', metalSombre: '#7b7559', mousse: '#15180f', alveole: '#1c2114', ligne: '#0b0d07', occupe: '#262e1a', sangle: '#5b3c26', sangleClair: '#7d5636' } },
      { nom: 'Malle blindée', colonnes: 11, coins: true, pochoir: true, couleurs: { corps: '#363d30', clair: '#4f5847', sombre: '#1d221a', metal: '#c3c8c6', metalSombre: '#757c7a', mousse: '#0f110e', alveole: '#161a14', ligne: '#080907', occupe: '#20261c', pochoir: '#8d9580' } }, // vert armée sombre, ferrures argent
    ],
  },
  // Objets de soin, rangés dans la mallette et utilisés depuis elle
  // Dessinés en 3D (modèles du pack « Retro PSX Horror Healing Items » :
  // scripts/extraire-soins-re.py, rendu/soins3d.js). Effets : `soin` (crans
  // de LIFE), `jauge` (part de la jauge du dé), `pvMax` (crans de LIFE max).
  // Herbes à la façon de Resident Evil : posées dans certaines salles
  // (`herbes`), on les combine dans la mallette en posant l'une sur l'autre
  // (`melanges` : [herbe, herbe, résultat], dans un sens ou dans l'autre).
  soins: {
    spray: { nom: 'Spray', texte: 'Soigne 1 cran de LIFE', soin: 1, place: [1, 2] },
    trousse: { nom: 'Trousse', texte: 'Soigne toute la LIFE', soin: 99, place: [2, 2] },
    // `vitesse` : la marche accélérée (`fois`) pendant `duree` s
    seringue: { nom: 'Seringue', texte: 'Soigne 1 cran · marche +35 % 15 s', soin: 1, vitesse: { fois: 1.35, duree: 15 }, place: [2, 1] },
    herbeVerte: { nom: 'Herbe verte', texte: 'Soigne 1 cran · se combine', soin: 1, place: [1, 2] },
    herbeRouge: { nom: 'Herbe rouge', texte: 'Seule, rien · a combiner', place: [1, 2] },
    herbeBleue: { nom: 'Herbe bleue', texte: 'Jauge du de +50 % · se combine', jauge: 0.5, place: [1, 2] },
    melangeVV: { nom: 'Melange vert', texte: 'Soigne 2 crans', soin: 2, place: [2, 2] },
    melangeVR: { nom: 'Melange vert rouge', texte: 'Soigne toute la LIFE', soin: 99, place: [2, 2] },
    melangeVB: { nom: 'Melange vert bleu', texte: 'Soigne 1 cran · jauge pleine', soin: 1, jauge: 1, place: [2, 2] },
    melangeBB: { nom: 'Melange bleu', texte: 'Jauge du de pleine', jauge: 1, place: [2, 2] },
    melangeRB: { nom: 'Melange rouge bleu', texte: '+1 cran de LIFE max', pvMax: 1, place: [2, 2] },
  },
  // Accessoires d'arme (à la Resident Evil) : dans la mallette, on pose
  // l'accessoire sur une arme pour l'y monter (un par `emplacement`) ; R sur
  // l'arme le retire. `dispersion` : facteur sur la dispersion de l'arme.
  // Les autres nombres sont aussi des facteurs sur la fiche de l'arme
  // (cadence, maintenu, recharge, chargeur, vitesseBalle, portee, degats,
  // secousse, recul) ; `pasSniper` : refusé sur les armes `sniper`.
  // `poids` : chance relative de le trouver dans un trésor.
  accessoires: {
    laser: { nom: 'Laser', texte: 'Tir bien plus precis', emplacement: 'dessous', dispersion: 0.4, place: [2, 1], poids: 3 },
    poignee: { nom: 'Poignee', texte: 'Moins de recul · plus precis', emplacement: 'dessous', dispersion: 0.7, secousse: 0.5, recul: 0.5, place: [1, 2], poids: 3 },
    silencieux: { nom: 'Silencieux', texte: 'Balles plus rapides · portee', emplacement: 'bouche', vitesseBalle: 1.45, portee: 1.2, place: [2, 1], poids: 3 },
    crosseLegere: { nom: 'Crosse legere', texte: 'Tir plus rapide', emplacement: 'crosse', cadence: 0.8, maintenu: 0.8, place: [2, 1], poids: 2 },
    crosseLourde: { nom: 'Crosse lourde', texte: 'Plus stable · plus precis', emplacement: 'crosse', dispersion: 0.6, secousse: 0.7, recul: 0.6, place: [2, 1], poids: 2 },
    chargeurRapide: { nom: 'Chargeur tactique', texte: 'Recharge plus rapide', emplacement: 'chargeur', recharge: 0.6, place: [1, 1], poids: 3 },
    grandChargeur: { nom: 'Grand chargeur', texte: 'Munitions +50 % · pas sur un sniper', emplacement: 'chargeur', chargeur: 1.5, pasSniper: true, place: [1, 2], poids: 2 },
    lunette: { nom: 'Lunette', texte: 'Degats +25 % · portee', emplacement: 'dessus', degats: 1.25, portee: 1.5, place: [2, 1], poids: 1.5 },
    holo: { nom: 'Viseur holo', texte: 'Plus precis · portee', emplacement: 'dessus', dispersion: 0.75, portee: 1.2, place: [1, 1], poids: 2 },
  },
  melanges: [
    ['herbeVerte', 'herbeVerte', 'melangeVV'],
    ['herbeVerte', 'herbeRouge', 'melangeVR'],
    ['herbeVerte', 'herbeBleue', 'melangeVB'],
    ['herbeBleue', 'herbeBleue', 'melangeBB'],
    ['herbeRouge', 'herbeBleue', 'melangeRB'],
  ],
  // Herbes en pot dans les salles de combat : `chance` qu'une salle en ait
  // une (posée près d'un mur), puis le tirage de sa couleur (poids)
  herbes: { chance: 0.35, poids: { herbeVerte: 6, herbeRouge: 2.5, herbeBleue: 2 } },
  // Décor « ville en ruine » (jeu/ruine.js, rendu/sol-ruine.js ; modèles
  // et textures du « PSX Post-Apocalypse Asset & Building Pack », convertis
  // par scripts/extraire-ruine.py) : asphalte et trottoirs, murs de briques,
  // obstacles qui arrêtent héros, ennemis et balles (des abris).
  // `part` : chance qu'une salle de l'étage soit en ruine ; `depart` : la
  // salle de départ de chaque étage aussi (pour l'essai). `milieu` :
  // obstacles au milieu de la salle pour 1000 cases de sol, `bords` : décor
  // contre le mur du haut ; `poidsMilieu` / `poidsBords` : lesquels.
  // `marge` : cases libres autour de chaque obstacle (on passe toujours).
  // Pas trop de fois la même chose : `parModele` obstacles d'un même modèle
  // au plus par salle (les petits collés : `parPetit`), à `ecart` cases au
  // moins l'un de l'autre.
  ruine: {
    part: 0, // (mis de côté le 2026-12-05 : on construit d'abord le système de salles ; 0.5 pour le rouvrir)
    depart: false,
    milieu: 7,
    bords: [3, 4],
    marge: 3,
    groupes: 0.35, // chance qu'un obstacle ait un ou deux petits objets collés (barils, pneus, caisses)
    parModele: 2,
    parPetit: 3,
    ecart: 10,
    poidsMilieu: { sacs: 4, barriere: 3, barricade: 2, pneus: 1.5, baril: 1.5, barils: 2, voiture: 1.5, voitureBrulee: 1.5, gravats: 1.5, sacsCoin: 2 },
    poidsBords: { benne: 3, distributeur: 2, generateur: 2, gravats: 1.5, arbre: 1, barils: 1.5, pneus: 1 },
    detritus: 0.015, // par case de sol : un papier, une canette…
  },
  // La tour de bureaux : chaque étage est un service, avec ses murs et son
  // sol (scripts/extraire-bureau3d.py). `etages` : les étages de ce service
  // (toutes leurs salles). Les cartons restent les seuls obstacles des combats.
  // Archives (sous-sol) : parpaings peints, dalles froides.
  archives: { etages: [] }, // (mis de côté le 2026-12-06 : on garde le pré ; [1] pour le rouvrir au 1er étage)
  // La salle de pause (la salle « repos », CONFIG.salles.repos : le fauteuil
  // et l'établi) : décor de la planque et meubles de bureau (modèles gratuits
  // de Sketchfab, pack bureau3d), posés par jeu/ruine.js (amenagerPause) :
  // [modèle, quarts de tour (2 : de dos), colonne, rangée (négatives : depuis
  // la droite, le bas), mur où il est collé]. Une place prise (porte, fauteuil,
  // établi) : le meuble n'est pas posé.
  sallePause: {
    actif: false, // (mis de côté le 2026-12-06 avec la tour : la salle de repos reste dans le pré ; true pour la rouvrir)
    pack: 'bureau3d',
    meubles: [
      ['distributeur', 0, 1, 0, 'haut'],
      ['distributeurRouge', 0, -2, 0, 'haut'],
      ['planteHaute', 0, 3, 0, 'haut'],
      ['planteHaute', 0, -4, 0, 'haut'],
      ['canape', 2, 2, -1, 'bas'],
      ['canape', 2, -3, -1, 'bas'],
      ['plante', 0, 0, -1, 'bas'],
      ['plante', 0, -1, -1, 'bas'],
      ['haie', 1, 0, 2],
      ['haie', 1, -1, 2],
    ],
  },

  // Ce qu'on trouve : dans chaque trésor, une arme (pas encore vue dans la
  // partie, de rang ≤ étage + 1) et un soin (`trousse` : chance que ce soit
  // une trousse, `seringue` : que ce soit une seringue, sinon un spray) ;
  // après un combat, `soinCombat` : chance qu'un spray tombe.
  // `accessoire` : chance qu'un trésor ait aussi un accessoire (un carton de
  // plus). 0 : la mécanique est mise de côté (on n'en trouve plus ; F2 ›
  // OBJETS › CARTON : UN ACCESSOIRE pour l'essayer). Remettre 0.5 pour la rouvrir.
  butin: { trousse: 0.3, seringue: 0.25, soinCombat: 0.12, accessoire: 0 },
  // L'argent (jeu/argent.js) : une cagnotte commune à l'équipe. Chaque
  // ennemi tué lâche `ennemis[sorte]` $ (× `elite` pour une élite, + `parEtage`
  // par étage ; la partie après la virgule devient 1 $ de plus au hasard :
  // 0.8 = 1 $ quatre fois sur cinq) en billets de `billet` $ qui sautent au sol ; après `delai` s,
  // un héros à moins de `aimant` px les attire. Salle vidée : ils viennent
  // tous seuls.
  argent: {
    // (~100 ennemis par étage : ~130 $ au 1er, de quoi une arme de rang 1-2 ou deux soins)
    ennemis: { jeton: 0.8, bouteille: 1, cracheur: 1.2, bondisseur: 1.5, fantome: 1.2, boss: 25, golem: 25, crapaud: 25, jackpot: 45 },
    elite: 3,
    parEtage: 0.2,
    billet: 5,
    delai: 0.45,
    aimant: 70,
  },
  // La boutique de la planque (jeu/planque.js, le comptoir) : à chaque
  // passage, `armes` armes (pas encore dans la mallette, de rang ≤ étage + 1)
  // et `soins` soins, plus une extension de mallette et un cœur max.
  // Prix en $ : `arme` par rang, `soin` par sorte.
  boutique: {
    armes: 2,
    soins: 2,
    prix: { arme: [40, 70, 110, 160, 220], soin: { spray: 20, seringue: 35, trousse: 55 }, extension: 120, coeurMax: 150, munitions: 30, munitionsDemi: 45 },
  },

  // Cartons (jeu/carton.js, rendu/carton.js ; modèles 3D de T4Kum) : dans les
  // salles au trésor et la salle dorée, chaque objet est dans un carton. On
  // le crève en tirant dessus (`pv` : dégâts qu'il encaisse) ou on l'ouvre
  // avec la touche d'action. `modeles` : numéros des modèles tirés au sort
  // selon l'objet (scripts/extraire-cartons.py : 0 plat, 1 cube, 2 long, 3
  // moyen, 4 colonne, 5 très plat, 6 grand cube, 7 large et plat).
  cartons: { pv: 14, modeles: { arme: [6, 3], soin: [1, 3], petit: [0, 5, 1] } },

  // La planque (jeu/planque.js, rendu/planque.js) : la salle où commence la
  // partie, hors de l'étage (le dé de destin garde son rôle : il fixe les
  // portes de la 1re salle de l'étage). On y essaie des armes sur le stand de
  // tir (un présentoir : les armes de rang ≤ étage + 1, qu'on fait défiler
  // avec les touches arme suivante / précédente ; l'arme essayée est rendue
  // en partant), puis on descend par la trappe. La même trappe s'ouvre dans
  // la salle du boss vaincu : on part quand on veut. `entreEtages` : elle
  // ramène à la planque (sinon droit à l'étage suivant). `ciel` : éclairage
  // d'intérieur [r, v, b, désaturation]. `chute` : hauteur (px) d'où le
  // héros tombe en arrivant.
  planque: {
    nom: 'PLANQUE',
    entreEtages: true,
    taille: [30, 20], // en tuiles : son plan (jeu/planque.js) est fait pour cette taille
    ciel: [0.74, 0.7, 0.8, 0.12],
    chute: 90,
    // Le bureau (rendu/bureau.js) : palette du pack (« palette » pastel ou
    // « palette-retro », plus désaturée), côté des dalles du sol (px)
    bureau: { palette: 'palette-retro', dalle: 64 },
    // La chambre de rêve (jeu/piece.js, rendu/piece.js) : la chambre 3D de
    // ~/ma-chambre-3d cuite en images (scripts/cuire-planque.mjs, rendu
    // brut, ×2,5) remplace le bureau. Le bureau bas et son ordinateur
    // servent à tout (boutique, atelier, machine, cartes : on passe de l'un à
    // l'autre avec la touche de recharge), la hi-fi est le jukebox, le rack
    // le vestiaire, on sort par la porte. `ciel` : son éclairage (la chambre
    // a déjà le sien) ; `bande` : hauteur (px) des tranches de la chambre qui
    // passent devant les personnages ; `poste` (depuis le milieu du bas du
    // bureau, px) : `place` [dx, dy, portée] où se tenir pour l'ordinateur
    // (le siège au sol bloque : on s'en sert à côté ou devant lui), `depot`
    // où tombent les achats et les gains, `cartes` où le croupier les pose ;
    // `lisiere` : le rebord crème du vide autour de la chambre (false : aucun).
    // `marque` : les meubles dont on se sert (porte, hi-fi, rack, bureau) sont
    // cernés (leur silhouette, masque-*.png) : à portée, d'un trait plein
    // `couleur` et d'un voile blanc qui bat (`voile` : alpha [min, max]) ; de
    // loin, d'un trait qui respire (`repos` : alpha [min, max], `periode` s) et
    // d'un reflet qui les balaie l'un après l'autre (`reflet` : toutes les
    // `toutes` s, en `duree` s, `force` alpha, `largeur` px).
    piece: {
      actif: true,
      ciel: [1, 1, 1, 0],
      bande: 2,
      lisiere: false,
      poste: { place: [0, 14, 34], depot: [22, 18], cartes: [0, 46] },
      marque: { couleur: '#3dff7f', voile: [0.06, 0.16], repos: [0.18, 0.45], periode: 2.4, reflet: { toutes: 5, duree: 0.7, force: 0.45, largeur: 7 } },
    },
  },

  // L'ordinateur du bureau bas de la planque (jeu/ordi.js, rendu/ordi.js) :
  // la chambre en 3D (rendu/ordi-scene.js : `champ` de la caméra en degrés,
  // `fond` derrière la chambre, `exposition` en plus de celle de la chambre,
  // `lueur` de l'écran sur le bureau (un spot : `angle` rad), `souris` : course de la MX Master sur
  // son tapis [x, z] en m) ; les poses de la caméra : `approche` (de trois
  // quarts au-dessus : `elevation` rad, `distance` m, `avance` m devant
  // l'écran, `hauteur` m du point visé), `moniteur` et `thinkpad` (face à
  // l'écran : part de la `hauteur` de la toile, au plus `largeur`) ; les
  // durées (s) : `entree` (on plonge vers le bureau), `sortie`, `glisse`
  // (d'un écran à l'autre), `fondu` (le jeu se fond dans la 3D). `chute` :
  // les commandes tombent du plafond quand on se lève, la 1re de [0] px, chaque
  // suivante de [1] px plus haut ; `teinte` : les images (articles, armes,
  // cartes, rouleaux) passent au vert du phosphore sur l'écran (rendu/ordi-os.js).
  ordi: {
    champ: 30,
    fond: '#07080e',
    exposition: 1,
    lueur: { couleur: '#3dff7f', portee: 1.6, force: 1.2, angle: 1.2 },
    souris: [0.07, 0.045],
    poses: {
      approche: { elevation: 0.84, distance: 1.9, avance: 0.3, hauteur: 0.5 },
      moniteur: { hauteur: 0.8, largeur: 0.82 },
      thinkpad: { hauteur: 0.72, largeur: 0.8 },
    },
    duree: { entree: 1.3, sortie: 0.9, glisse: 0.6, fondu: 0.45 },
    chute: [240, 220],
    teinte: true,
  },

  // Menu pause (rendu/pause.js), d'après « Simple Pause Menu for Gamemaker »
  // de jasontomlee (CC BY 4.0).
  // Interface « agent secret » : police par défaut de tous les textes
  // (rendu/texte.js : 'codec', 'hud', 'munitions' — polices MGS1 — ou
  // 'fibberish', l'ancienne) et le vert néon des mises en valeur.
  // `projection` : fond des panneaux (fiche de la mallette, arme en main),
  // façon écran projeté (rendu/projection.js) — opacité du fond, lignes de
  // balayage (opacité), bande claire qui descend (opacité, période en s).
  interface: {
    // Les panneaux de l'interface, inclinés vers le joueur comme sur la
    // visière d'un casque (rendu/dessin.js, « Panneaux inclinés » ; en 3D
    // par le navigateur) : `arme` en bas à droite, `bloc` en haut à gauche
    // (nom, LIFE, mallette, argent, atouts), en miroir, `de` en bas à gauche.
    // Chacun est un petit objet : une plaque (son cadre), `epaisseur` copies
    // sombres empilées derrière (sa tranche, `pas` px du jeu chacune), et,
    // décollé de `relief` px devant elle, ce qui est écrit dessus.
    // `focale` : la perspective (px du jeu). Par panneau : `angle` rad autour
    // de son bord d'écran, `pente` rad en arrière, `axe` px du jeu de son
    // bord (bas ou haut) à sa ligne fixe, `toile` sa place, `ombre` [dx, dy,
    // opacité] ; `cadre` (bloc) : une plaque derrière le texte.
    // `ressort` : les deux bougent ensemble, retenus par un ressort
    // (`raideur`, `amorti`) que poussent les pas du héros (à pleine vitesse :
    // `pas` rad, `decal` px de retard) et la visée (`visee` : rad/s par px
    // de souris), bornés à ± `max` rad ; `souffle` : un lent balancement en
    // plus ; `recul` : l'à-coup du panneau de l'arme à chaque tir (rad), qui
    // fait aussi hocher la visière (`hoche` rad/s).
    // `reflet` : un reflet passe sur les plaques toutes les `periode` s (et
    // en changeant d'arme, en finissant de recharger) : `largeur` px, `force`.
    // `compte` : le nombre de balles grossit de ce facteur à chaque tir ;
    // `tremble` : px du jeu dont le panneau de l'arme tremble quand il reste
    // peu de balles (le double à vide).
    // null : à plat, dans le jeu.
    // (calmé après essai : ça bougeait trop, et trop tourné vers le joueur,
    // certains angles se lisaient mal)
    incline: {
      focale: 420,
      epaisseur: 3,
      pas: 1,
      relief: 3,
      recul: 0.04,
      hoche: 0.2,
      souffle: 0.006,
      ressort: { raideur: 70, amorti: 12, pas: 0.025, decal: 1.5, visee: 0.01, max: 0.07 },
      reflet: { periode: 5.5, duree: 0.55, largeur: 12, force: 0.3 },
      compte: 0.35,
      tremble: 0.5,
      arme: { angle: 0.26, pente: 0.08, axe: 27, toile: [260, 110], ombre: [-3, 3, 0.55] },
      bloc: { angle: 0.18, pente: 0.06, axe: 20, toile: [300, 190], ombre: [3, 3, 0.55] },
      de: { angle: 0.18, pente: 0.08, axe: 22, toile: [200, 90], ombre: [3, 3, 0.55] },
    },
    police: 'codec',
    vert: '#3dff7f',
    vertSombre: '#0f4f2a',
    projection: { opacite: 0.58, couleur: '#3dff7f', lignes: 0.045, bande: 0.07, balayage: 4.5 },
  },

  pause: {
    fond: '#040406',
    voile: 0.95, // opacité du fond sur le jeu figé
    couleur: '#ffffff',
    ombre: '#000000',
    gris: [235, 96, 72, 52], // clarté de l'option choisie, puis à 1, 2 et 3 crans
    base: 2, // agrandissement du texte des options (police MGS1 : petite)
    grand: 1.5, // taille de l'option choisie (fois `base`)
    ecart: 5, // px entre deux options
    retrait: 6, // décalage à droite de l'option choisie
    gauche: 0.3, // position de la liste (part de la largeur)
    hauteur: 0.42, // hauteur où se tient l'option choisie (part de la hauteur)
    vitesse: 14, // glissement de la liste
    vitesseFondu: 16,
    ecran: 360, // hauteur du menu en pixels (sa taille ne suit pas le zoom du jeu)
    // Écran des touches (rendu/ecran-touches.js, touches « Simple Keys »)
    touches: { gauche: 0.14, colonnes: 0.63, ecartColonnes: 76, ecart: 4, hauteur: 0.16, grand: 1 }, // grand : la ligne choisie ne grossit pas (elle passe au vert)
  },

  // Fumées et poussière (planches « Smoke Effect 01 » et « Smoke N Dust 03 »,
  // copiées par scripts/extraire-murs-effets.py). Chaque planche : `case`,
  // `images`, `fps`, `ancre` (point posé au sol, dans la case) ; `gauche` : la
  // fumée part vers la gauche dans l'image (retournée selon le mouvement).
  // `poussiere` : quel effet à quel moment ; `pas` = secondes entre deux
  // bouffées en marchant (0 = aucune) ; `opacite` des petites bouffées de pas.
  effets: {
    pas: { image: '/sprites/effets/pas.png', case: [32, 16], images: 7, fps: 16, ancre: [16, 15] },
    elan: { image: '/sprites/effets/elan.png', case: [48, 32], images: 8, fps: 20, ancre: [30, 31], gauche: true },
    freinage: { image: '/sprites/effets/freinage.png', case: [64, 64], images: 7, fps: 15, ancre: [42, 47], gauche: true },
    bouffee: { image: '/sprites/effets/bouffee.png', case: [32, 32], images: 6, fps: 16, ancre: [18, 25], gauche: true },
    // Explosions (« explosion pack 1 », CC0 : scripts/extraire-explosions.py) ;
    // `sol` : px sous le point de l'explosion où se pose l'anneau (les balles
    // volent 8 px au-dessus du sol)
    explosion: { image: '/sprites/effets/explosion.png', case: [126, 124], images: 12, fps: 16, ancre: [63, 106], sol: 8 },
    petiteExplosion: { image: '/sprites/effets/petiteExplosion.png', case: [37, 40], images: 7, fps: 20, ancre: [18, 20] },
  },
  poussiere: { pas: 0.32, opacitePas: 0.75, depart: 'elan', departVertical: 'bouffee', atterrissage: 'freinage' },

  // Mannequin d'entraînement : cases de 80 × 48, IDLE (1), HIT (7 : la
  // première est la silhouette blanche du coup), BREAKING (9).
  // La cible d'entraînement : le zombie de « Moutons de poussière »
  // (ZombiePack_FREE, planches de 6 images de 64 × 64, tourné vers la gauche).
  // Il se tourne vers le héros, flashe en blanc quand il est touché, s'effondre
  // à 0 PV (mort.png) puis se relève (la même planche à l'envers).
  mannequin: {
    // Le mannequin de tir (public/sprites/mannequin) : chaque image de 80 × 48
    // (`source`) reçoit 2 px de marge (`case`), puis ses contours, du plus
    // proche au plus loin (`contour` : noir collé au sprite, blanc autour)
    nom: 'Mannequin',
    contour: ['#0a070d', '#ffffff'],
    source: [80, 48],
    case: [84, 52],
    pied: [40, 46], // sous les pieds, dans la case
    // Il se tourne vers le héros : largeur de l'image de face, de trois
    // quarts, puis presque de profil (selon l'angle du héros)
    tours: [1, 0.8, 0.62],
    // Ombre portée : sa silhouette couchée au sol, à l'opposé de la lampe de
    // la pièce (`longueur` : px d'ombre par px de hauteur), `force` : opacité
    ombrePortee: { longueur: 0.75, epaisseur: 0.28, force: 0.36 },
    pv: 100,
    reparation: 3, // secondes à terre avant de se relever
    corps: [-10, -38, 20, 38], // boîte touchée par les balles : x, y (depuis le pied), largeur, hauteur
    rayon: 7, // cercle de collision au sol (le joueur ne le traverse pas)
    hauteur: 40, // pour placer la barre de vie et les dégâts
    ombre: [26, 7], // tache sous le socle
    // `debut` : 1re image prise dans la planche (l'image 0 de HIT et
    // BREAKING est une silhouette blanche : le flash, le jeu fait le sien)
    planches: {
      repos: { image: '/sprites/mannequin/IDLE.png', images: 1, fps: 1 },
      touche: { image: '/sprites/mannequin/HIT.png', debut: 1, images: 6, fps: 24 }, // il vacille
      mort: { image: '/sprites/mannequin/BREAKING.png', debut: 1, images: 8, fps: 12 }, // il vole en morceaux
    },
    releve: 10, // images / s quand il se relève
    flash: 0.07, // s de flash blanc à chaque balle
    touche: 0.25, // s de vacillement après une balle
    eclats: ['#8a4b32', '#a8623f', '#5c2f22', '#e9e2d6'], // morceaux qui volent (bois, cible)
    mort: 'Casse !',
  },


  // Caméra : elle suit le joueur et glisse vers le viseur (part `visee` de
  // l'écart joueur → viseur), comme dans les twin-sticks. `lissage` : plus
  // c'est haut, plus elle colle.
  camera: { visee: 0.3, lissage: 9 },
  // Passage d'une salle à l'autre (porte, trappe, voyage) : `sortie` s pour
  // s'approcher du héros en fondant au noir (jusqu'à `zoom` ×), puis `entree`
  // s pour reculer en douceur dans la salle d'arrivée
  transition: { sortie: 0.28, entree: 0.5, zoom: 1.35 },
  // Le jukebox de la planque (src/musique.js) : les disques du dossier
  // musique/ ; `volume` (0 à 1), `fondu` : secondes pour s'effacer ou revenir
  // `melanger` : les disques dans le désordre (mélangés à chaque partie) ;
  // `partout` : la musique continue dans les étages (sinon : la planque seule)
  musique: { volume: 0.55, fondu: 1.2, melanger: true, partout: true },
  // L'entrée en jeu (jeu/intro.js) : la caméra serrée sur la porte du haut
  // de la planque, des bandes noires ; la porte s'ouvre, le héros sort de
  // l'ombre et fait quelques pas, la porte se referme derrière lui ; la
  // transmission (`briefing`), puis la caméra recule et l'interface revient.
  // Temps en secondes depuis le début ; Échap ou Entrée passent.
  intro: {
    actif: true,
    zoom: 2.2,
    noir: 0.7, // le noir du début se lève
    ouvre: [0.75, 0.5], // [début, durée] : la porte s'ouvre
    angle: 1.85, // (rad) jusqu'où le battant pivote, vers la pièce
    paraitre: 0.95, // le héros paraît dans l'embrasure
    marche: [1.3, 0.95, 46], // [début, durée, px] : il avance
    ferme: [2.3, 0.32], // la porte claque derrière lui
    attente: 0.35, // avant la transmission
    dezoom: 1.2, // la caméra recule, l'interface revient
    bandes: 0.11, // hauteur des bandes noires (part de l'écran)
  },
  // La transmission du début (rendu/briefing.js) : la Dame de Pique briefe
  // l'agent. Une fois par session (pas en recommençant). `lettres` par
  // seconde ; chaque réplique : `qui` (dame, agent) et son texte, mis en
  // capitales sans accents par la police codec.
  briefing: {
    actif: true,
    lettres: 42,
    canal: '777',
    noms: { dame: 'DAME DE PIQUE', agent: 'DICEHEAD' },
    repliques: [
      { qui: 'dame', texte: "Ici la Dame de Pique. Vous m'entendez, agent ?" },
      { qui: 'agent', texte: '...' },
      { qui: 'dame', texte: "Je prends ça pour un oui. Écoutez bien : sous la planque, le casino est tombé. Des choses sont sorties du vide et ont pris les salles." },
      { qui: 'dame', texte: 'Votre mission : descendre par la trappe, nettoyer chaque étage, et me ramener la mise.' },
      { qui: 'agent', texte: 'Et si je perds ?' },
      { qui: 'dame', texte: "On ne perd pas, agent. On relance le dé. Armez-vous à la boutique, l'établi est à gauche si votre couteau fatigue." },
      { qui: 'dame', texte: 'La maison gagne toujours... Sauf ce soir. Terminé.' },
    ],
  },
  // Hitstop : le monde se fige un instant (s) sur un coup reçu, un ennemi
  // tué, un boss tué. Coupé (affreux en duo, à retravailler) : actif: true
  // pour le remettre.
  gel: { actif: false, blessure: 0.09, ennemi: 0.055, boss: 0.2 },

  // Vie du héros (en cœurs) : invincible un moment après un coup, repoussé.
  vie: { pv: 3, invincible: 1.0, recul: 160 },
  // Coop en ligne (jeu/joueurs.js, reseau/) : jusqu'à `max` joueurs, chacun
  // sa couleur (liseré, nom). Un joueur à terre est relevé par un coéquipier
  // debout qui reste à moins de `distance` px de lui pendant `duree` s ; il
  // repart avec `pv` crans de LIFE.
  coop: {
    max: 4,
    couleurs: ['#3dff7f', '#ffb347', '#6ec8ff', '#ff7aa2'],
    releve: { distance: 24, duree: 2.5, pv: 2 },
  },

  // Ennemis du pack Dicehead (HungryGator). `corps` : boîte touchée par les
  // balles [x, y, l, h] depuis les pieds ; `rayon` : cercle au sol (contact
  // et écartement) ; `contact` : dégâts quand il touche le héros.
  ennemis: {
    // Élites : un ennemi ordinaire sur ~12 à l’étage 1 (+4 points par étage,
    // 35 % au plus), liseré rouge, plus solide et plus vif ; la bouteille
    // élite lance toujours un éventail (de 5 bulles dès l'étage 2).
    elite: {
      chance: 0.08, parEtage: 0.04, max: 0.35, pv: 2.5, vitesse: 1.3, tir: 0.75, couleur: '#ff2e4c',
      // Affixes (jeu/ennemis.js) : à partir de l'étage `etage`, une élite en
      // porte un au hasard : son liseré prend alors la `couleur` de l'affixe.
      // - bouclier : une bulle qui encaisse `part` de ses PV avant elle ;
      // - scission : morte, elle se coupe en `nombre` petites copies (`pv` ×, `taille` ×) ;
      // - toxique : elle laisse des flaques (`cadence` s, `rayon` px, `duree` s) qui blessent ;
      // - rage : sous `seuil` de ses PV, plus vive (`vitesse` ×) et tire plus (`tir` ×) ;
      // - martyre : morte, elle lâche un anneau de `bulles` bulles.
      affixes: {
        etage: 2,
        bouclier: { nom: 'BOUCLIER', part: 0.6, couleur: '#6fd3ff' },
        scission: { nom: 'SCISSION', couleur: '#c98bff', nombre: 2, pv: 0.35, taille: 0.75 },
        toxique: { nom: 'TOXIQUE', cadence: 0.45, rayon: 13, duree: 3.2, couleur: '#9be35a' },
        rage: { nom: 'RAGE', couleur: '#ff9a3c', seuil: 0.5, vitesse: 1.45, tir: 0.55 },
        martyre: { nom: 'MARTYRE', couleur: '#ffe066', bulles: 10, vitesse: 80 },
      },
    },
    jeton: {
      nom: 'Jeton', pv: 18, vitesse: 74, contact: 1, rayon: 7, corps: [-11, -28, 22, 28], case: 32, pied: [16, 31],
      planches: { marche: { image: '/sprites/casino/Enemies/Poker_Chip/Poker_Chip_Chase.png', images: 8, fps: 12 }, mort: { image: '/sprites/casino/Enemies/Poker_Chip/Poker_Chip_Death.png', images: 5, fps: 12 } },
      eclats: ['#ffffff', '#4aa3df', '#c9e6f5'],
    },
    // La bouteille garde ses distances et lance des bulles (elle clignote juste avant)
    bouteille: {
      nom: 'Bouteille', pv: 26, vitesse: 46, contact: 1, rayon: 6, corps: [-7, -30, 14, 30], case: 32, pied: [16, 31], distance: 95,
      tir: { cadence: 1.9, vitesse: 108, rayon: 5, preavis: 0.4, eventail: 0.28 }, // à partir de l'étage 2 : trois bulles en éventail
      planches: { repos: { image: '/sprites/casino/Enemies/Bottle/Bottle_Idle.png', images: 4, fps: 6 }, marche: { image: '/sprites/casino/Enemies/Bottle/Bottle_Chase.png', images: 6, fps: 10 }, mort: { image: '/sprites/casino/Enemies/Bottle/Bottle_Death.png', images: 3, fps: 10 } },
      eclats: ['#7dd35a', '#3f8f3a', '#ffffff', '#b5562c'],
    },
    // Ennemis repris de « Moutons de poussière » (même comportement, adapté
    // aux salles), à partir de l'étage 2 (`etage.bestiaire`). `regard` : sens
    // où regarde le sprite (1 : droite, −1 : gauche), retourné selon sa marche ;
    // `contour` : liseré d'un pixel ajouté au chargement (celui du jeu).
    // Le zombie cracheur garde ses distances, tourne autour du héros et crache.
    cracheur: {
      contour: '#ffffff', nom: 'Zombie', pv: 24, vitesse: 44, contact: 1, rayon: 7, corps: [-9, -36, 18, 36], case: 64, pied: [31, 48], distance: 110, regard: -1,
      tir: { cadence: 2.4, vitesse: 100, rayon: 5, preavis: 0.5, eventail: 0.25 },
      planches: { marche: { image: '/sprites/zombie/marche.png', images: 6, fps: 7 }, tir: { image: '/sprites/zombie/attaque.png', images: 6, suite: [0, 1, 3, 4, 5] }, mort: { image: '/sprites/zombie/mort.png', images: 6, fps: 12 } },
      eclats: ['#45b08c', '#2a6f57', '#c9e6d5'],
    },
    // Le squelette s'arrête, lève son épée pour viser (ligne rouge au sol),
    // puis fonce. `charge` : recharge (s), preparation (visée, s), duree et
    // vitesse de la ruée.
    bondisseur: {
      contour: '#ffffff', nom: 'Squelette', pv: 34, vitesse: 60, contact: 1, rayon: 7, corps: [-9, -36, 18, 36], case: 64, pied: [33, 48], regard: -1,
      charge: { recharge: 2.6, preparation: 0.55, duree: 0.4, vitesse: 330, portee: 190 },
      planches: { marche: { image: '/sprites/squelette/marche.png', images: 6, fps: 8 }, prepare: { image: '/sprites/squelette/attaque.png', images: 2 }, charge: { image: '/sprites/squelette/course.png', images: 6, fps: 16 } },
      eclats: ['#e6dfcf', '#a89f8c', '#ffffff'],
    },
    // Le fantôme flotte à travers les murs en ondulant ; par moments il
    // s'efface (`cache` s toutes les `visible` + `cache` s) : intouchable,
    // inoffensif, et il file (`elan` ×).
    fantome: {
      contour: '#ffffff', nom: 'Fantome', pv: 16, vitesse: 52, contact: 1, rayon: 6, corps: [-8, -24, 16, 24], case: 32, pied: [16, 30], regard: -1,
      spectre: { visible: 3, cache: 1.4, elan: 1.5, ondule: 0.45, frequence: 2.2, min: 0.28 },
      planches: { marche: { image: '/sprites/fantome/marche.png', images: 6, fps: 12.5 } },
      eclats: ['#cbdbfc', '#8f9fd8', '#ffffff'],
    },
    // Nouveaux venus de décembre 2026. Garde et rat : packs de Phewcumber
    // (scripts/extraire-garde-rat.py) ; les autres planches sont des placeholders
    // dessinés par scripts/placeholders-ennemis.py, en attendant de vrais sprites.
    // Rat (essaim) : il arrive en bande de `bande` (+1 tous les 2 étages),
    // fonce en zigzag ; fragile mais nombreux.
    rat: {
      contour: '#ffffff', nom: 'Rat', pv: 7, vitesse: 96, contact: 1, rayon: 6, corps: [-14, -15, 28, 15], case: 64, pied: [31, 47], regard: -1,
      bande: 4, zigzag: 0.55,
      planches: { marche: { image: '/sprites/rat/marche.png', images: 6, fps: 16 }, mort: { image: '/sprites/rat/mort.png', images: 6, fps: 12 } },
      eclats: ['#8b8f99', '#c7c9cf', '#ffffff'],
    },
    // Garde (squelette au bouclier) : son bouclier arrête les balles qui
    // arrivent de face (dans `arc` rad de part et d'autre) ; il se tourne
    // vers le héros à `tourne` rad/s seulement : on le contourne (roulade).
    // Le bouclier (`image`, à part du squelette) est tenu du côté où il pare,
    // à `ecart` [x, y] px du milieu du corps ; il flashe quand il pare.
    garde: {
      contour: '#ffffff', nom: 'Garde', pv: 30, vitesse: 42, contact: 1, rayon: 7, corps: [-9, -36, 18, 36], case: 64, pied: [33, 48], regard: -1,
      bouclier: { arc: 0.95, tourne: 1.05, image: '/sprites/garde/bouclier.png', ecart: [9, 5] }, // (arc : demi-angle couvert ; tourne : rad/s, assez lent pour le contourner)
      planches: { marche: { image: '/sprites/garde/marche.png', images: 6, fps: 8 }, repos: { image: '/sprites/garde/repos.png', images: 6, fps: 6 } },
      eclats: ['#e6dfcf', '#a89f8c', '#ffffff'],
    },
    // (le golem est un boss : plus bas, après le Jeton géant)
    // Tireur d'élite (soldat) : il garde ses distances, s'arrête, vise (un
    // laser rouge suit le héros pendant `vise` s, puis se fige `fige` s), et
    // tire une seule balle très rapide. Trois soldats (`variantes`, tiré au
    // hasard) : le suffixe de leurs planches et leur arme, tenue à `prise`
    // [x, y] de son image et tournée vers la cible ; le laser et la balle
    // partent de `bouche` [x, y] (le bout du canon). Planches :
    // scripts/extraire-soldats.py ; armes : public/sprites/armes/.
    tireur: {
      contour: '#ffffff', nom: 'Soldat', pv: 24, vitesse: 50, contact: 1, rayon: 7, corps: [-10, -28, 20, 28], case: 36, pied: [18, 34], regard: 0, distance: 165,
      laser: { recharge: 2.6, vise: 0.85, fige: 0.3, vitesse: 270, rayon: 4 },
      planches: {
        repos: { image: '/sprites/tireur/repos1.png', images: 4, fps: 6 }, marche: { image: '/sprites/tireur/marche1.png', images: 4, fps: 8 }, mort: { image: '/sprites/tireur/mort1.png', images: 2, fps: 4 },
        repos2: { image: '/sprites/tireur/repos2.png', images: 4, fps: 6 }, marche2: { image: '/sprites/tireur/marche2.png', images: 4, fps: 8 }, mort2: { image: '/sprites/tireur/mort2.png', images: 2, fps: 4 },
        repos3: { image: '/sprites/tireur/repos3.png', images: 4, fps: 6 }, marche3: { image: '/sprites/tireur/marche3.png', images: 4, fps: 8 }, mort3: { image: '/sprites/tireur/mort3.png', images: 2, fps: 4 },
      },
      variantes: [
        { suffixe: '', arme: '/sprites/armes/m16.png', prise: [20, 8], bouche: [47, 6] },
        { suffixe: '2', arme: '/sprites/armes/fusil.png', prise: [14, 8], bouche: [39, 2] },
        { suffixe: '3', arme: '/sprites/armes/ak47.png', prise: [21, 9], bouche: [41, 2] },
      ],
      // Le sergent (mini-boss) tient une arme du héros (CONFIG.armes, son
      // icône sans les mains, à la taille du héros) ; prise et bouche en
      // pixels de l'icône
      armeChef: { nom: 'AR', prise: [22, 11], bouche: [45, 6] },
      eclats: ['#5f7a3a', '#e8b58a', '#ffffff'],
    },
    // Soigneur (soutien) : il n'attaque pas, il reste derrière les autres et, toutes
    // les `cadence` s, soigne celui qui en a le plus besoin (`soin` de ses PV
    // max, à `portee` px) : un trait vert les relie. À abattre en premier.
    soigneur: {
      contour: '#ffffff', nom: 'Soigneur', pv: 22, vitesse: 58, contact: 1, rayon: 6, corps: [-7, -22, 14, 15], case: 28, pied: [14, 27], distance: 130,
      soutien: { cadence: 2.6, soin: 0.35, portee: 150 },
      planches: { marche: { image: '/sprites/soigneur/marche.png', images: 4, fps: 6 } },
      eclats: ['#e8f4ff', '#9fd0ff', '#ffffff'],
    },
    // Bombe (kamikaze) : elle fonce ; près d'un héros elle s'arrête, sa mèche
    // brûle `meche` s (elle clignote et gonfle), puis elle explose : héros et
    // ennemis dans `rayon` px sont touchés (`degats` aux ennemis). Abattue,
    // elle explose aussitôt (ça peut servir).
    bombe: {
      contour: '#ffffff', nom: 'Bombe', pv: 9, vitesse: 88, contact: 0, rayon: 7, corps: [-8, -20, 16, 20], case: 24, pied: [12, 23],
      explosion: { portee: 30, meche: 0.75, rayon: 46, degats: 30 },
      planches: { marche: { image: '/sprites/bombe/marche.png', images: 4, fps: 10 } },
      eclats: ['#ff4d5e', '#ffb347', '#fff3b0'],
    },
    // Bandit manchot (tourelle) : une machine à sous (le modèle 3D de la
    // planque) qui ne bouge pas. Toutes les `cadence` s, ses rouleaux tournent
    // (`preavis` s, elle clignote), puis elle tire l'un de ses motifs :
    // anneau, spirale ou éventail visé.
    bandit: {
      nom: 'Bandit manchot', pv: 75, vitesse: 0, contact: 1, rayon: 10, corps: [-11, -30, 22, 30], modele: 'machineASous', fixe: true,
      salves: { cadence: 3.2, preavis: 0.6, anneau: 12, spirale: { duree: 1.3, cadence: 0.09, bras: 3, pas: 0.32 }, eventail: { bulles: 5, angle: 0.8, fois: 3, ecart: 0.28 }, vitesse: 92, rayon: 5 },
      eclats: ['#ff4d5e', '#f4d58d', '#ffffff', '#3dff7f'],
    },
    // Les boss (`boss: true` ; CONFIG.zones dit lesquels à chaque étage) :
    // jeu/ennemis.js majBoss. Chacun tire ses attaques dans `attaques`
    // (pas deux fois la même de suite), après un préavis (il clignote),
    // marche un peu entre deux (`marche` s, par phase), et change de phase
    // à chaque seuil de `phases` (part de ses PV) : il rugit (invulnérable,
    // bulles effacées, héros repoussé), puis attaque plus vite et plus fort.
    // Les nombres par phase sont des listes [phase 1, 2, 3]. `taille` : il
    // est dessiné (et touché) d'autant plus grand. Attaques :
    // - spirale, eventail, anneaux (un trou pour se glisser), ruee (il vise,
    //   une ligne au sol, puis fonce ; contre un mur : des éclats) ;
    // - invocation : `n` ennemis de la sorte `sorte` (s'il en reste moins de `max`) ;
    // - frappe : un cercle grandit au sol, il frappe (blesse dans `rayon`,
    //   un anneau de bulles) ; `approche` : s il marche d'abord vers le héros ;
    // - eboulement / pluie : des cercles au sol (sous les héros et au
    //   hasard), puis tombe un rocher / une pièce : blesse dans `rayon`,
    //   `eclats` bulles en étoile ;
    // - bond : il saute sur le héros (intouchable en l'air), l'ombre au sol,
    //   un anneau de bulles en retombant ;
    // - langue : une ligne pointillée, puis sa langue claque jusqu'à `portee` ;
    // - crachat : de grosses bulles lentes qui éclatent en `eclate.n` bulles ;
    // - mur : un mur de bulles part d'un bord de la salle, un trou de `trou` px ;
    // - rouleaux (le Jackpot) : ses rouleaux tournent, s'arrêtent sur trois
    //   symboles ; chaque symbole lance son attaque (`symboles`), trois
    //   pareils (chance `triple`, par phase) : JACKPOT, l'attaque deux fois.
    // `vitesse` des bulles : px/s. Le Jeton géant : spirale, éventails,
    // ruées, anneaux ; il appelle des jetons dès la phase 2.
    boss: {
      nom: 'JETON GÉANT', boss: true, pv: 1000, vitesse: 40, contact: 1, rayon: 17, corps: [-26, -58, 52, 58], case: 64, pied: [32, 63],
      phases: [0.66, 0.33],
      marche: [1.1, 0.8, 0.5], // pause entre deux attaques, par phase
      attaques: {
        spirale: { duree: 3, cadence: [0.09, 0.07, 0.055], pas: 0.37, vitesse: 85, bras: [1, 2, 2] },
        eventail: { salves: [3, 4, 5], ecart: 0.45, bulles: [5, 7, 7], angle: 0.95, vitesse: 120 },
        ruee: { fois: [2, 3, 4], preavis: 0.55, duree: 0.5, vitesse: 270, eclats: [0, 8, 12] },
        anneaux: { fois: [2, 3, 4], ecart: 0.65, bulles: 26, trou: 4, vitesse: 78 },
        invocation: { sorte: 'jeton', n: [0, 2, 3], max: 4 },
      },
      preavis: 0.55,
      rayonBulle: 6,
      planches: { marche: { image: '/sprites/casino/Enemies/Poker_Chip_Boss/Boss_Chase.png', images: 8, fps: 8 } },
      eclats: ['#ffffff', '#8b5fbf', '#d9c8ef'],
    },
    // Le Videur : le golem (gollux de Moutons de poussière), lent et
    // massif. Il frappe le sol, fait tomber des rochers du plafond, charge,
    // et appelle des rats. `frappe` : le cercle et l'animation (images 0 à
    // `leve` - 1 : il lève les bras ; le reste en `apres` s, une fois le sol
    // frappé).
    golem: {
      contour: '#ffffff', nom: 'LE VIDEUR', boss: true, pv: 1250, vitesse: 34, contact: 1, rayon: 14, corps: [-24, -56, 60, 56], case: 128, pied: [52, 127], regard: 1, lourd: true, taille: 1.3,
      frappe: { preavis: 0.85, rayon: 44 },
      phases: [0.66, 0.33],
      marche: [1.3, 1, 0.7],
      preavis: 0.6,
      rayonBulle: 6,
      attaques: {
        frappe: { fois: [1, 2, 3], preavis: [0.9, 0.75, 0.6], rayon: 46, bulles: [14, 18, 22], vitesse: 88, approche: 1.4 },
        eboulement: { n: [6, 9, 12], duree: 1.1, ecart: 0.1, rayon: 18, eclats: [0, 4, 6], vitesse: 80 },
        ruee: { fois: [1, 2, 3], preavis: 0.75, duree: 0.6, vitesse: 220, eclats: [6, 10, 14] },
        invocation: { sorte: 'rat', n: [0, 3, 4], max: 6 },
      },
      planches: { marche: { image: '/sprites/golem/marche.png', images: 8, fps: 9 }, repos: { image: '/sprites/golem/repos.png', images: 5, fps: 6 }, frappe: { image: '/sprites/golem/frappe.png', images: 19, leve: 5, apres: 0.9 } },
      eclats: ['#6b3a2e', '#a0583f', '#d9b8a0'],
    },
    // Le Crapaud doré : le crapaud porte-bonheur des tripots (Frogger de
    // Moutons de poussière, passé à l'or par scripts/extraire-golem-crapaud.py ;
    // `dore` : un éclat le balaie et des étincelles s'y allument, rendu/dessin.js). Il bondit sur le héros, claque sa langue, crache
    // de grosses pièces qui éclatent, et appelle des jetons.
    crapaud: {
      contour: '#ffffff', nom: 'CRAPAUD DORÉ', dore: true, boss: true, pv: 1100, vitesse: 46, contact: 1, rayon: 16, corps: [-34, -56, 68, 56], case: 128, pied: [62, 127], regard: 1, taille: 1.15,
      phases: [0.66, 0.33],
      marche: [1.0, 0.8, 0.55],
      preavis: 0.5,
      rayonBulle: 6,
      attaques: {
        bond: { fois: [1, 2, 3], duree: 0.75, hauteur: 70, portee: 230, rayon: 36, bulles: [10, 14, 18], vitesse: 85 },
        langue: { fois: [1, 2, 3], preavis: [0.75, 0.6, 0.5], portee: 190, duree: 0.4, largeur: 7 },
        crachat: { fois: [2, 3, 4], ecart: 0.55, rayon: 11, vitesse: 70, eclate: { t: 0.95, n: [6, 8, 10], vitesse: 85 } },
        eventail: { salves: [2, 3, 3], ecart: 0.5, bulles: [5, 6, 7], angle: 0.9, vitesse: 110 },
        invocation: { sorte: 'jeton', n: [0, 2, 3], max: 4 },
      },
      planches: { marche: { image: '/sprites/crapaud/marche.png', images: 8, fps: 10 }, repos: { image: '/sprites/crapaud/repos.png', images: 5, fps: 6 }, crachat: { image: '/sprites/crapaud/crachat.png', images: 7 } },
      eclats: ['#9be35a', '#f4d58d', '#ffffff'],
    },
    // Le Jackpot : le boss du dernier étage, une machine à sous géante (le
    // modèle 3D du bandit manchot, `taille` fois plus grand) qui ne bouge
    // pas. Ses rouleaux décident de ses attaques.
    jackpot: {
      nom: 'LE JACKPOT', boss: true, pv: 1500, vitesse: 0, contact: 1, rayon: 10, corps: [-11, -30, 22, 30], modele: 'machineASous', fixe: true, taille: 2.6,
      phases: [0.66, 0.33],
      marche: [1.0, 0.8, 0.6],
      preavis: 0.45,
      rayonBulle: 6,
      tirage: ['rouleaux'], // (les attaques qu'il tire lui-même ; les autres : ses rouleaux)
      attaques: {
        rouleaux: { tourne: 1.1, arret: 0.25, triple: [0.08, 0.15, 0.25], symboles: { sept: 'anneaux', cerise: 'eventail', cloche: 'spirale', bar: 'mur', diamant: 'pluie', jeton: 'invocation' } },
        spirale: { duree: 2.4, cadence: [0.09, 0.07, 0.055], pas: 0.33, vitesse: 85, bras: [2, 3, 3] },
        eventail: { salves: [3, 4, 5], ecart: 0.4, bulles: [6, 7, 9], angle: 1.0, vitesse: 120 },
        anneaux: { fois: [2, 3, 4], ecart: 0.6, bulles: 28, trou: 4, vitesse: 80 },
        mur: { fois: [1, 2, 3], ecart: 1.3, pas: 15, trou: 54, vitesse: 68 },
        pluie: { n: [7, 10, 14], duree: 1.0, ecart: 0.07, rayon: 15, eclats: [4, 6, 6], vitesse: 75 },
        invocation: { sorte: 'jeton', n: [2, 3, 3], max: 5 },
      },
      eclats: ['#ff4d5e', '#f4d58d', '#ffffff', '#3dff7f'],
    },
  },
  apparition: 0.8, // un ennemi met ce temps à apparaître (inoffensif)
  bulles: { couleur: '#ff6b8a', coeur: '#ffd1dc' }, // tirs ennemis

  // Tirs (rendu/tirs.js) : durée de l'éclair de bouche (4 images) et des
  // impacts, en secondes ; mur : étoile puis poussière ; chair : étincelle sur
  // un ennemi ; fin : bouffée en bout de portée ; fumee : à la bouche (pompe,
  // lourd, silencieux) ; souffle : anneau des armes lourdes ; plasma : anneau
  // cyan ; bulle : une bulle ennemie qui éclate ; rayon : le tracé du
  // Lance-rayon s'efface
  tirs: { eclair: 0.1, rayon: 0.3, impacts: { mur: 0.24, chair: 0.14, fin: 0.3, fumee: 0.55, souffle: 0.16, plasma: 0.26, bulle: 0.22, lame: 0.26, parade: 0.3 } },

  // Couteau (jeu/couteau.js, touche V) : toujours sur soi, à part de la
  // mallette. Un coup en arc devant le viseur (portee : px depuis le héros,
  // arc : demi-angle), qui frappe entre les instants `frappe` ; pendant
  // `parade` s après l'appui, il renvoie les bulles ennemies qui arrivent
  // dans l'arc (elles deviennent des balles du héros : renvoi) et pare les
  // coups au contact (l'ennemi est sonné `sonne` s). Usure : `max` points ;
  // un ennemi touché en coûte `coup`, une parade `parade` ; à 0 il casse. À
  // l'établi, la touche du couteau le répare : `prix` $ par point d'usure.
  couteau: { degats: 10, portee: 30, arc: 1.15, duree: 0.26, frappe: [0.03, 0.13], recharge: 0.34, parade: 0.16, recul: 260, sonne: 1.1, renvoi: { vitesse: 300, degats: 14, portee: 420 }, usure: { max: 40, coup: 1, parade: 3 }, prix: 1 },

  // Étages : un plan de salles en grille, qu'on peut parcourir dans tous les
  // sens (les salles vidées le restent). La 1re salle est un combat ; quand
  // elle est vidée, le dé de destin fixe ses portes et le reste de l'étage
  // est tiré au sort à partir d'elles. Le boss est dans la salle la plus
  // éloignée ; le vaincre mène à l'étage suivant.
  etage: {
    // Le décor de tous les étages (CONFIG[decor] : 'casino', 'backrooms'… ;
    // null : la tour de bureaux et la ruine d'avant)
    decor: 'casino',
    salles: 8, // salles de l'étage 1 (départ et boss compris) ; +1 par étage
    sallesMax: 12,
    ennemis: 3, // ennemis d'un combat à 1 salle du départ ; +1 par salle d'écart, +2 par étage
    // … pour une salle de `surface` cases de sol (l'ancienne 30 × 20) : ce
    // nombre suit le sol de la salle (× (sol / surface) ^ `densite` ; 1 :
    // autant d'ennemis par case, 0 : la taille ne compte pas). Une grande
    // salle carrée (40 × 26) en a ~1,6 fois plus, une croix à peu près autant.
    surface: 600,
    densite: 0.85,
    // Renforts : une troupe d'au moins `des` ennemis arrive en deux fois ;
    // `part` d'entre eux attendent, et entrent quand il ne reste que `seuil`
    // (une part) de la première vague. `renforts: null` : tous d'un coup.
    renforts: { des: 5, part: 0.4, seuil: 0.5 },
    // Bestiaire : chaque sorte d'ennemi ordinaire, l'étage où elle apparaît
    // et son poids au tirage (jeu/etage.js, sorteAuHasard). Un rat compte
    // pour une bande entière.
    bestiaire: {
      jeton: { etage: 1, poids: 3 },
      bouteille: { etage: 1, poids: 2 },
      rat: { etage: 1, poids: 0.8 },
      bombe: { etage: 2, poids: 0.8 },
      cracheur: { etage: 2, poids: 1 },
      bondisseur: { etage: 2, poids: 1 },
      fantome: { etage: 2, poids: 0.8 },
      garde: { etage: 3, poids: 1 },
      tireur: { etage: 3, poids: 0.8 },
      soigneur: { etage: 3, poids: 0.5 },
      bandit: { etage: 4, poids: 0.5 },
      // (pas le golem : lui, comme le crapaud, est réservé aux boss)
    },
    pvParEtage: 0.3, // les ennemis ont +30 % de PV à chaque étage
    // … et +`pvParAtout` (part) pour chaque niveau d'atout de l'équipe : on
    // ne rend jamais les héros moins forts, la maison suit leur main
    pvParAtout: 0.04,
    tresors: 1, // salles au trésor par étage (une arme et un soin, cf. butin)
    // Formes des salles (jeu/forme.js) et leurs chances relatives. Le départ
    // et le boss sont toujours carrés ; les trésors n'ont pas de couloir ni
    // d'anneau (leurs objets sont au milieu). Une salle d'un seul module de
    // large ou de haut, ou en L, reste « carrée » (sans blocs) ; une forme
    // qui boucherait l'une de ses portes est retirée.
    formes: { carre: 4, L: 2, couloir: 1.5, croix: 1.5, anneau: 1, piliers: 1.5, blocs: 1.3, mur: 1 },
    // Couvertures (jeu/couverture.js) : des piles de cartons dans les salles
    // de combat (défi, mini-boss aussi), selon un motif tiré au sort
    // (`motifs` : poids). `modeles` : cartons de jeu/carton.js ; `pv` ; `bulle` :
    // dégâts d'une bulle ennemie ; `billets` : chance d'en contenir
    // (`argent` $).
    couverture: { motifs: { aucun: 1.2, quatre: 1, rangees: 1, murets: 0.8, centre: 1, eparpilles: 1.2 }, modeles: [6, 1, 3, 2], pv: 20, bulle: 4, billets: 0.25, argent: 4 },
  },

  // La partie (bloc 2, 07/12) : `etages` étages, puis la victoire (le boss
  // du dernier vaincu, pas de trappe : l'écran de fin et ses chiffres).
  // `vitesseBulles` : les bulles des boss vont plus vite de cette part à
  // chaque étage ; `pvBoss` : leurs PV, + cette part à chaque étage.
  partie: { etages: 5, vitesseBulles: 0.06, pvBoss: 0.35 },

  // Le bilan de fin de partie (jeu/bilan.js), sur le Macintosh Plus de l'écran de
  // fin (rendu/bilan.js, rendu/bilan-scene.js, rendu/macplus.js).
  // `note` : la note sur 100 — `progression` × la part des boss de la
  // partie vaincus, + `victoire` ; `precision` (de `precisionMin` à
  // `precisionMax` de balles qui touchent), `coups` (0 coup : tout ;
  // `coupsParEtage` coups reçus par étage : rien), `main` (la meilleure main
  // de poker, de la paire à la quinte flush), `mises` (la part de gagnées),
  // `temps` (victoire en `tempsMin` min : tout ; `tempsMax` : rien).
  // `rangs` : la lettre selon la note. `noms` : le nom de code — le premier
  // `styles` dont la condition tient (`seuils` : intouchable, victoire avec
  // tant de coups au plus ; tireur, précision ; baleine, $ ramassés ;
  // tricheur, mises gagnées sans en perdre ; nettoyeur, ennemis par étage ;
  // touriste, perdu au 1er étage en moins de tant de s), sinon celui du rang.
  // `ecran` : l'animation (s) et la mise en page (rendu/bilan.js).
  bilan: {
    cle: 'roguelike-salles:records',
    note: { progression: 45, victoire: 10, precision: 15, precisionMin: 0.25, precisionMax: 0.7, coups: 15, coupsParEtage: 8, main: 8, mises: 4, temps: 3, tempsMin: 20, tempsMax: 60 },
    rangs: [
      { lettre: 'S', min: 85 },
      { lettre: 'A', min: 70 },
      { lettre: 'B', min: 50 },
      { lettre: 'C', min: 30 },
      { lettre: 'D', min: 0 },
    ],
    seuils: { intouchable: 2, tireur: 0.75, baleine: 2500, tricheur: 4, nettoyeur: 90, touriste: 150 },
    noms: {
      styles: [
        ['intouchable', 'FANTOME DU CASINO'],
        ['tricheur', 'TRICHEUR'],
        ['tireur', 'OEIL DE LYNX'],
        ['baleine', 'BALEINE'],
        ['nettoyeur', 'NETTOYEUR'],
        ['touriste', 'TOURISTE'],
      ],
      rangs: { S: 'ROYAL FLUSH', A: 'HIGH ROLLER', B: 'FLAMBEUR', C: 'HABITUE', D: 'PIGEON' },
    },
    // Les instants sont en s depuis la fin de la partie.
    ecran: {
      tenue: 0.45, // le jeu reste tel quel : la mort se voit
      // La caméra (rendu/bilan-scene.js) : au départ, face à l'écran du Mac,
      // l'image du jeu pile sur la toile ; puis le plan large ; puis la
      // lecture, face à l'écran. `plan` : le point visé (m, le Mac à
      // l'origine), la distance (m ; plus loin si la toile, étroite, ne
      // montre pas `largeur` m), l'angle de côté et la hauteur (rad) ;
      // `decalages` : la distance, l'angle et la hauteur atteignent le plan
      // large un peu avant ou après (s) : le mouvement ne s'arrête pas net.
      camera: [0.45, 1.95, 3.15],
      plan: { cible: [0, 0.15, 0], distance: 1.0, largeur: 0.62, azimut: 0.55, elevation: 0.36, decalages: [-0.1, 0.3, 0.05] },
      champ: 30, // le champ vertical de la caméra (degrés)
      coupure: [1.4, 1.95], // l'image du jeu se brouille, puis s'éteint comme un vieux tube
      allumage: [2.2, 2.55], // le terminal s'ouvre : une ligne qui s'étire, puis s'ouvre
      lueur: 14, // la lumière de l'écran sur le clavier et le tapis
      ligne: 0.11, // une ligne du bilan s'écrit
      compte: 0.45, // les chiffres défilent jusqu'à leur valeur
      rang: 0.5, // pause avant le rang
      hauteurEcran: 0.565, // l'écran du Mac, à la lecture : cette part de la hauteur de la toile
      decalage: 0.05, // … un peu au-dessus du milieu (part de la hauteur) : la pomme et la fente dessous
    },
  },

  // Les zones du casino, une par étage (la dernière vaut ensuite) : chacune
  // a son tapis (CONFIG.casino.sols), ses murs (`murs` : ce qui change de
  // CONFIG.casino.murs), sa lumière (`lumieres` : ce qui change ; `ciel`),
  // son vide (`vide` : couleurs et éclat, CONFIG.vide.decors.casino), ses
  // ennemis (`bestiaire` : sorte → poids ; à la place de etage.bestiaire)
  // et ses boss (`boss` : on en tire un parmi les moins vaincus de la
  // partie). `chefs` : les sortes qui peuvent y être mini-boss.
  zones: [
    {
      nom: 'LE HALL',
      tapis: 'vert',
      bestiaire: { jeton: 3, bouteille: 2, rat: 1, bombe: 0.5 },
      chefs: ['jeton', 'bouteille'],
      boss: ['boss', 'crapaud'],
      // le hall d'entrée : plantes, palmiers, fauteuils ; au milieu, des guéridons et un billard
      mobilier: {
        mur: { palmier: 2, plante1: 1, plante2: 1, plante3: 1, grandePlante: 1, fauteuilBlanc: 1, fauteuilJaune: 1, palmierPot: 0.8, lampadaire: 1, gueridon1: 0.6 },
        milieu: { gueridon1: 1.5, billardVert: 1 },
        tableaux: 0.65,
      },
    },
    {
      nom: 'LE SALON PRIVÉ',
      tapis: 'rouge',
      murs: { papier: '#5e1f2e', trame: '#4e1826', point: '#e6904e', ombrePapier: '#3a1019', panneau: '#4a2420' },
      vide: { couleurs: ['#090406', '#160810', '#220c18', '#301222', '#5a2236'], eclat: '#f4d58d' },
      bestiaire: { jeton: 2, bouteille: 2, cracheur: 1.2, bondisseur: 1.2, fantome: 0.8, bombe: 0.8 },
      chefs: ['bouteille', 'cracheur', 'bondisseur', 'fantome'],
      boss: ['crapaud', 'golem'],
      // le bar et le billard : étagères à bouteilles, fauteuils rouges, piano
      mobilier: {
        mur: { bar1: 1.2, bar2: 1.2, bar3: 1, fauteuilRouge: 1.5, lampadaireRouge: 1, plante2: 0.8, piano: 0.7, palmier: 0.6 },
        milieu: { billardVert: 1.2, billardSarcelle: 1, gueridon2: 1 },
        tableaux: 0.75,
      },
    },
    {
      nom: 'LA SALLE DES MACHINES',
      tapis: 'bleu',
      murs: {
        dessus: '#1c2233', arete: '#3a4a66',
        corniche: ['#1c2233', '#c9d1d9', '#8a95a8', '#2a3550', '#1c2233'],
        papier: '#2a3550', trame: '#222b44', point: '#8fd3ff', ombrePapier: '#181f33',
        cimaise: ['#c9d1d9', '#8a95a8', '#1c2233'],
        bois: '#1f2a3a', boisClair: '#3a4a60', boisSombre: '#121a26', panneau: '#26334a',
        plintheHaut: '#2a3348', plinthe: '#1c2233',
      },
      lumieres: { applique: { couleur: [0.62, 0.84, 1] }, lustre: { couleur: [0.78, 0.9, 1] } },
      ciel: [0.42, 0.47, 0.62, 0],
      vide: { couleurs: ['#03050a', '#070c18', '#0b1426', '#112038', '#24456e'], eclat: '#8fd3ff' },
      bestiaire: { bandit: 0.8, jeton: 2, rat: 1, fantome: 1, cracheur: 1, soigneur: 0.6 },
      chefs: ['jeton', 'fantome', 'cracheur'],
      boss: ['golem', 'boss', 'crapaud'],
      // la salle de jeux : bornes d'arcade, frigo, casiers ; billards bleus au milieu
      mobilier: {
        mur: { arcades: 3, frigo: 1, casierClair: 0.6, lampadaireBleu: 0.8, plante4: 0.6, batterie: 0.4 },
        milieu: { billardBleu: 1.2, billardSarcelle: 0.8, gueridon3: 0.8 },
        tableaux: 0.35,
      },
    },
    {
      nom: 'LA CHAMBRE FORTE',
      tapis: 'noir',
      murs: {
        dessus: '#1a1814', arete: '#5a4a24',
        corniche: ['#1a1814', '#f4d58d', '#b07a2c', '#3a2e14', '#1a1814'],
        papier: '#2c2a26', trame: '#24221e', point: '#f4d58d', ombrePapier: '#1a1814',
        cimaise: ['#f4d58d', '#b07a2c', '#2a2418'],
        bois: '#2a2418', boisClair: '#5a4a2a', boisSombre: '#14110c', panneau: '#3a3020',
        plintheHaut: '#3a3428', plinthe: '#1a1814',
      },
      lumieres: { applique: { couleur: [1, 0.86, 0.55] }, lustre: { couleur: [1, 0.92, 0.7], force: 0.6 } },
      ciel: [0.52, 0.5, 0.47, 0],
      vide: { couleurs: ['#050504', '#0d0c08', '#16140c', '#211d10', '#4a3c18'], eclat: '#f4d58d' },
      bestiaire: { garde: 1.4, tireur: 1.2, soigneur: 0.7, bombe: 0.9, bondisseur: 0.8, bandit: 0.5, jeton: 1 },
      chefs: ['garde', 'tireur', 'bondisseur'],
      boss: ['boss', 'crapaud', 'golem'],
      // le coffre : vitrines, vases sur socle, portes blindées ; au milieu, des guéridons
      mobilier: {
        mur: { vitrine: 1, vitrineOr: 1, vitrineHaute: 1, vitrineLongue: 0.8, vitrineArmes: 1, porteCoffre: 1.2, socle2: 0.5, socle4: 0.5, socle5: 0.5, socle6: 0.5, socle8: 0.5 },
        milieu: { gueridon1: 1, gueridon2: 1, gueridon3: 1 },
        tableaux: 0.8,
      },
    },
    {
      nom: 'LE PENTHOUSE',
      tapis: 'pourpre',
      murs: {
        corniche: ['#2e222f', '#f4d58d', '#b07a2c', '#5a2a6e', '#2e222f'],
        papier: '#3e1f4e', trame: '#331a42', point: '#f4d58d', ombrePapier: '#26122f',
        cimaise: ['#f4d58d', '#b07a2c', '#2e1a36'],
      },
      lumieres: { applique: { couleur: [1, 0.7, 0.9] }, lustre: { couleur: [1, 0.86, 0.8] } },
      ciel: [0.5, 0.42, 0.58, 0],
      vide: { couleurs: ['#07040c', '#120a20', '#1c1030', '#2a1646', '#5a2a6e'], eclat: '#ff9ad8' },
      bestiaire: { jeton: 1.2, bouteille: 1, cracheur: 1, bondisseur: 1, fantome: 1, garde: 1, tireur: 1, soigneur: 0.6, bombe: 0.8, bandit: 0.5, rat: 0.6 },
      chefs: ['bouteille', 'fantome', 'garde', 'tireur'],
      boss: ['jackpot'],
      // le salon du dernier étage : piano, bar, fauteuils clairs, grandes plantes
      mobilier: {
        mur: { piano: 1, bar3: 1, fauteuilBlanc: 1, fauteuilBleu: 1, palmier: 1, grandePlante: 1, lampadaire: 1 },
        milieu: { billardSarcelle: 1, gueridon3: 1 },
        tableaux: 0.7,
      },
    },
  ],

  // La machine à sous de la planque (jeu/machine.js) : chaque tour coûte
  // `mise` [au 1er étage, + par étage] $ ; les rouleaux s'arrêtent à
  // `arrets` s, le résultat reste `affiche` s. `issues` : tirées au poids
  // (sur 100) — `symbole` : trois pareils ; `paire` : deux de ce symbole ;
  // `gain` : × la mise, en billets ; `atout` : un choix de cartes au sol ;
  // `soin` : un soin tombe ; `maudit` : la prochaine salle de combat en
  // aura `malediction` de plus (élites, ennemis) ; sans nom : rien.
  // `frisson` : part des tours perdus qui montrent deux 7.
  // (En moyenne la machine rend ~0,85 de la mise en billets, plus les soins
  // et la carte du jackpot.)
  machine: {
    mise: [20, 10],
    arrets: [0.75, 1.1, 1.5],
    affiche: 2.2,
    frisson: 0.3,
    symboles: ['sept', 'diamant', 'cloche', 'bar', 'cerise', 'jeton', 'crane'],
    malediction: { elites: 2, ennemis: 1 },
    issues: [
      { nom: 'JACKPOT !', poids: 2.5, symbole: 'sept', gain: 5, atout: true },
      { nom: 'DIAMANTS x8', poids: 2, symbole: 'diamant', gain: 8 },
      { nom: 'CLOCHES x4', poids: 4, symbole: 'cloche', gain: 4 },
      { nom: 'BARRES x3', poids: 5, symbole: 'bar', gain: 3 },
      { nom: 'CERISES x2', poids: 8, symbole: 'cerise', gain: 2 },
      { nom: 'JETONS : UN SOIN', poids: 6, symbole: 'jeton', soin: true },
      { nom: 'MAUDIT !', poids: 4, symbole: 'crane', maudit: 1 },
      { nom: 'PAIRE DE CERISES', poids: 10, paire: 'cerise', gain: 1 },
      { nom: null, poids: 58.5 },
    ],
  },

  // Établi (jeu/planque.js) : dans la planque et les salles de repos, il
  // monte d'un niveau l'arme en main, jusqu'à `max`. `prix` du niveau 2, 3,
  // 4, 5 (+`parRang` × par rang de l'arme au-dessus du 1er) ; chaque niveau
  // gagné : `parNiveau` (+15 % de dégâts, +7 % de cadence…).
  etabli: { max: 5, prix: [45, 75, 110, 160], parRang: 0.2, parNiveau: { degats: 0.15, cadence: 0.07, chargeur: 0.12, recharge: 0.06 } },

  // Atouts (jeu/atouts.js) : des cartes à jouer posées au sol par `choix`
  // (boss et mini-boss vaincus) ; on en prend une, les autres s'envolent.
  // Ils valent pour toute l'équipe, comme l'argent, et se cumulent jusqu'à
  // `max`. `couleur` : la carte et son symbole (rendu/atouts.js).
  atouts: {
    choix: 3,
    critique: 2.5, // × dégâts d'un coup critique
    // Mains de poker (jeu/atouts.js, mainPoker) : les cartes des atouts de
    // l'équipe (une par atout) ; la meilleure main seule compte, et multiplie
    // les dégâts et la cadence. Le joker remplace n'importe quelle carte.
    // `couleur` : cartes de la même enseigne qu'il faut pour une couleur.
    mains: {
      couleur: 4,
      // La couleur qui domine la main (le plus de cartes ; jokers à part)
      // donne un bonus de plus, × le rang de la main (1 : paire … 8 : quinte
      // flush) : trèfle l'attaque (chargeur, recharge), cœur la survie
      // (chance de cœur par salle vidée), pique la précision (critiques),
      // carreau l'argent
      couleurs: {
        trefle: { nom: 'TREFLE', chargeur: 0.06, recharge: 0.05 },
        coeur: { nom: 'COEUR', soin: 0.04 },
        pique: { nom: 'PIQUE', crit: 0.03 },
        carreau: { nom: 'CARREAU', argent: 0.08 },
      },
      liste: {
        paire: { nom: 'PAIRE', degats: 1.1, cadence: 1 },
        deuxPaires: { nom: 'DEUX PAIRES', degats: 1.15, cadence: 1.1 },
        brelan: { nom: 'BRELAN', degats: 1.25, cadence: 1.1 },
        couleur: { nom: 'COULEUR', degats: 1.3, cadence: 1.2 }, // (4 cartes : plus facile qu'une quinte, donc sous elle)
        quinte: { nom: 'QUINTE', degats: 1.35, cadence: 1.2 },
        full: { nom: 'FULL', degats: 1.45, cadence: 1.25 },
        carre: { nom: 'CARRÉ', degats: 1.6, cadence: 1.3 },
        quinteFlush: { nom: 'QUINTE FLUSH', degats: 2, cadence: 1.4 },
      },
    },
    liste: {
      // carte : la carte du paquet qui le représente (rendu/atouts.js) ; 1 à 13
      // trèfle (as → roi), 14 à 26 cœur, 27 à 39 pique, 40 à 52 carreau, ou 'joker'.
      // Pique : les dégâts ; trèfle : les balles ; cœur : la survie ; carreau : le reste.
      ricochet: { nom: 'RICOCHET', desc: 'Tes balles rebondissent sur les murs', max: 2, couleur: '#6fd3ff', carte: 2 },
      perforant: { nom: 'PERFORANT', desc: 'Tes balles traversent un ennemi', max: 2, couleur: '#b48ee0', carte: 37 },
      explosif: { nom: 'MORT EXPLOSIVE', desc: 'Les ennemis explosent en mourant', max: 2, couleur: '#ffb347', carte: 'joker' },
      derniere: { nom: 'DERNIERE BALLE', desc: 'La derniere balle du chargeur fait x3', max: 1, couleur: '#ff4d5e', carte: 38 },
      roulade: { nom: 'ROULADE ARMEE', desc: 'Une roulade recharge ton arme (toutes les 6 s)', max: 1, couleur: '#3dff7f', carte: 11, attente: 6 }, // (attente : s entre deux recharges offertes)
      critique: { nom: 'COUP CRITIQUE', desc: '15 % de chance de faire x2,5 degats', max: 3, couleur: '#ffd23f', carte: 27 },
      sangsue: { nom: 'SANGSUE', desc: 'Un ennemi tue sur 30 lache un coeur (20 au niveau 2)', max: 2, couleur: '#ff7aa2', carte: 14, tous: [30, 20] },
      gachette: { nom: 'GACHETTE', desc: '+20 % de cadence de tir', max: 3, couleur: '#f1e6cf', carte: 7 },
      calibre: { nom: 'GROS CALIBRE', desc: '+20 % de degats', max: 3, couleur: '#e0566c', carte: 39 },
      chargeur: { nom: 'CHARGEUR XL', desc: '+35 % de balles par chargeur', max: 2, couleur: '#c9d1d9', carte: 10 },
      eclats: { nom: 'FRAGMENTATION', desc: 'Un ennemi tue projette 3 eclats', max: 2, couleur: '#ff8a5c', carte: 8 },
      avidite: { nom: 'AVIDITE', desc: '+40 % d argent', max: 2, couleur: '#f4d58d', carte: 52 },
      gilet: { nom: 'GILET PARE-BALLES', desc: 'Le 1er coup de chaque salle est ignore', max: 1, couleur: '#8fa3b0', carte: 26 },
      glace: { nom: 'BALLES FROIDES', desc: 'Les ennemis touches ralentissent', max: 1, couleur: '#a8e4ff', carte: 40 },
      // Atouts qui changent les règles (jeu/effets-tir.js, jeu/atouts.js)
      chercheuse: { nom: 'AS DANS LA MANCHE', desc: 'Tes balles suivent les ennemis', max: 2, couleur: '#ffffff', carte: 1, force: [2.2, 4] },
      orbite: { nom: 'JETONS GARDES', desc: '2 jetons tournent et bloquent les tirs', max: 2, couleur: '#4aa3df', carte: 25, jetons: [2, 3], rayon: 22, vitesse: 2.6, degats: 6, recharge: 1.5 },
      arc: { nom: 'ARC ELECTRIQUE', desc: 'Chaque coup saute sur un ennemi proche', max: 2, couleur: '#8fd3ff', carte: 44, part: 0.5, portee: 70 },
      double: { nom: 'DOUBLE MISE', desc: '25 % de chance de tirer 2 balles', max: 2, couleur: '#f4d58d', carte: 41, chance: 0.25 },
      recyclage: { nom: 'RECYCLAGE', desc: '25 % de chance qu un tir ne coute rien', max: 2, couleur: '#7dff8a', carte: 9, chance: 0.25 },
      onde: { nom: 'RECHARGE CHOC', desc: 'Recharger repousse et efface les tirs', max: 1, couleur: '#c98bff', carte: 50, rayon: 48, degats: 8 },
      fantome: { nom: 'BALLES FANTOMES', desc: 'Tes balles traversent murs et caisses', max: 1, couleur: '#b8aec4', carte: 35 },
      tapis: { nom: 'TAPIS DE FEU', desc: 'Ta roulade laisse une trainee de feu', max: 1, couleur: '#ff8a2e', carte: 4, duree: 2.2, degats: 4 },
      comptant: { nom: 'PAYE COMPTANT', desc: 'Les tirs d un ennemi tue disparaissent', max: 1, couleur: '#e0566c', carte: 23 },
    },
  },

  // Salles spéciales (jeu/etage.js) : chacune a sa chance (`chance`) d'être
  // dans l'étage.
  // - defi : on y survit `duree` s (+ `parEtage` s par étage). Des ennemis
  //   arrivent par groupes (`groupe` [au début, à la fin]), toutes les
  //   `cadence` s ([au début, à la fin]), au plus `max` (+1 par étage) à la
  //   fois. Le temps écoulé, ils tombent tous, et un gros carton (`carton`)
  //   tombe du plafond au milieu de la salle : on tire dessus, il crache des
  //   billets à chaque balle, puis crève en `billets` billets (`argent` $ en
  //   tout, + `argentParEtage` par étage).
  // - chef : un mini-boss, un ennemi de l'étage `taille` fois plus grand
  //   (élite, `pv` fois les PV de sa sorte) avec `escorte` ennemis. De temps
  //   en temps il lâche une salve en anneau (`salve` ; il clignote avant).
  //   Vaincu : `argent` fois ce que vaut une élite, et un carton tombe du
  //   plafond, une arme dedans. Jamais à moins de `distance` salles du départ.
  // - coffre : une salle 1 × 1 fermée à clé. La clé tombe à la fin du combat
  //   d'une autre salle ; un héros qui la porte ouvre la porte en s'en
  //   approchant. Dedans : une arme et deux soins.
  // - repos : une salle 1 × 1 calme, un fauteuil ; s'y asseoir soigne toute
  //   l'équipe et relève les héros à terre (une fois). À partir de `etage`.
  // - croupier : une salle 1 × 1 calme, la table du croupier (jeu/croupier.js) :
  //   on y défausse un atout en payant, et il distribue `cartes` atouts neufs
  //   au choix ; `echanges` fois par table. Prix : `prix` [au 1er étage, + par
  //   étage] $, + `hausse` à chaque échange, × `tirer` sans carte à défausser.
  salles: {
    defi: { chance: 0.7, duree: 30, parEtage: 4, cadence: [2.6, 1.3], groupe: [1, 3], max: 6, argent: 35, argentParEtage: 12, billets: 30, carton: { modele: 6, echelle: 1.5, pv: 60, chute: 260 } },
    chef: {
      chance: 0.6,
      distance: 2,
      pv: 12,
      escorte: 2,
      argent: 4,
      // (les sortes qui ont une taille ici peuvent être mini-boss, dès leur étage du bestiaire)
      taille: { jeton: 2, bouteille: 2, fantome: 2, cracheur: 1.5, bondisseur: 1.5, garde: 1.6, tireur: 1.5 },
      noms: { jeton: 'GROS JETON', bouteille: 'MAGNUM', cracheur: 'ZOMBIE ENRAGE', bondisseur: 'SQUELETTE CHAMPION', fantome: 'GRAND SPECTRE', garde: 'CAPITAINE DES OS', tireur: 'SERGENT' },
      salve: { cadence: 3.4, preavis: 0.6, bulles: 12, parEtage: 2, vitesse: 85, rayon: 5 },
    },
    coffre: { chance: 0.55 },
    repos: { chance: 0.5, etage: 1 },
    croupier: { chance: 0.55, etage: 1, cartes: 3, echanges: 2, prix: [40, 15], hausse: 0.5, tirer: 1.5 },
  },

  // La mise (jeu/mise.js) : au début d'un combat ordinaire, `chance` qu'on
  // propose à l'équipe de miser `base` $ (+ `parEtage` par étage, au plus
  // tout son argent, au moins `minimum`) sur un défi ; `fenetre` secondes
  // pour accepter (touche de la mallette). Puis, `relance` s après chaque
  // appui, la même touche monte la mise : ×2, ×3 (`paliers` : ce que rend
  // la mise à chaque palier, × ; plus on risque, mieux ça paie). Tenu
  // jusqu'à la salle vidée : la mise revient × son palier. `defis` : son
  // texte ({s} : la limite du chrono, `base` + `parEnnemi` × les ennemis, en
  // secondes).
  mise: {
    chance: 0.45,
    base: 30,
    parEtage: 20,
    minimum: 15,
    fenetre: 4,
    relance: 3,
    paliers: [2, 2.25, 2.5],
    defis: {
      intouchable: { nom: 'NE PAS ÊTRE TOUCHÉ' },
      chrono: { nom: 'FINIR EN {s} S', base: 6, parEnnemi: 2.2 },
      sansRoulade: { nom: 'SANS ROULADE' },
    },
  },

  // Dé de destin (même physique que le dé de chance, autres couleurs). Lancé
  // tout seul : à la fin de la 1re salle de l'étage, il fixe les portes ; à
  // l'entrée des salles de combat suivantes, il fixe la difficulté.
  destin: {
    couleurs: { face: '#a8303f', bord: '#8a2535', coin: '#5e1828', un: '#f4d58d', pip: '#f4d58d' },
    portes: [
      { nom: 'UNE SEULE PORTE', texte: 'Un seul chemin', couleur: '#e0566c', portes: 1 },
      { nom: 'DEUX PORTES', texte: 'Deux chemins', couleur: '#f1e6cf', portes: 2 },
      { nom: 'TROIS PORTES', texte: 'Trois chemins', couleur: '#f1e6cf', portes: 3 },
      { nom: 'QUATRE PORTES', texte: 'Quatre chemins', couleur: '#f1e6cf', portes: 4 },
      { nom: 'CARTE', texte: 'Trois chemins · tout l’étage sur la carte', couleur: '#8fd3ff', portes: 3, revele: true },
      { nom: 'PORTE DORÉE', texte: 'Quatre chemins · une salle dorée sur l’étage', couleur: '#f4d58d', portes: 4, doree: true },
    ],
    // Les règles de la salle : 1 la plus dure, 6 rien de plus ; certaines
    // paient (`argent` : × l'argent des ennemis). `ennemis` : en plus ;
    // `fois` : × le nombre d'ennemis ; `vitesse`, `tir` (< 1 : plus souvent),
    // `elites` : imposées ; `noir` : les lumières coupées tant qu'on se bat
    // (seules restent celles des héros, des tirs…), × `noir` la lumière du lieu
    difficulte: [
      { nom: 'EMBUSCADE', texte: '3 ennemis de plus · plus rapides', couleur: '#e0566c', ennemis: 3, vitesse: 1.25 },
      { nom: 'LUMIÈRES COUPÉES', texte: 'Dans le noir · argent x1,5', couleur: '#8fd3ff', ennemis: 1, noir: 0.12, argent: 1.5 },
      { nom: 'ÉLITE', texte: '1 ennemi de plus · 2 élites · argent x1,5', couleur: '#e0566c', ennemis: 1, elites: 2, argent: 1.5 },
      { nom: 'GROS LOT', texte: 'Deux fois plus d’ennemis · argent x2', couleur: '#f4d58d', fois: 1.8, argent: 2 },
      { nom: 'NERVEUX', texte: '1 ennemi de plus · ils tirent plus vite', couleur: '#ffb347', ennemis: 1, tir: 0.7 },
      { nom: 'SANS SURPRISE', texte: 'Rien de plus', couleur: '#f1e6cf', ennemis: 0 },
    ],
  },

  // Lancer de dé (touche F par défaut, voir jeu/de.js et rendu/de.js) : la
  // jauge se remplit avec les dégâts infligés ; pleine, on peut lancer : un
  // vrai dé en 3D roule à l'écran pendant que le monde ralentit ; la face du
  // dessus donne un effet de `duree` secondes. Multiplicateurs : `vitesse` du
  // héros, `cadence` (temps entre deux tirs : 0.5 = deux fois plus vite),
  // `degats`, `recharge` (durée) ; `infini` : le chargeur ne baisse plus ;
  // `remplir` / `vider` : le chargeur tout de suite.
  de: {
    charge: 200, // dégâts à infliger pour remplir la jauge du dé (un lancer la vide)
    arete: 24, // côté du dé, en pixels
    vue: 1.0, // angle de la vue au-dessus du plateau (0 : de face, 1.57 : de dessus)
    ralenti: 0.3, // vitesse du monde pendant le lancer
    voile: 0.35, // assombrissement pendant le lancer
    arrivee: [0.5, 0.75], // où il s'arrête (part de l'écran)
    lance: 330, // vitesse de départ (ajustée pour finir sur `arrivee`)
    elan: 170, // vitesse vers le haut au départ
    hauteurDepart: 26,
    tours: 20, // vitesse de rotation au départ (radians/s)
    gravite: 1150,
    rebond: 0.42, // part de la vitesse gardée à chaque rebond
    frottement: 0.74, // part de la vitesse au sol gardée à chaque rebond
    glisse: 3.2, // freinage quand il roule au sol
    arret: 34, // en dessous de cette vitesse, il bascule à plat
    bascule: 0.32, // durée de la bascule finale (avec un petit balancement)
    finRalenti: 0.55, // le ralenti dure encore ce temps après le résultat
    envol: 1.45, // le dé part se ranger…
    fin: 1.9, // … et y arrive
    couleurs: { face: '#f2f0e5', bord: '#d6cfc2', coin: '#b9b0a3', un: '#e0566c' },
    faces: [
      { nom: 'PAS DE CHANCE', texte: 'Chargeur vidé · on recharge', couleur: '#e0566c', duree: 0, vider: true },
      { nom: 'RECHARGE ÉCLAIR', texte: 'Chargeur plein · recharge ×3 · 8 s', couleur: '#8fd3ff', duree: 8, remplir: true, recharge: 1 / 3 },
      { nom: 'PIEDS LÉGERS', texte: 'Vitesse +40 % · 8 s', couleur: '#7dff8a', duree: 8, vitesse: 1.4 },
      { nom: 'GÂCHETTE FOLLE', texte: 'Cadence ×2 · 8 s', couleur: '#ffb347', duree: 8, cadence: 0.5 },
      { nom: 'BALLES LOURDES', texte: 'Dégâts ×2 · 8 s', couleur: '#ff7aa2', duree: 8, degats: 2 },
      { nom: 'JACKPOT !', texte: 'Tout à la fois · munitions infinies · 6 s', couleur: '#f4d58d', duree: 6, vitesse: 1.3, cadence: 0.6, degats: 1.5, infini: true, remplir: true },
    ],
  },

  // Le sol : le générateur du premier jeu (src/rendu/sol.js) et son pack
  // « Forgotten Memories » (tuiles de 16 px) : herbe claire, taches d'herbe
  // moyenne et sombre, un peu de terre battue, touffes pliées par le vent.
  sol: {
    tuiles: '/sprites/sol/forgotten.png',
    taille: 16,
    case: 2,
    terre: {
      texture: [20, 0, 16],
      chemins: { echelle: 4.5, seuil: 0.76, detail: { poids: 0.15, echelle: 2.5 } },
    },
    densite: { echelle: 7, min: 0.15, max: 1.9 },
    nettoyages: 4,
    niveaux: [
      { gabarits: [0, 0], pleine: [20, 16], touffes: [20, 17, 48], semis: 0.3 },
      { gabarits: [0, 10], pleine: [21, 16], touffes: [20, 20, 48], semis: 0.3, taches: { echelle: 6, seuil: 0.66, sel: 41 } },
      { gabarits: [0, 20], pleine: [22, 16], touffes: [20, 23, 48], semis: 0.26, taches: { echelle: 4, seuil: 0.7, sel: 42 } },
    ],
    vent: {
      pointes: [236, 204, 120],
      direction: 0.35,
      biais: 0.35,
      balancement: { force: 0.9, vitesse: 1.6 },
      rafales: { ecart: 520, vitesse: 110, largeur: 0.22, force: 2.6, ondulation: 0.012, lumiere: 0.5 },
      ecarter: 3.6,
      penchee: 3,
    },
    // Dalles de la ruine (rendu/dalles.js) : le vieux sol de pierre sous
    // l'herbe, visible là où il n'y a pas d'herbe. `degage` : où l'herbe
    // laisse la pierre à nu (le long des murs, les chemins entre les portes,
    // une place au milieu) ; `bruit` rend les bords irréguliers.
    dalles: {
      pierres: ['#a08c72', '#958169', '#a8977a', '#9a8a74'],
      clair: '#c8b994',
      sombre: '#6b584a',
      joint: '#4a3a35',
      vert: '#5a7b50',
      vertClair: '#768f5d',
      hauteurs: [14, 16, 16, 18],
      largeurs: [16, 20, 24, 28, 32],
      fissures: 0.3,
      trous: 0.05,
      mousse: 0.34,
      mousseEchelle: 22,
      degage: { mur: 22, chemin: 15, place: 38, bruit: 0.65, echelle: 60, ilots: { seuil: 0.8, echelle: 46, force: 160 }, detail: { echelle: 9, force: 14 } },
      // Lisière herbe / pierre : racines sombres (`largeur` px), ombre de
      // l'herbe sur la pierre, touffes qui débordent sur les dalles
      lisiere: { largeur: 1.6, racines: ['#52513d', '#5f4848', '#4a4a36'], terre: ['#98734c', '#825e48'], ombre: 3, ombreForce: 0.35, pas: 5, debord: 6, touffes: 0.3 },
    },
    // Brins « shader » (rendu/prairie.js) : petits traits de 2-3 px semés sur
    // l'herbe, un ton plus clair que le sol, penchés par le vent ci-dessus.
    brins: {
      pas: 3, // grille du semis (px) : plus petit = plus dense
      densite: 0.85, // part des cases gardées là où les touffes sont pleines
      touffes: { echelle: 26, seuil: 0.28 }, // taches denses / clairsemées
      couleur: [226, 236, 160], // vers quoi on éclaircit
      clair: 0.24, // corps du brin
      pointe: 0.16, // pointe encore un peu plus claire
      rafale: 0.22, // en plus quand une rafale passe
      souplesse: 0.6, // penchée du brin par rapport à celle des touffes
      penchee: 2, // penchée maximum (px)
      marge: 4, // pas de brins tout contre le mur du haut
    },
    // Ombres de nuages qui glissent sur le pré (bord tramé)
    nuages: {
      echelle: 95, // taille des nuages (px)
      couverture: 0.63, // seuil : plus haut = moins de nuages
      fondu: 0.08, // largeur du bord tramé
      vitesse: [6, 2.5], // px / s
      couleur: [24, 34, 40],
      opacite: 0.2,
      periode: 512, // le ciel se répète tous les… px
    },
  },

  // Lumière et post-traitement (src/rendu/lumiere.js, WebGL, repris du
  // premier jeu) : posés sur le monde, sous l'interface. ?post=0 dans
  // l'adresse coupe tout (pour comparer). Sans WebGL : rendu d'avant.
  // `etages` : le ciel de chaque étage [r, v, b, désaturation] (le dernier
  // vaut pour la suite) : plein jour, heure dorée, crépuscule, nuit. Plus il
  // fait sombre, plus les lumières comptent. Rayons en px du jeu, couleurs
  // [r, v, b] de 0 à 1.
  lumiere: {
    etages: [[1, 1, 1, 0], [1.04, 0.94, 0.82, 0], [0.82, 0.68, 0.78, 0.2], [0.5, 0.54, 0.76, 0.4]],
    fond: [0.05, 0.07, 0.14], // les ombres de la nuit gardent ce bleu (jamais de noir)
    teinte: 0.3,
    halo: 0.08,
    nuages: { force: 1, echelle: 230, vitesse: [9, 3.5] }, // ombres de nuages qui glissent
    teinteOmbre: [0.66, 0.71, 0.86], // ce par quoi une ombre pleine multiplie la couleur
    brume: { force: 0.2, couleur: [0.5, 0.58, 0.8], echelle: 90, vitesse: [6, 2.5] }, // la nuit seulement
    joueur: { rayon: 130, couleur: [1, 0.88, 0.7], force: 1 },
    eclair: { rayon: 26, couleur: [1, 0.84, 0.5], force: 1.1 }, // au bout du canon, à chaque tir
    balle: { rayon: 24, couleur: [1, 0.8, 0.4], force: 0.6 },
    bulle: { rayon: 26, couleur: [1, 0.42, 0.56], force: 0.6 },
    elite: { rayon: 46, couleur: [1, 0.18, 0.28], force: 0.75 },
    boss: { rayon: 110, couleur: [0.72, 0.5, 1], force: 0.8 },
    objet: { rayon: 44, force: 0.8 },
    porteDoree: { rayon: 80, couleur: [1, 0.82, 0.4], force: 0.9 },
  },
  // Les Backrooms (rendu/backrooms.js) : étage secret, pour l'instant par
  // F2 › HÉROS › BACKROOMS. `ciel` : la lumière ambiante (comme
  // lumiere.etages) ; `neons` : grille de lumières du plafond (`ecart` px en
  // x et y, `eteints` / `gresillent` : part des néons morts / qui grésillent).
  backrooms: {
    nom: 'NIVEAU 0', // (la bannière d'arrivée)
    // murs : le haut peint (`dessus`), la face en moquette murale (`papier`,
    // grain `fibre` sombre / `clair`), auréoles, plinthe en carreaux de terre
    // cuite (`carreau`, `joint`, `largeurCarreau` px, `hautPlinthe` px)
    murs: { dessus: '#cdc188', papier: '#b7994f', fibre: '#8c7134', clair: '#d1b468', aureole: '#7d6630', carreau: '#b8735a', joint: '#6e4436', ombre: '#5c4a27', aureoles: 3, hautPlinthe: 8, largeurCarreau: 16 },
    sol: { taille: 64, moquette: '#a89650', tache: '#73652f' },
    ciel: [0.74, 0.72, 0.6, 0],
    // (plus de cloisons : un dédale de pièces)
    formes: { carre: 0.6, L: 1.2, couloir: 2, croix: 1.5, anneau: 2, piliers: 2.5, blocs: 2.5, mur: 2.5 },
    // La porte au scotch (jeu/scotch.js) : `chance` qu'un étage en ait une ;
    // cadre `largeur` × `hauteur` px ; `seuil` : y (px) sous lequel on est
    // collé au mur ; `brouillage` / `apres` : durée du brouillage avant la
    // chute, et le temps qu'il s'estompe là-bas ; `scotch` : tons du ruban
    // de masquage bleu (reflet, ruban, là où deux morceaux se chevauchent) ;
    // `depasse` : px dont le ruban du haut dépasse du cadre ; `reprise` : dans
    // les Backrooms, part du ruban repeinte sur la lumière jaune ; `approche` :
    // distance (px) où ça grésille
    porte: { chance: 0, /* (mises de côté : 0.35 pour les rouvrir) */ largeur: 26, hauteur: 50, seuil: 10, loinDesPortes: 50, brouillage: 0.75, apres: 1.1, approche: 90, scotch: ['#6cb2ff', '#2f78f0', '#1c4fc0'], depasse: 3, reprise: 0.6 },
    neons: { ecart: [112, 96], rayon: 84, couleur: [1, 0.98, 0.86], force: 0.75, eteints: 0.08, gresillent: 0.12 },
  },
  // Palette imposée (rendu/lumiere.js, passe finale) : toute la scène
  // ramenée aux couleurs d'une palette, après un léger tramage (`trame`, 0 :
  // aucun). `choix` : un nom de `liste`, ou null (pas de palette) ; F2 ›
  // HÉROS › PALETTE les fait défiler. Palettes de lospec.com : PICO-8
  // (Lexaloffle), APOLLO (AdamCYounis), CC-29 (Alpha6), BITSODA (Shrimpcat).
  palette: {
    choix: null,
    trame: 0.09,
    liste: {
      'PICO-8': ['#000000', '#1d2b53', '#7e2553', '#008751', '#ab5236', '#5f574f', '#c2c3c7', '#fff1e8', '#ff004d', '#ffa300', '#ffec27', '#00e436', '#29adff', '#83769c', '#ff77a8', '#ffccaa'],
      APOLLO: ['#172038', '#253a5e', '#3c5e8b', '#4f8fba', '#73bed3', '#a4dddb', '#19332d', '#25562e', '#468232', '#75a743', '#a8ca58', '#d0da91', '#4d2b32', '#7a4841', '#ad7757', '#c09473', '#d7b594', '#e7d5b3', '#341c27', '#602c2c', '#884b2b', '#be772b', '#de9e41', '#e8c170', '#241527', '#411d31', '#752438', '#a53030', '#cf573c', '#da863e', '#1e1d39', '#402751', '#7a367b', '#a23e8c', '#c65197', '#df84a5', '#090a14', '#10141f', '#151d28', '#202e37', '#394a50', '#577277', '#819796', '#a8b5b2', '#c7cfcc', '#ebede9'],
      'CC-29': ['#f2f0e5', '#b8b5b9', '#868188', '#646365', '#45444f', '#3a3858', '#212123', '#352b42', '#43436a', '#4b80ca', '#68c2d3', '#a2dcc7', '#ede19e', '#d3a068', '#b45252', '#6a536e', '#4b4158', '#80493a', '#a77b5b', '#e5ceb4', '#c2d368', '#8ab060', '#567b79', '#4e584a', '#7b7243', '#b2b47e', '#edc8c4', '#cf8acb', '#5f556a'],
      BITSODA: ['#000000', '#434d53', '#9ca8bf', '#ffffff', '#661a00', '#a24933', '#ff9688', '#ffe1b3', '#e62c47', '#f8792e', '#f6ec52', '#59cc00', '#00545a', '#2745fe', '#27b5fe', '#9658b6'],
    },
  },
  // Le casino (rendu/casino.js) : direction stylisée, par F2 › HÉROS ›
  // CASINO. Le sol : `tapis` ('vert' ou 'rouge', dans `sols`) — de grands
  // losanges de `losange` px, `clair` / `sombre` ; dans les sombres une
  // figure du carreau du pack (`carreau` : son coin dans la planche ;
  // `trait`, `figure`), sauf une part `vides` ; le double `filet` le long des
  // murs à `marge` px. Les tons « Vif » : sous le reflet, des bandes en
  // diagonale qui avancent de `vitesse` px/s, toutes les `periode` px,
  // `paliers` : [demi-largeur, opacité]. Les murs : `dessus` et son `arete`
  // côté salle ; la face : `filet` doré, `bandes` du haut vers le bas,
  // plinthe de `hautPlinthe` px. `ciel` : la lumière ambiante.
  // Le mobilier du casino (jeu/mobilier.js, rendu/mobilier.js) : des meubles
  // du pack « Modern Interiors » de LimeZu (scripts/extraire-interieurs.py ;
  // ce que chaque zone pose : CONFIG.zones[i].mobilier). `pieces` : l'emprise
  // de chacun ([colonnes, rangées] : les cases qui arrêtent, au pied de son
  // image) ; `mur` : [min, max] meubles contre les murs par module de large ;
  // `milieu` : meubles au milieu pour 1000 cases de sol (des tables : billards,
  // guéridons ; plantes et le reste restent contre les murs), `marge` cases libres
  // autour ; `parModele` : le même au plus tant de fois par salle, à `ecart`
  // cases l'un de l'autre. Les tableaux (`tableaux` de la zone : chance par
  // place) s'accrochent au papier peint, entre les appliques. Sans l'atlas
  // (le pack n'est pas publié), rien n'est posé (main.js).
  mobilier: {
    actif: true,
    mur: [3, 4.5],
    milieu: 3,
    marge: 2,
    parModele: 2,
    ecart: 6,
    pieces: {
      billardVert: [3, 2], billardSarcelle: [3, 2], billardBleu: [3, 2],
      arcades: [2, 1], frigo: [2, 1], casierRouge: [2, 1], casierBois: [2, 1], casierClair: [2, 1],
      fauteuilBleu: [1, 1], fauteuilJaune: [1, 1], fauteuilRouge: [1, 1], fauteuilBlanc: [1, 1],
      gueridon1: [2, 1], gueridon2: [2, 1], gueridon3: [2, 1],
      socle1: [2, 1], socle2: [2, 1], socle3: [2, 1], socle4: [2, 1], socle5: [2, 1], socle6: [2, 1], socle7: [2, 1], socle8: [2, 1],
      vitrine: [2, 1], vitrineOr: [2, 1], vitrineHaute: [2, 1], vitrineBasse: [2, 1], vitrineLongue: [4, 1], vitrineArmes: [4, 1],
      porteCoffre: [2, 1], palmierPot: [2, 1], grandePlante: [2, 1],
      palmier: [1, 1], plante1: [1, 1], plante2: [1, 1], plante3: [1, 1], plante4: [1, 1],
      lampadaire: [1, 1], lampadaireRouge: [1, 1], lampadaireBleu: [1, 1],
      bar1: [2, 1], bar2: [2, 1], bar3: [2, 1],
      piano: [2, 2], batterie: [3, 1],
    },
    tableaux: ['tableau5', 'tableau6', 'tableau7', 'tableau8', 'tableau9', 'tableau10', 'tableau11', 'tableau12', 'tableau13', 'tableau14', 'tableau15', 'tableau16', 'tableau17', 'tableau18', 'tableau19', 'tableau20'],
    // les tableaux (au milieu du papier peint) : à `loinDesPortes` px au
    // moins du milieu d'une porte du haut
    accroche: { loinDesPortes: 40 },
  },
  casino: {
    nom: 'CASINO',
    tapis: 'alterne', // ('vert', 'rouge' ou 'alterne' : l'un puis l'autre d'un étage à l'autre)
    losange: 64,
    vides: 0.25,
    marge: 3,
    sols: {
      vert: { carreau: [296, 168], clair: '#239063', clairVif: '#2ba06e', sombre: '#1d7c57', trait: '#17624a', figure: '#2a9a6a', figureVif: '#4fd08f', filet: '#e6904e', filetVif: '#f7b56d' },
      rouge: { carreau: [40, 168], clair: '#b33831', clairVif: '#c4453a', sombre: '#9c302c', trait: '#6e2727', figure: '#bf4637', figureVif: '#ee6a4c', filet: '#e6904e', filetVif: '#f7b56d' },
      // (les zones des étages 3 à 5 : CONFIG.zones)
      bleu: { carreau: [296, 168], clair: '#24527a', clairVif: '#2c6290', sombre: '#1d4466', trait: '#153550', figure: '#2f6a9a', figureVif: '#5fa8e0', filet: '#c9d1d9', filetVif: '#ffffff' },
      noir: { carreau: [296, 168], clair: '#34343c', clairVif: '#3e3e48', sombre: '#2a2a32', trait: '#1a1a20', figure: '#46464f', figureVif: '#f4d58d', filet: '#f4d58d', filetVif: '#fff1c1' },
      pourpre: { carreau: [296, 168], clair: '#5a2a6e', clairVif: '#6a3480', sombre: '#4a2259', trait: '#33163f', figure: '#6e3a85', figureVif: '#c98bff', filet: '#f4d58d', filetVif: '#fff1c1' },
    },
    reflet: { vitesse: 70, periode: 520, paliers: [[34, 0.35], [20, 0.4], [8, 0.5]] },
    // les murs, de haut en bas (`zones` : rangée de fin de la corniche, du
    // papier peint, de la cimaise, du lambris) ; `croisillon` : pas (px) des
    // losanges du papier peint
    murs: {
      dessus: '#2e222f', arete: '#4f3f5c',
      corniche: ['#2e222f', '#e6904e', '#cd683d', '#6e2727', '#2e222f'],
      papier: '#5d3566', trame: '#4f2c58', point: '#a5664f', ombrePapier: '#3e2347', croisillon: 16,
      cimaise: ['#e6904e', '#cd683d', '#4a2626'],
      bois: '#4a2626', boisClair: '#7a4335', boisSombre: '#2e1a1e', panneau: '#5a3028',
      plintheHaut: '#3e3546', plinthe: '#2e222f',
      zones: [5, 38, 41, 60],
    },
    // les appliques (sans lampe dessinée, juste leur halo) : une tous les
    // `ecart` px sur les faces des murs, à `hauteur` px sous le haut de la
    // face, loin des portes du haut de `loinDesPortes` px
    appliques: { ecart: 112, hauteur: 14, loinDesPortes: 34 },
    // la lumière : tamisée (`ciel`), des nappes chaudes autour des appliques
    // et sous les lustres (en grille, `ecart` px)
    lumieres: {
      applique: { rayon: 80, couleur: [1, 0.74, 0.4], force: 1.3 },
      lustre: { ecart: [288, 240], rayon: 120, couleur: [1, 0.88, 0.66], force: 0.75 },
    },
    ciel: [0.5, 0.46, 0.56, 0],
    // Le salon (rendu/casino.js) : le dehors d'une salle (le coin qui manque
    // d'un L, ceux d'une croix…) n'est plus du vide : la salle reste un
    // rectangle entre ses murs, et ce coin un salon où l'on n'entre pas,
    // derrière des poteaux dorés et un cordon de velours (`poteaux` : un
    // tous les `ecart` px, `hauteur` px, le cordon qui pend de `affaisse`
    // px). Son tapis : un treillis prune de `losange` px. Des tables de
    // jeu du pack (`tables`) tous les `ecart` [x, y] px là où elles tiennent,
    // à `marge` px du bord ; une nappe de lumière sur chacune.
    salon: {
      actif: false, // (essayé le 07/12 : les salles en L restent des L)
      losange: 32,
      sol: { clair: '#4a2a55', sombre: '#3e2347', trait: '#2e1a36', point: '#a5664f' },
      poteaux: { ecart: 32, hauteur: 10, or: ['#fff1c1', '#f4d58d', '#b07a2c', '#5a3a14'], cordon: ['#e0566c', '#b3263a', '#5e1020'], affaisse: 3 },
      tables: { images: ['/sprites/casino/Tilesheet_Environment/Poker_Table.png', '/sprites/casino/Tilesheet_Environment/Craps_Table.png'], ecart: [92, 84], marge: 18 },
      lumiere: { rayon: 70, couleur: [1, 0.86, 0.62], force: 1.15 },
    },
  },
  // Ombres portées des sprites dans les rayons (rendu/dessin.js, shader de
  // rendu/lumiere.js) : la silhouette couchée au sol dans le sens de la
  // lumière (`longueur` : px d'ombre par px de hauteur), qui coupe le
  // faisceau de `force` (0 : pas d'ombres). Hors des rayons, rien.
  ombres: { longueur: 0.9, force: 0.85 },
  // La direction assumée (rendu/murs.js, rendu/dessin.js) : un contour noir
  // épais autour des murs (`contour.epaisseur` px) ; leur ombre portée sur
  // le sol, franche et tramée (`ombre` : le pied de chaque bloc balayé de
  // `balayage` px, un damier de `couleur` aux opacités `clair` / `fonce`) ;
  // les ombres des personnages, monstres, cartons pareilles (`sprites` :
  // couchées de `longueur` px par px de hauteur, lumière venant de `angle`°
  // hors des rayons). null pour s'en passer.
  trait: {
    contour: { epaisseur: 0, couleur: '#0a070d' }, // (essayé à 2 px : trop lourd)
    ombre: { balayage: [26, 32], couleur: '#0a070d', clair: 0.38, fonce: 0.62 },
    sprites: { angle: 52, longueur: 0.6, couleur: '#0a070d', clair: 0.38, fonce: 0.62 },
  },
  // Ambiance de chaque étage (rendu/lumiere.js ; le dernier vaut ensuite ;
  // pas dans la planque) :
  // - `rayons` : la lumière tombe en faisceaux parallèles depuis le haut et
  //   la gauche, sans source montrée : `angle` (degrés : sens de la lumière,
  //   90 = tout droit vers le bas), `ecart` px moyen entre deux faisceaux,
  //   `vitesse` de leur
  //   respiration ; ils s'estompent en avançant, un mur intérieur les coupe ;
  //   `assombrir` : la salle plus sombre hors des rayons et des lumières ;
  // - `nuages` : force des ombres de nuages (× lumiere.nuages.force) ;
  // - `brume` : de jour aussi (`force`, `couleur`, `echelle` px, `vitesse`) ;
  //   elle s'éclaire dans les rayons ; `mur` : plus épaisse le long des murs ;
  // - `poussieres` : `densite` = part des cases de 20 px qui en ont une ;
  // - `mono` : lavis, la scène tirée vers un dégradé `sombre` → `clair` ;
  // - `vignette` : à la place de post.vignette ; `flouBord` : les bords de
  //   l'écran flous (0 à 1).
  // Le vide vert néon (CONFIG.vide) est réservé à la planque : autour des
  // salles des étages, un fond sombre.
  ambiance: {
    // (le casino : rien, des aplats en plein jour ; juste un peu de vignette)
    casino: { nuages: 0, vignette: 0.4, flouBord: 0 },
    // (les Backrooms : ni rayons ni nuages ; une brume jaunâtre, un lavis moutarde)
    backrooms: {
      nuages: 0,
      brume: { force: 0.14, couleur: [0.92, 0.88, 0.6], echelle: 150, vitesse: [3, 1], mur: 0.7 },
      poussieres: { densite: 0.12, couleur: [1, 0.97, 0.82] },
      mono: { force: 0.32, sombre: [0.1, 0.08, 0.03], clair: [1, 0.96, 0.72] },
      vignette: 0.62,
      flouBord: 0.6,
    },
    etages: [
      {
        rayons: { force: 0.38, couleur: [1, 0.9, 0.6], angle: 58, ecart: 90, vitesse: 1, assombrir: 0.32 },
        nuages: 0.35,
        brume: { force: 0.16, couleur: [0.86, 0.84, 0.6], echelle: 130, vitesse: [5, 2], mur: 1 },
        poussieres: { densite: 0.38, couleur: [1, 0.95, 0.72] },
        mono: { force: 0.28, sombre: [0.07, 0.1, 0.07], clair: [1, 0.95, 0.74] },
        vignette: 0.5,
        flouBord: 0.7,
      },
      {
        rayons: { force: 0.4, couleur: [1, 0.76, 0.48], angle: 50, ecart: 94, vitesse: 1, assombrir: 0.36 },
        nuages: 0.3,
        brume: { force: 0.2, couleur: [0.9, 0.66, 0.44], echelle: 130, vitesse: [5, 2], mur: 1 },
        poussieres: { densite: 0.4, couleur: [1, 0.84, 0.6] },
        mono: { force: 0.34, sombre: [0.12, 0.06, 0.05], clair: [1, 0.86, 0.62] },
        vignette: 0.55,
        flouBord: 0.7,
      },
      {
        rayons: { force: 0.6, couleur: [0.6, 1, 0.82], angle: 64, ecart: 86, vitesse: 1.2, assombrir: 0.4 },
        nuages: 0.25,
        brume: { force: 0.24, couleur: [0.42, 0.8, 0.66], echelle: 120, vitesse: [6, 2.5], mur: 1 },
        poussieres: { densite: 0.42, couleur: [0.72, 1, 0.86] },
        mono: { force: 0.4, sombre: [0.02, 0.08, 0.07], clair: [0.72, 1, 0.86] },
        vignette: 0.6,
        flouBord: 0.7,
      },
      {
        rayons: { force: 0.6, couleur: [0.66, 0.74, 1], angle: 70, ecart: 82, vitesse: 1.4, assombrir: 0.42 },
        nuages: 0.2,
        brume: { force: 0.26, couleur: [0.44, 0.5, 0.86], echelle: 110, vitesse: [7, 3], mur: 1 },
        poussieres: { densite: 0.42, couleur: [0.78, 0.84, 1] },
        mono: { force: 0.4, sombre: [0.03, 0.03, 0.1], clair: [0.78, 0.84, 1] },
        vignette: 0.62,
        flouBord: 0.7,
      },
    ],
  },
  // `bloom` : ce qui brille déborde en lueur douce (`blanc` : part du blanc
  // ignorée, le héros et les jetons sont blancs). `etalonnage` : contraste en
  // S, vibrance, ombres refroidies / lumières réchauffées. `vignette` : coins.
  post: {
    bloom: { seuil: 0.78, genou: 0.22, etalement: 1.6, passes: 2, force: 0.55, nuit: 0.95, blanc: 0.85 },
    etalonnage: { contraste: 0.22, contrasteNuit: 0.5, vibrance: 0.18, ombres: [-0.012, 0.0, 0.035], lumieres: [0.035, 0.015, -0.025] },
    vignette: 0.28,
  },

  // Murs : gabarit de salle du pack « Resurrected RPG » (Immunity), découpé
  // par scripts/extraire-murs-effets.py → /sprites/murs/salle.png (193 × 147).
  // Tranches, en pixels du gabarit : `cotes` = largeur des côtés gauche et
  // droit ; `interieur` = colonnes [début, fin[ répétées en largeur ;
  // `bandes` = lignes empilées pour le mur du haut (la 1re commence par le
  // dessus du mur, haut de `dessus` px) ; `longCote` = lignes répétées le
  // long des côtés ; `bas` = le rebord du bas.
  // Bandes du gabarit : 0-16 dessus, 16-32 tranche du dessus, 32-48 corniche,
  // 48-80 bande lisse, 80-129 briques moussues et herbe.
  // Mur complet (plus haut) : bandes [[0, 129]].
  murs: {
    image: '/sprites/murs/salle.png',
    cotes: [16, 16],
    interieur: [16, 176],
    bandes: MURS_BANDES,
    // La ruine : murs taillés dans la pierre des dalles (rendu/murs.js,
    // habillerDePierre) — `briques` / `dessus` : tailles (px) passées au
    // générateur des dalles ; `face` : clarté de la face en haut → en bas ;
    // `clarteDessus` : le dessus des murs, au soleil
    pierre: {
      briques: { hauteurs: [8], largeurs: [12, 14, 16, 18, 20], trous: 0, fissures: 0.12 },
      dessus: { hauteurs: [16], largeurs: [16, 20, 24, 28, 32], trous: 0, fissures: 0.2 },
      face: [1, 0.84],
      clarteDessus: 1.06,
    },
    // Couleurs du gabarit repeintes dans la pierre des dalles du sol
    // (CONFIG.sol.dalles) : le même matériau partout
    teintes: { '#bdb18a': '#b5a585', '#b49f7d': '#a8977a', '#9d8770': '#958169', '#856555': '#6b584a', '#633634': '#4a3a35', '#4d2021': '#3a2d2a', '#482413': '#3a2d2a' },
    dessus: 16,
    longCote: [48, 128],
    bas: [129, 147],
    // Détails des murs (rendu/murs-details.js), semés par la graine de la
    // salle : `eboulements` (le haut du mur effondré par endroits : largeur,
    // profondeur en px, une place tous les `ecart` px, `part` en ont un),
    // briques manquantes ou d'une autre
    // teinte, fissures, coulures, lierre qui pend. Les nombres « par px »
    // sont rapportés à la longueur du mur.
    details: {
      dehors: '#0f0c12',
      eboulements: { ecart: 80, part: 0.45, largeur: [14, 40], profondeur: [8, 28], tons: ['#b5a585', '#cfc09c', '#4a3a35'] },
      manquantes: 0.02,
      teintes: 0.05,
      fissures: 0.012,
      coulures: 0.012,
      lierre: { ecart: 46, part: 0.5, longueur: [6, 40], tons: ['#3b5236', '#5a7b50', '#768f5d', '#93a86f'] },
      porte: 30,
    },
  },
};
