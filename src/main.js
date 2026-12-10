// Point d'entrée : charge les images, crée la salle, fait tourner la boucle.
// La toile du jeu fait environ CONFIG.ecran.hauteur pixels de haut et est
// agrandie d'un nombre entier de fois (pixels nets, jamais flous).

import { policeParDefaut, enAscii, chargerPolices } from './rendu/texte.js';
import { CONFIG } from './config.js';
import { creerEntrees } from './entrees.js';
import { creerSon } from './son.js';
import { creerMonde, majMonde } from './jeu/monde.js';
import { creerRendu } from './rendu/dessin.js';
import { creerPause } from './rendu/pause.js';
import { creerEcranTouches } from './rendu/ecran-touches.js';
import { creerClavier, etiquetteTouche } from './rendu/clavier.js';
import { dessinerCurseur } from './rendu/curseur.js';
import { creerRenduDe } from './rendu/de.js';
import { creerDe, lancerDe, lancerDestin, majDe, appliquerFace } from './jeu/de.js';
import { entrerSalle, appliquerDestin, OPPOSE, peutVoyager } from './jeu/etage.js';
import { dessinerCarte } from './rendu/carte.js';
import { suite, interagir, changerPresentoir, defilant } from './jeu/planque.js';
import { actionOrdi, ordiIci } from './jeu/ordi.js';
import { preparerPiece } from './jeu/piece.js';
import { creerTouches, ACTIONS, RESERVEES, nomTouche } from './touches.js';
import { remplacerCouleurs, retaillerCases, contourCases, silhouette } from './rendu/teinte.js';
import { ouvrirMallette, actionMallette, tournerTenu, utiliserMallette, jeterMallette, fermerMallette, retirerAccessoire, rangerDuSol, soinRapide } from './jeu/mallette.js';
import { changerArme } from './jeu/arme.js';
import { majParticules } from './jeu/particules.js';
import { creerRenduMallette } from './rendu/mallette.js';
import { creerRenduDebug } from './rendu/debug.js';
import { creerDecorBackrooms } from './rendu/backrooms.js';
import { creerDecorCasino } from './rendu/casino.js';
import { accepterMise, peutMiser } from './jeu/mise.js';
import { creerSoins3D } from './rendu/soins3d.js';
import { IMAGES_SOINS } from './rendu/objets.js';
import { contexte, pourChaque, ajouterJoueur, retirerJoueur } from './jeu/joueurs.js';
import { heberger, rejoindre, codeAuHasard } from './reseau/session.js';
import { serialiser, appliquerEtat, MARQUE } from './reseau/etat.js';
import { creerInvite, etatRecu, avancerInvite } from './reseau/invite.js';
import { ONGLETS as ONGLETS_DEBUG } from './jeu/debug.js';
import { creerIntro, majIntro, toucheIntro, PORTE } from './jeu/intro.js';
import { creerRenduBriefing } from './rendu/briefing.js';
import { creerRenduBilan } from './rendu/bilan.js';
import { creerOrdi } from './rendu/ordi.js';
import { planchesTenues } from './rendu/skins.js';
import { creerMusique } from './musique.js';
import { creerDossierMusique } from './dossierMusique.js';
import { PISTES } from './pistes.js'; // (sans les musiques en ligne : vite.config.js)

policeParDefaut(CONFIG.interface.police); // police MGS1 partout (rendu/texte.js)

const toile = document.getElementById('jeu');
// Le menu pause a sa toile à lui, par-dessus le jeu : sa taille ne dépend que
// de la fenêtre (CONFIG.pause.ecran), pas du zoom du jeu
const toileMenu = document.getElementById('menu');
let echelleMenu = 1;
const aide = document.getElementById('aide');

const RACINE = import.meta.env.BASE_URL.replace(/\/$/, '');

function charger(url) {
  return new Promise((ok, ko) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => ko(new Error(`Image introuvable : ${url}`));
    i.src = RACINE + url;
  });
}

function chargerJson(url) {
  return fetch(RACINE + url).then((r) => r.json());
}

const IMAGES = {
  repos: '/sprites/dicehead/Player_Idle.png',
  marche: '/sprites/dicehead/Player_Movement.png',
  roulade: '/sprites/dicehead/Player_Dodge_Roll.png',
  ombre: '/sprites/heros/ombre.png',
  sol: CONFIG.sol.tuiles,
  touchesSombre: '/sprites/touches/sombre.png',
  touchesClair: '/sprites/touches/clair.png',
  touchesPolice: '/sprites/touches/police.png',
  murs: CONFIG.murs.image,
  cartes: '/sprites/cartes/cartes.png', // (atouts : rendu/atouts.js)
  lame: '/sprites/effets/lame.png', // (le coup de couteau : rendu/tirs.js)
};

// Zoom : l'agrandissement entier le plus proche de CONFIG.ecran.hauteur, ou
// celui choisi avec + et − (gardé dans ce navigateur ; 0 = automatique).
const CLE_ZOOM = 'roguelike-salles-zoom';
let zoomChoisi = Number(localStorage.getItem(CLE_ZOOM)) || 0;
let echelle = 1;

function ajuster() {
  const dpr = window.devicePixelRatio || 1;
  const lw = window.innerWidth * dpr;
  const lh = window.innerHeight * dpr;
  const auto = Math.max(1, Math.round(lh / CONFIG.ecran.hauteur));
  echelle = zoomChoisi ? Math.max(1, Math.min(zoomChoisi, Math.floor(lh / 120))) : auto;
  toile.width = Math.ceil(lw / echelle);
  toile.height = Math.ceil(lh / echelle);
  toile.style.width = `${(toile.width * echelle) / dpr}px`;
  toile.style.height = `${(toile.height * echelle) / dpr}px`;
  echelleMenu = Math.max(1, Math.floor(lh / CONFIG.pause.ecran));
  toileMenu.width = Math.ceil(lw / echelleMenu);
  toileMenu.height = Math.ceil(lh / echelleMenu);
  toileMenu.style.width = `${(toileMenu.width * echelleMenu) / dpr}px`;
  toileMenu.style.height = `${(toileMenu.height * echelleMenu) / dpr}px`;
  document.documentElement.style.setProperty('--px', `${echelle / dpr}px`); // un pixel du jeu, en px CSS (aide en police MGS1)
}

async function demarrer() {
  ajuster();
  window.addEventListener('resize', ajuster);
  const [paires] = await Promise.all([Promise.all(Object.entries(IMAGES).map(async ([nom, url]) => [nom, await charger(url)])), chargerPolices(RACINE), document.fonts.load('16px "MGS1 HUD"').catch(() => null)]); // (la police MGS1 HUD sert encore à l'aide, en HTML)
  const img = Object.fromEntries(paires);
  // (les tenues du héros, faites d'après ses planches : rendu/skins.js)
  img.tenues = planchesTenues(img, CONFIG.joueur);
  // (les murs dans la pierre des dalles du sol : CONFIG.murs.teintes)
  img.murs = remplacerCouleurs(img.murs, Object.keys(CONFIG.murs.teintes), Object.values(CONFIG.murs.teintes));
  // Armes : mains et contours aux couleurs du héros, réduites, liseré blanc
  const G = CONFIG.maniement;
  const de = Object.keys(G.couleurs);
  const vers = Object.values(G.couleurs);
  img.effets = Object.fromEntries(await Promise.all(Object.entries(CONFIG.effets).map(async ([k, E]) => [k, await charger(E.image)])));
  // Icônes sans les mains (mallette, panneau, armes au sol) : bord d'un pixel
  // pour le liseré blanc
  img.icones = await Promise.all(
    CONFIG.armes.map(async (A) => {
      if (!A.icone) return null;
      const im = remplacerCouleurs(await charger(A.icone), de, vers);
      const c = document.createElement('canvas');
      c.width = im.width + 2;
      c.height = im.height + 2;
      c.getContext('2d').drawImage(im, 1, 1);
      return contourCases(c, [c.width, c.height], G.contour);
    }),
  );
  img.armes = await Promise.all(
    CONFIG.armes.map(async (A) => {
      let im = remplacerCouleurs(await charger(A.image), de, vers);
      im = retaillerCases(im, A.case, A.pivot, A.taille ?? 1);
      return contourCases(im, A.case, G.contour);
    }),
  );

  // Cible (le mannequin de tir) : ses images (à partir de `debut`), chacune
  // dans une case un peu plus grande, cernée de noir puis de blanc. Une
  // version par largeur de CONFIG.mannequin.tours (resserrée : il est tourné
  // de trois quarts), avec sa silhouette blanche (flash quand il est touché)
  // et noire (son ombre portée). img.mannequin[nom][i], nom + 'Flash', + 'Ombre'.
  const C = CONFIG.mannequin;
  img.mannequin = {};
  for (const [nom, P] of Object.entries(C.planches)) {
    const source = await charger(P.image);
    const [sl, sh] = C.source;
    const [cl, ch] = C.case;
    for (const suffixe of ['', 'Flash', 'Ombre']) img.mannequin[nom + suffixe] = [];
    for (const k of C.tours) {
      const c = document.createElement('canvas');
      c.width = cl * P.images;
      c.height = ch;
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = false;
      const l = Math.round(sl * k);
      for (let f = 0; f < P.images; f++) g.drawImage(source, ((P.debut ?? 0) + f) * sl, 0, sl, sh, f * cl + Math.round((cl - l) / 2), (ch - sh) / 2, l, sh);
      let im = c;
      for (const couleur of [C.contour].flat()) im = contourCases(im, C.case, couleur);
      img.mannequin[nom].push(im);
      img.mannequin[nom + 'Flash'].push(silhouette(im, '#ffffff'));
      img.mannequin[nom + 'Ombre'].push(silhouette(c, '#0a070d'));
    }
  }

  // Contour d'un pixel autour de chaque image d'une planche (les ennemis
  // de Moutons de poussière n'ont pas le liseré blanc du jeu), image par
  // image pour ne pas déborder sur la voisine
  function cerner(im, C, couleur) {
    const c = document.createElement('canvas');
    c.width = im.width;
    c.height = im.height;
    const g = c.getContext('2d');
    const s = silhouette(im, couleur);
    for (let f = 0; f * C < im.width; f++) {
      g.save();
      g.beginPath();
      g.rect(f * C, 0, C, im.height);
      g.clip();
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.drawImage(s, dx, dy);
      g.drawImage(im, 0, 0);
      g.restore();
    }
    return c;
  }

  // Ennemis (pack Dicehead) : leurs planches, et une silhouette blanche de
  // chacune (touchés, apparition, préavis de tir)
  img.ennemis = {};
  for (const [sorte, E] of Object.entries(CONFIG.ennemis)) {
    if (!E.planches) continue; // (réglages des élites)
    img.ennemis[sorte] = {};
    for (const [nom, P] of Object.entries(E.planches)) {
      let im = await charger(P.image);
      if (E.contour) im = cerner(im, E.case, E.contour);
      img.ennemis[sorte][nom] = im;
      img.ennemis[sorte][nom + 'Flash'] = silhouette(im, '#ffffff');
      img.ennemis[sorte][nom + 'Rouge'] = silhouette(im, CONFIG.ennemis.elite.couleur); // liseré des élites
    }
    // Bouclier du garde : à part, cerné de blanc comme lui (une marge d'un pixel autour)
    if (E.bouclier?.image) {
      const b = await charger(E.bouclier.image);
      const c = document.createElement('canvas');
      c.width = b.width + 2;
      c.height = b.height + 2;
      c.getContext('2d').drawImage(b, 1, 1);
      const im = E.contour ? cerner(c, c.width, E.contour) : c;
      img.ennemis[sorte].bouclier = im;
      img.ennemis[sorte].bouclierFlash = silhouette(im, '#ffffff');
    }
    // Armes des variantes (le soldat) : l'image, et sa silhouette blanche (contour)
    if (E.variantes) img.ennemis[sorte].armes = await Promise.all(E.variantes.map(async (V) => { const im = await charger(V.arme); return { im, blanc: silhouette(im, '#ffffff'), noir: silhouette(im, '#0a070d') }; }));
  }

  // Respiration du héros : de combien de pixels sa tête est descendue sur chaque
  // image de son repos (l'arme suit, cf. maniement.idle).
  {
    const R = CONFIG.joueur.planches.repos;
    const cl = CONFIG.joueur.case;
    const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    g.canvas.width = img.repos.width;
    g.canvas.height = img.repos.height;
    g.drawImage(img.repos, 0, 0);
    const hauts = [];
    for (let k = 0; k < R.images; k++) {
      const d = g.getImageData(k * cl, (R.lignes.face ?? 0) * cl, cl, cl).data;
      let y = 0;
      while (y < cl && ![...Array(cl).keys()].some((x) => d[(y * cl + x) * 4 + 3] > 0)) y++;
      hauts.push(y);
    }
    const min = Math.min(...hauts);
    img.respiration = hauts.map((h) => Math.min(1, h - min));
  }

  // Cartons en 3D (scripts/extraire-cartons.py) : modèles et texture
  img.cartons = { texture: await charger('/sprites/cartons/texture.png'), donnees: await chargerJson('/sprites/cartons/cartons.json') };
  img.cle = await charger('/sprites/cles/acier.png');
  // La table du croupier (jeu/croupier.js) : celle du pack de Mr. Dice
  img.tablePoker = await charger('/sprites/casino/Tilesheet_Environment/Poker_Table.png'); // (pack « Key Items 16x16 », itch.io)
  // Boîtes de munitions (scripts/extraire-munitions.py) : celles qui défilent sur la caisse, `toutes` pour la demi-caisse
  img.munitions = Object.fromEntries(await Promise.all([...CONFIG.munitions.boites, 'toutes'].map(async (c) => [c, await charger(`/sprites/munitions/${c}.png`)])));
  // Bureau de la planque (scripts/extraire-bureau.py) : meubles, murs, dalles
  {
    const D = CONFIG.planque.bureau;
    const dalles = { taille: D.dalle };
    for (const n of ['clean', 'worn', 'dirty', 'stained', 'cracked']) dalles[n] = await charger(`/sprites/bureau/sol-${n}.png`);
    img.bureau = { palette: await charger(`/sprites/bureau/${D.palette}.png`), donnees: await chargerJson('/sprites/bureau/bureau.json'), dalles };
  }
  // Boutique et meubles de la planque (scripts/extraire-boutique.py)
  img.boutique = { palette: await charger('/sprites/boutique/palette.png'), donnees: await chargerJson('/sprites/boutique/boutique.json') };
  // Ville en ruine (scripts/extraire-ruine.py) : obstacles, sols, murs, détritus
  {
    const R = '/sprites/ruine/';
    const planche = async (n) => ({ image: await charger(`${R}${n}.png`), rects: await chargerJson(`${R}${n}.json`) });
    const sols = {};
    for (const n of ['asphalte', 'beton', 'trottoir']) sols[n] = await charger(`${R}sol-${n}.png`);
    img.ruine = { atlas: await charger(`${R}atlas.png`), donnees: await chargerJson(`${R}modeles.json`), murs: await charger(`${R}murs.png`), sols, detritus: await planche('detritus') };
  }
  // Le mobilier du casino (« Modern Interiors » de LimeZu : scripts/extraire-interieurs.py).
  // Le pack n'est pas publié : sans son atlas, les salles restent sans meubles
  try {
    const D = '/sprites/interieurs/';
    img.interieurs = { atlas: await charger(`${D}atlas.png`), rects: await chargerJson(`${D}interieurs.json`) };
  } catch {
    img.interieurs = null;
    CONFIG.mobilier.actif = false;
    console.warn('Pas de mobilier : python3 scripts/extraire-interieurs.py (pack « Modern Interiors »)');
  }
  // Tour de bureaux (scripts/extraire-bureau3d.py) : meubles de Sketchfab, et
  // pour chaque service (CONFIG.archives…) ses murs et ses dalles
  {
    const B = '/sprites/bureau3d/';
    img.bureau3d = { atlas: await charger(`${B}atlas.png`), donnees: await chargerJson(`${B}modeles.json`), services: {} };
    for (const service of ['archives']) {
      const dalles = { taille: CONFIG.planque.bureau.dalle };
      for (const n of ['clean', 'worn', 'dirty', 'stained', 'cracked']) dalles[n] = await charger(`${B}sol-${service}-${n}.png`);
      img.bureau3d.services[service] = { murs: await charger(`${B}murs-${service}.png`), dalles };
    }
    // (la salle de pause : les dalles beiges de la planque)
    img.bureau3d.services.pause = { murs: await charger(`${B}murs-pause.png`), dalles: img.bureau.dalles };
    // (les Backrooms : peintes à la volée, rendu/backrooms.js)
    img.bureau3d.services.backrooms = creerDecorBackrooms(CONFIG);
    // (le casino : le tapis et le mur du pack de Mr. Dice, rendu/casino.js)
    img.bureau3d.services.casino = creerDecorCasino(CONFIG, await charger('/sprites/casino/Tilesheet_Environment/Tilesheet.png'), await Promise.all(CONFIG.casino.salon.tables.images.map(charger)));
  }
  // La planque dans la chambre de rêve (scripts/cuire-planque.mjs) : son
  // image, l'ordre de ses pixels, sa porte (rendu/piece.js), ses obstacles
  // (jeu/piece.js). Sans elle, le bureau.
  if (CONFIG.planque.piece?.actif) {
    try {
      const C = '/sprites/planque3d/';
      const donnees = await chargerJson(`${C}piece.json`);
      const [fond, tri, obstacles, ...portes] = await Promise.all(['piece', 'tri', 'obstacles', ...Array.from({ length: donnees.porte.n }, (_, k) => `porte-${k}`)].map((n) => charger(`${C}${n}.png`)));
      const c = document.createElement('canvas');
      c.width = obstacles.width;
      c.height = obstacles.height;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(obstacles, 0, 0);
      preparerPiece(donnees, g.getImageData(0, 0, c.width, c.height));
      // (la silhouette des meubles dont on se sert, pour les cerner : rendu/piece.js)
      const avecMasque = Object.entries(donnees.meubles).filter(([, M]) => M?.masque);
      const masques = Object.fromEntries(await Promise.all(avecMasque.map(async ([k]) => [k, await charger(`${C}masque-${k}.png`).catch(() => null)])));
      img.piece = { donnees, fond, tri, portes, masques };
    } catch (e) {
      console.warn('Chambre de la planque absente : le bureau', e);
    }
  }

  // Soins en 3D (scripts/extraire-soins-re.py) : au sol, et leurs icônes de
  // la mallette (rendues à la taille de leurs cases)
  {
    const donnees = await chargerJson('/sprites/soins/soins.json');
    const textures = Object.fromEntries(await Promise.all(Object.entries(donnees.modeles).map(async ([ref, M]) => [ref, await charger('/sprites/soins/' + M.texture)])));
    img.soins3d = creerSoins3D(donnees, textures);
    const C = CONFIG.mallette.case;
    for (const [ref, S] of Object.entries(CONFIG.soins)) if (img.soins3d.a(ref)) IMAGES_SOINS[ref] = img.soins3d.icone(ref, S.place[0] * C - 2, S.place[1] * C - 2);
  }

  const son = creerSon();
  const options = { debug: false, fps: 0, message: null };
  const graineAuHasard = () => ({ x: Math.floor(Math.random() * 4000) - 2000, y: Math.floor(Math.random() * 4000) - 2000 });
  const rendu = creerRendu(toile, CONFIG, img);
  const renduDe = creerRenduDe(toile, CONFIG.de, { vert: CONFIG.interface.vert });
  let etatDe = creerDe();
  // Dé de destin : même physique, couleurs à lui, pas d'interface
  const DESTIN = { ...CONFIG.de, couleurs: CONFIG.destin.couleurs };
  const renduDestin = creerRenduDe(toile, DESTIN, { hud: false });
  let etatDestin = creerDe(true);
  let transition = null; // { t, porte, faite } : fondu au noir entre deux salles
  // Mallette ouverte (jeu/mallette.js) : le jeu est figé tant qu'elle est là
  const renduMallette = creerRenduMallette(toile, CONFIG, rendu.iconeArme, (nom) => son[nom]?.());
  // L'écran de fin de partie : le bilan sur un vieil ordinateur (rendu/bilan.js)
  const renduBilan = creerRenduBilan(toile, CONFIG, img, (nom) => son[nom]?.());
  let mallette = null; // état E de la mallette ouverte (ou qui se referme)
  // L'ordinateur de la chambre (rendu/ordi.js) : le monde tourne pendant
  // qu'on y est assis ; ses actions passent par jeu/ordi.js (en ligne : l'hôte)
  const ordi = creerOrdi(toile, CONFIG, img, { iconeArme: rendu.iconeArme, imageArticle: rendu.imageArticle, nomArticle: rendu.nomArticle, atouts: rendu.atouts }, {
    agir(op) {
      if (!invite()) return actionOrdi(monde, op);
      reseau.envoyer({ action: 'ordi', op });
      return null;
    },
    jouer: (nom) => nom && son[nom]?.(),
  });
  // Menu de debug (F2, jeu/debug.js) : le jeu est figé tant qu'il est ouvert
  const renduDebug = creerRenduDebug(toile, CONFIG);
  let debug = null; // { onglet, choix, message }
  let carte = null; // carte de l'étage ouverte (voyage rapide) : { survol }
  let lignesDebug = [];
  let monde = creerMonde(CONFIG);
  // (en développement seulement : le monde, pour les tests dans la console)
  if (import.meta.env?.DEV) window.__monde = () => monde;
  if (import.meta.env?.DEV) window.__ordi = () => ordi;
  // Le joueur de cet ordinateur (jeu/joueurs.js) : le monde pointe sur lui
  // pour l'interface, la caméra, la mallette, le dé
  let idLocal = 0;
  const local = () => monde.joueurs.find((P) => P.id === idLocal) ?? monde.joueurs[0];
  // Nouvelle salle à l'écran ; sa graine (herbe, décor) part aussi en ligne
  const salleRendu = () => {
    monde.graine = graineAuHasard();
    rendu.nouvelleSalle(monde.graine, monde.salle.masque, monde.etage.planque, monde.salle.portes);
  };
  salleRendu();
  const cam = { x: monde.joueur.x, y: monde.joueur.y - 30 };
  // Caméra posée à l'écran : le héros arrondi + l'écart caméra − héros arrondi.
  // Arrondir les deux séparément faisait trembler le héros d'un pixel d'une
  // image à l'autre quand il va vite (roulade) ; ainsi il ne bouge à l'écran
  // que quand l'écart lui-même change d'un pixel.
  const vue = { x: Math.round(cam.x), y: Math.round(cam.y) };
  // L'entrée en jeu (jeu/intro.js) : la porte, la transmission
  // (rendu/briefing.js) ; null une fois finie. Pas en ligne.
  const renduBriefing = creerRenduBriefing(toile, CONFIG);
  // Le jukebox de la planque (src/musique.js) : chez chacun, pas en ligne
  const musique = creerMusique(CONFIG.musique, PISTES);
  // (ou le dossier de musiques choisi au jukebox : src/dossierMusique.js)
  const dossierMusique = creerDossierMusique();
  function chargerDossierMusique() {
    son.menu();
    dossierMusique.choisir((pistes) => {
      const titre = musique.charger(pistes);
      options.message = { texte: titre ? `${pistes.length} DISQUE${pistes.length > 1 ? 'S' : ''} : ${enAscii(titre)}` : 'AUCUNE MUSIQUE DANS CE DOSSIER', t: 3 };
    });
  }
  let intro = null;
  function lancerIntro(avecBriefing) {
    if (!CONFIG.intro.actif || reseau || new URLSearchParams(location.search).has('sansintro')) return null;
    const j = monde.joueur;
    j.x = PORTE.x;
    j.y = PORTE.seuil + CONFIG.intro.marche[2];
    j.cache = true;
    cam.x = PORTE.x;
    cam.y = PORTE.seuil + 4;
    return creerIntro(CONFIG, avecBriefing);
  }

  const changerZoom = (n) => {
    zoomChoisi = n;
    try {
      if (n) localStorage.setItem(CLE_ZOOM, String(n));
      else localStorage.removeItem(CLE_ZOOM);
    } catch {
      /* pas de stockage */
    }
    ajuster();
    options.message = { texte: `Zoom ×${echelle}${n ? '' : ' (auto)'} · ${toile.height} px de haut`, t: 1.6 };
  };

  // Touches configurables (écran TOUCHES du menu pause). Les noms affichés
  // suivent la disposition du clavier (AZERTY : KeyW s'affiche Z).
  const touches = creerTouches();
  const disposition = new Map();
  navigator.keyboard
    ?.getLayoutMap?.()
    .then((m) => {
      for (const [code, car] of m) if (!disposition.has(code)) disposition.set(code, car);
      majAide();
    })
    .catch(() => {});
  const infoTouches = await chargerJson('/sprites/touches/touches.json');
  const clavier = creerClavier({ sombre: img.touchesSombre, clair: img.touchesClair, police: img.touchesPolice }, infoTouches);
  const nomDe = (id) => touches.liaisons[id].filter(Boolean).map((c) => nomTouche(c, disposition)).join(' / ') || '—';
  function majAide() {
    const b = (t) => `<b>${t}</b>`;
    const dep = ['haut', 'gauche', 'bas', 'droite'].map((id) => nomTouche(touches.liaisons[id][0], disposition) || '?').join('');
    aide.innerHTML = enAscii(`${b(dep)} bouger · ${b(nomDe('tir'))} tirer · ${b(nomDe('roulade'))} roulade · ${b(nomDe('recharge'))} recharger · ${b(nomDe('de'))} lancer le dé · ${b(nomDe('mallette'))} mallette / ramasser / interagir · ${b(nomDe('soin'))} se soigner · ${b(nomDe('carte'))} carte (voyage rapide) · ${b('1-9')} / ${b('molette')} changer d'arme · ${b('+ −')} zoom · ${b('F1')} boîtes de collision · ${b('F2')} debug · ${b('Échap')} pause · ${b('H')} cacher l'aide`).replace(/<\/?B>/g, (t) => t.toLowerCase());
  }
  majAide();
  // Touche du dé, dessinée à côté du dé dans l'interface quand il est prêt
  // Touche d'une action écrite avec notre police (dé, prendre un objet)
  const cleDe = () => {
    const c = touches.liaisons.de.find(Boolean);
    return c ? etiquetteTouche(nomTouche(c, disposition), CONFIG.interface.vert, entrees.enfoncee(c)) : null;
  };
  const cleAction = (id) => {
    const c = touches.liaisons[id].find(Boolean);
    return c ? etiquetteTouche(nomTouche(c, disposition), CONFIG.interface.vert, entrees.enfoncee(c)) : null;
  };
  const cleMallette = () => cleAction('mallette');

  // ——— Partie en ligne (reseau/) ———
  // L'hôte fait tourner le monde pour tous et l'envoie ~30 fois par seconde ;
  // un invité n'affiche que l'état reçu, et envoie ses commandes et ses
  // actions (mallette, dé, meubles), que l'hôte fait pour lui.
  // En ligne, le monde ne se fige plus (pause, mallette, debug).
  let reseau = null; // session (reseau/session.js), ou null hors ligne
  const invite = () => !!reseau && !reseau.hote;
  const distants = new Map(); // (hôte) id → commandes reçues depuis la dernière image
  const aEnvoyer = []; // (hôte) événements depuis le dernier état préparé
  const attente = new Map(); // (hôte) id → { ev, sons, etage } : ce qu'il n'a pas encore reçu
  const LOCAUX = new Set(['dePret', 'deLance', 'deChoc', 'deResultat', 'destinResultat']); // (les dés de l'hôte : pas pour les autres)
  const ENVOI = 1 / 30;
  let tEnvoi = 0;
  let nEnvois = 0;
  let cleEnvoyee = '';
  let tailleEnvoi = 0; // (pour les tests)
  let inv = creerInvite(); // (invité) son héros calculé ici, le monde lissé (reseau/invite.js)
  let videeLocale = false; // (invité) jauge vidée en lançant le dé, en attendant que l'hôte le sache
  const visee = { x: 0, y: 0 }; // dernière visée du joueur local
  const cleSalle = () => `${monde.etage.numero}|${monde.etage.cle}|${monde.etage.planque}|${monde.graine}`;
  const repos = () => ({ dx: 0, dy: 0, cx: visee.x, cy: visee.y });
  const dire = (texte, t = 3) => (options.message = { texte, t });
  const texteReseau = () => {
    if (!reseau) return null;
    // (le ping de chacun, et s'il passe par un relais)
    const liaison = (i) => (i?.rtt != null ? ` ${i.rtt} MS${i.voie ? ' ' + i.voie : ''}` : '');
    if (reseau.hote && reseau.pret && !reseau.joignable()) return `CODE ${reseau.code} · RECONNEXION AU SERVEUR...`; // (les joueurs déjà là continuent)
    if (reseau.hote) return reseau.pret ? `EN LIGNE · CODE ${reseau.code} · ${reseau.joueurs()}/${CONFIG.coop.max} JOUEURS${reseau.ids().map((id) => ` · J${id + 1}${liaison(reseau.info(id))}`).join('')}` : 'OUVERTURE DE LA PARTIE...';
    if (idLocal) return `EN LIGNE · PARTIE ${reseau.code} · J${idLocal + 1}${liaison(reseau.info())}`;
    const ETAPES = { serveur: 'CONNEXION AU SERVEUR', recherche: `RECHERCHE DE LA PARTIE ${reseau.code}`, liaison: "LIAISON AVEC L'HOTE", accueil: "ATTENTE DE L'HOTE" };
    return `${ETAPES[reseau.info().etape] ?? 'CONNEXION A LA PARTIE ' + reseau.code}...`;
  };
  function quitterReseau(texte) {
    const R = reseau;
    reseau = null;
    R?.fermer();
    if (R?.hote) {
      for (const id of distants.keys()) retirerJoueur(monde, id);
      distants.clear();
    } else if (R) {
      idLocal = 0;
      recommencer();
    }
    if (texte) dire(texte, 4);
  }
  function hebergerPartie() {
    if (reseau) quitterReseau(null); // (on quitte la partie en cours)
    const R = heberger(codeAuHasard(), CONFIG.coop.max, {
      pret: () => {
        R.pret = true;
        dire(`PARTIE OUVERTE · CODE ${R.code}`, 5);
      },
      arrivee: (id) => {
        if (reseau !== R) return;
        ajouterJoueur(monde, id, `J${id + 1}`);
        attente.set(id, { ev: [], sons: [], etage: true }); // (il lui faut tout l'étage)
        dire(`J${id + 1} A REJOINT LA PARTIE`);
        son.valider();
      },
      depart: (id) => {
        if (reseau !== R) return;
        retirerJoueur(monde, id);
        distants.delete(id);
        attente.delete(id);
        dire(`J${id + 1} EST PARTI`);
      },
      message: (id, o) => reseau === R && messageHote(id, o),
      erreur: (t) => reseau === R && quitterReseau(t),
    });
    reseau = R;
  }
  function rejoindrePartie(code) {
    code = String(code).trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(code)) return dire('LE CODE FAIT 4 LETTRES');
    if (reseau) quitterReseau(null); // (on quitte la partie en cours)
    const R = rejoindre(code, {
      bienvenue: (id) => {
        if (reseau !== R || idLocal) return; // (l'hôte peut la redire)
        idLocal = id;
        inv = creerInvite();
        mallette = null;
        debug = null;
        renduMallette.effacer();
        if (pause.etat.ouverte) pause.fermer();
        dire(`PARTIE ${code} REJOINTE`);
        son.valider();
      },
      etat: (texte) => reseau === R && idLocal && recevoirEtat(texte),
      refus: (t) => reseau === R && quitterReseau(t),
      perdu: () => reseau === R && quitterReseau("L'HOTE A FERME LA PARTIE"),
      erreur: (t) => reseau === R && quitterReseau(t),
    });
    reseau = R;
    // (la session retente puis abandonne d'elle-même ; ceci n'est qu'un filet)
    setTimeout(() => {
      if (reseau === R && !idLocal) quitterReseau("PAS DE REPONSE DE L'HOTE : REESSAIE");
    }, 60000);
  }

  // (hôte) Commandes de tous les joueurs pour cette image. Les appuis reçus
  // depuis la dernière image comptent une fois, puis s'effacent.
  function commandesDe(c) {
    const C = {};
    if (c) C[idLocal] = c;
    for (const [id, D] of distants) {
      C[id] = { ...D };
      const P = monde.joueurs.find((Q) => Q.id === id);
      if (P) P.ack = D.seq; // (sa dernière commande jouée, renvoyée avec l'état)
      D.roulade = D.tirAppui = D.recharger = D.couteau = false;
      D.arme = -1;
      D.armeSuivante = 0;
    }
    return C;
  }
  const signe = (v) => Math.sign(Number(v) || 0);
  const nombreOu = (v, d) => (Number.isFinite(v) ? v : d);

  // (hôte) Un message d'un invité
  function messageHote(id, o) {
    const P = monde.joueurs.find((Q) => Q.id === id);
    if (!P || !o) return;
    if (o.c) {
      const c = o.c;
      const n = { dx: signe(c.dx), dy: signe(c.dy), cx: nombreOu(c.cx, P.joueur.x + 1), cy: nombreOu(c.cy, P.joueur.y - 11), roulade: !!c.roulade, tirAppui: !!c.tirAppui, tirMaintenu: !!c.tirMaintenu, recharger: !!c.recharger, couteau: !!c.couteau, arme: Number.isInteger(c.arme) ? c.arme : -1, armeSuivante: signe(c.armeSuivante) };
      const D = distants.get(id);
      if (D) {
        n.roulade ||= D.roulade;
        n.tirAppui ||= D.tirAppui;
        n.recharger ||= D.recharger;
        n.couteau ||= D.couteau;
        if (n.arme < 0) n.arme = D.arme;
        n.armeSuivante ||= D.armeSuivante;
      }
      n.seq = Number.isInteger(c.seq) ? c.seq : 0; // (son numéro : reseau/invite.js)
      n.lent = Math.max(CONFIG.de.ralenti, Math.min(1, Number(c.lent) || 1)); // (son dé ralentit le monde, comme celui de l'hôte)
      distants.set(id, n);
      return;
    }
    P.sons ??= [];
    pourChaque(
      monde,
      () => {
        const libre = !monde.perdu && !monde.victoire && !transition && !monde.descente && !monde.chute && !P.aTerre;
        switch (o.action) {
          case 'miser': // (la mise proposée en début de combat : jeu/mise.js)
            if (libre) {
              const nom = accepterMise(monde);
              if (nom) P.sons.push(nom);
            }
            break;
          case 'interagir':
            if (libre && monde.interactif) {
              const nom = interagir(monde);
              if (nom) P.sons.push(nom);
            }
            break;
          case 'presentoir':
            if (libre && defilant(monde.interactif)) changerPresentoir(monde, signe(o.sens));
            break;
          case 'ordi': // (l'ordinateur de la chambre : jeu/ordi.js)
            if (o.op && typeof o.op === 'object' && (libre || o.op.app === 'quitter')) {
              const nom = actionOrdi(monde, o.op);
              if (nom) P.sons.push(nom);
            }
            break;
          case 'prendre': // (l'objet à portée : rangé tout seul, sinon dans la mallette ouverte)
            if (libre && monde.aPortee && !monde.salle.demande && !P.E) {
              const nom = rangerDuSol(monde, monde.aPortee);
              if (nom) P.sons.push(nom);
              else P.E = ouvrirMallette(monde, monde.aPortee);
            }
            break;
          case 'voyage': // (la carte de l'invité : tout le groupe se téléporte)
            if (libre && typeof o.cle === 'string' && peutVoyager(monde, o.cle)) monde.voyage = o.cle;
            break;
          case 'soin':
            if (libre) P.sons.push(soinRapide(monde));
            break;
          case 'deLance':
            if (monde.charge >= CONFIG.de.charge) monde.charge = 0;
            break;
          case 'de':
            if (Number.isInteger(o.face) && o.face >= 1 && o.face <= CONFIG.de.faces.length) appliquerFace(monde, CONFIG.de, o.face);
            break;
          case 'mallette':
            malletteDistante(P, o, libre);
            break;
        }
      },
      [P],
    );
  }
  // (hôte) La mallette d'un invité (P.E), au même endroit que la sienne
  function malletteDistante(P, o, libre) {
    if (o.op === 'ouvrir') {
      if (!P.E && libre && !monde.salle.demande) P.E = ouvrirMallette(monde, monde.aPortee);
      return;
    }
    const E = P.E;
    if (!E) return;
    const mal = monde.mallette;
    if (Array.isArray(o.curseur)) E.curseur = [Math.max(0, Math.min(mal.l - 1, o.curseur[0] | 0)), Math.max(0, Math.min(mal.h - 1, o.curseur[1] | 0))];
    E.dehors = !!o.dehors;
    E.neutre = !!o.neutre;
    if (o.op === 'fermer') {
      if (fermerMallette(monde, E)) P.E = null;
      else P.sons.push('vide');
      return;
    }
    const nom = faireMallette(monde, E, o.op);
    if (nom) P.sons.push(nom);
  }
  // (hôte) L'état du monde, aux invités
  function envoyerEtat(dt) {
    tEnvoi += dt;
    if (tEnvoi < ENVOI * 0.9) return;
    tEnvoi = 0;
    const ev = aEnvoyer.splice(0);
    if (!reseau.pret) return;
    const cle = cleSalle();
    const etage = cle !== cleEnvoyee || ++nEnvois % 30 === 0; // (l'étage entier, pour la minimap)
    cleEnvoyee = cle;
    const textes = {}; // (l'état, avec ou sans l'étage, préparé une fois pour tous)
    for (const id of reseau.ids()) {
      // Ce qu'il n'a pas reçu s'accumule (sons, dé de destin…) jusqu'à
      // ce que sa connexion puisse prendre un nouvel état
      const A = attente.get(id) ?? { ev: [], sons: [], etage: true };
      attente.set(id, A);
      A.ev.push(...ev);
      if (A.ev.length > 300) A.ev.splice(0, A.ev.length - 300);
      if (etage) A.etage = true;
      const P = monde.joueurs.find((Q) => Q.id === id);
      if (P?.sons?.length) A.sons.push(...P.sons.splice(0));
      if (!reseau.peutEnvoyer(id)) continue;
      const k = A.etage ? 'avec' : 'sans';
      textes[k] ??= serialiser(monde, A.etage);
      const texte = textes[k].replace(MARQUE, () => `"envoi":${JSON.stringify({ evenements: A.ev, sons: A.sons })}`);
      A.ev = [];
      A.sons = [];
      A.etage = false;
      tailleEnvoi = [texte.length, reseau.taille()];
      reseau.envoyer(texte, id);
    }
  }
  // (invité) L'état reçu de l'hôte
  function recevoirEtat(texte) {
    const avant = cleSalle();
    const r = appliquerEtat(monde, texte, idLocal);
    const change = cleSalle() !== avant;
    etatRecu(inv, monde, change);
    if (change) {
      rendu.nouvelleSalle(monde.graine, monde.salle.masque, monde.etage.planque, monde.salle.portes);
      cam.x = monde.joueur.x;
      cam.y = monde.joueur.y - 12;
      transition = { t: CONFIG.transition.sortie, porte: null, faite: true }; // (le fondu de l'arrivée)
    }
    for (const e of r.evenements) {
      son[(e.type === 'tir' && e.son) || SONS[e.type]]?.(e);
      // Le dé de destin de l'hôte : rejoué ici, même course et même face
      if (e.type === 'destin') {
        etatDestin.lancer = null;
        const faces = e.genre === 'portes' ? CONFIG.destin.portes : CONFIG.destin.difficulte;
        if (lancerDestin(etatDestin, DESTIN, toile.width, toile.height, faces, e.genre, JSON.parse(e.tir))) son.deLance?.();
      }
    }
    for (const nom of r.sons) jouer(nom);
    if (videeLocale) {
      if (monde.charge >= CONFIG.de.charge) monde.charge = 0;
      else videeLocale = false;
    }
    // Sa mallette : celle que tient l'hôte, avec le curseur d'ici
    const E = mallette;
    if (!E && r.E) {
      // Ouverte par l'hôte (l'objet ramassé n'y tenait pas tout seul)
      mallette = { ...r.E };
      renduMallette.ouvrir();
      sourisPause.x = sourisPause.y = -1;
    } else if (E && !E.ferme) {
      if (r.E) mallette = { ...r.E, curseur: E.attente ? r.E.curseur : E.curseur, dehors: E.dehors, neutre: E.neutre, message: r.E.message ?? E.message };
      else if (!E.attente || performance.now() - E.attente > 1500) {
        E.ferme = true;
        renduMallette.fermer();
        jouer('malletteFerme');
      }
    }
  }

  // Le monde avance d'une image (hôte ou hors ligne : majMonde ; invité :
  // envoie ses commandes). c : commandes du joueur local, null s'il ne joue
  // pas (menu ouvert). Joue les sons des événements, les envoie aux invités.
  function avancer(dt, c, lent = 1) {
    if (invite()) {
      // Commandes numérotées : envoyées, et jouées tout de suite ici
      const cc = { ...(c ?? repos()), seq: ++inv.seq };
      if (idLocal) reseau.envoyer({ c: { ...cc, lent } });
      avancerInvite(inv, monde, dt, cc, Math.min(lent, monde.lent ?? 1));
      if (transition) transition.t += dt;
    } else {
      // Porte franchie : fondu au noir, salle suivante, fondu
      if (monde.sortie && !transition) transition = { t: 0, porte: monde.sortie, faite: false };
      if (monde.changerEtage && !transition) transition = { t: 0, porte: null, faite: false };
      if (monde.voyage && !transition) transition = { t: 0, porte: null, voyage: monde.voyage, faite: false };
      if (transition) {
        transition.t += dt;
        if (!transition.faite && transition.t >= CONFIG.transition.sortie) {
          const p = transition.porte;
          if (p) entrerSalle(monde, p.vers, OPPOSE[p.cote]);
          else if (transition.voyage) {
            // Voyage rapide (carte) : tout le groupe, au milieu de la salle
            monde.voyage = null;
            if (peutVoyager(monde, transition.voyage)) entrerSalle(monde, transition.voyage, null, true);
            son.remonte?.();
          } else suite(monde); // trappe : planque → étage, boss → planque
          salleRendu();
          cam.x = monde.joueur.x;
          cam.y = monde.joueur.y - 12;
          transition.faite = true;
        }
      }
      // (le dé d'un joueur ralentit le monde de tous)
      for (const D of distants.values()) lent = Math.min(lent, D.lent ?? 1);
      monde.lentApplique = lent;
      if (!transition || transition.faite) majMonde(monde, dt * lent, commandesDe(c));
    }
    for (const e of monde.evenements) {
      son[(e.type === 'tir' && e.son) || SONS[e.type]]?.(e);
      if (e.type === 'destinResultat' && !invite()) appliquerDestin(monde, e.genre, e.face);
      if (reseau?.hote && !LOCAUX.has(e.type)) aEnvoyer.push(e);
    }
    monde.evenements.length = 0;
    if (reseau?.hote) envoyerEtat(dt);
  }

  // Menu pause (Échap) : le jeu est figé tant qu'il est affiché (hors ligne).
  const pause = creerPause(toileMenu, { ...CONFIG.pause, vert: CONFIG.interface.vert });
  const ecranTouches = creerEcranTouches(toileMenu, { ...CONFIG.pause, vert: CONFIG.interface.vert }, clavier);
  // La souris (en pixels du jeu) en pixels du menu
  const versMenu = (x, y) => ({ x: (x * toileMenu.width) / toile.width, y: (y * toileMenu.height) / toile.height });
  let menuSale = false; // (le menu est dessiné : l'effacer quand il est parti)
  const plein = () => !!document.fullscreenElement;
  const optionsPause = () => {
    const L = [['reprendre', 'REPRENDRE']];
    if (!invite()) L.push(['recommencer', 'RECOMMENCER']);
    L.push(['son', `SON : ${son.estMuet() ? 'NON' : 'OUI'}`], ['musique', `MUSIQUE : ${musique.coupee() ? 'NON' : 'OUI'}`], ['touches', 'TOUCHES'], ['plein', `PLEIN ÉCRAN : ${plein() ? 'OUI' : 'NON'}`]);
    // (déjà en ligne : on peut quand même passer à une autre partie)
    if (!reseau) L.push(['heberger', 'HEBERGER EN LIGNE'], ['rejoindre', 'REJOINDRE EN LIGNE']);
    else if (reseau.hote) L.push(['quitter', 'FERMER LA PARTIE EN LIGNE'], ['rejoindre', 'REJOINDRE UNE AUTRE PARTIE']);
    else L.push(['quitter', 'QUITTER LA PARTIE'], ['heberger', 'HEBERGER UNE PARTIE']);
    return L;
  };
  const libellesPause = () => {
    const L = optionsPause().map((o) => o[1]);
    // (la liste change en passant en ligne : le choix reste dedans)
    const E = pause.etat;
    if (E.choix >= L.length) E.choix = E.defile = L.length - 1;
    return L;
  };
  const recommencer = () => {
    monde = creerMonde(CONFIG);
    salleRendu();
    etatDe = creerDe();
    etatDestin = creerDe(true);
    transition = null;
    mallette = null;
    debug = null;
    renduMallette.effacer();
    cam.x = monde.joueur.x;
    cam.y = monde.joueur.y - 30;
    intro = lancerIntro(false);
    // (en ligne : les invités restent, avec un héros neuf)
    if (reseau?.hote) for (const id of distants.keys()) ajouterJoueur(monde, id, `J${id + 1}`);
    cleEnvoyee = '';
    videeLocale = false;
  };
  function validerPause() {
    son.valider();
    switch (optionsPause()[pause.etat.choix]?.[0]) {
      case 'reprendre':
        pause.fermer();
        break;
      case 'recommencer':
        recommencer();
        pause.fermer();
        break;
      case 'son':
        son.basculer();
        son.valider();
        break;
      case 'musique':
        musique.basculer();
        break;
      case 'touches':
        ecranTouches.ouvrir();
        break;
      case 'plein':
        if (plein()) document.exitFullscreen?.();
        else document.documentElement.requestFullscreen?.().catch(() => {});
        break;
      case 'heberger':
        hebergerPartie();
        pause.etat.choix = 0;
        pause.fermer();
        break;
      case 'rejoindre': {
        const code = window.prompt('Code de la partie (4 lettres) :');
        if (code) {
          rejoindrePartie(code);
          pause.etat.choix = 0;
          pause.fermer();
        }
        break;
      }
      case 'quitter':
        quitterReseau(null);
        pause.etat.choix = 0;
        break;
    }
  }
  function choisirPause(n) {
    if (pause.deplacer(n, libellesPause())) son.menu();
  }
  window.addEventListener('blur', () => {
    // (pas pendant le choix d'un dossier de musiques au jukebox)
    if (!pause.etat.ouverte && !mallette && !ordi.ouvert() && !dossierMusique.ouvert()) pause.ouvrir();
  });

  // Mallette : clavier et souris pendant qu'elle est ouverte
  const jouer = (nom) => nom && son[nom]?.();
  function suivreSouris() {
    const E = mallette;
    const v = renduMallette.survol(monde, entrees.souris.x, entrees.souris.y);
    E.dehors = v.dehors;
    E.neutre = v.neutre;
    if (!v.dehors && !v.neutre) E.curseur = [v.cx, v.cy];
  }
  // Une action dans la mallette E (rend le nom de son son)
  function faireMallette(m, E, op) {
    switch (op) {
      case 'action':
        return actionMallette(m, E);
      case 'tourner':
        return tournerTenu(m, E);
      case 'utiliser':
        return utiliserMallette(m, E, (mm, ref) => changerArme(mm, mm.arme, ref));
      case 'retirer':
        return retirerAccessoire(m, E);
      case 'jeter':
        return jeterMallette(m, E);
    }
    return null;
  }
  // (invité : c'est l'hôte qui la fait, avec notre curseur ; le son revient avec l'état)
  function opMallette(op) {
    const E = mallette;
    if (invite()) reseau.envoyer({ action: 'mallette', op, curseur: E.curseur, dehors: !!E.dehors, neutre: !!E.neutre });
    else jouer(faireMallette(monde, E, op));
  }
  function fermerLaMallette() {
    if (invite()) return opMallette('fermer');
    if (!fermerMallette(monde, mallette)) return jouer('vide');
    renduMallette.fermer();
    jouer('malletteFerme');
  }
  function toucheMallette(code) {
    const E = mallette;
    if (!renduMallette.ouverte() || E.attente || E.ferme) return; // pendant l'animation (en ligne : en attendant l'hôte)
    const mal = monde.mallette;
    if (code === 'Escape' || touches.liaisons.mallette.includes(code)) return fermerLaMallette();
    if (code === 'SourisGauche') {
      suivreSouris();
      if (!E.neutre) opMallette('action');
    } else if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') {
      E.dehors = E.neutre = false;
      opMallette('action');
    } else if (code === 'SourisDroite') {
      suivreSouris();
      opMallette(E.tenu ? 'tourner' : 'utiliser');
    } else if (code === 'KeyR') opMallette(E.tenu ? 'tourner' : 'retirer');
    else if (code === 'KeyE') opMallette('utiliser');
    else if (code === 'KeyX' || code === 'Delete' || code === 'Backspace') opMallette('jeter');
    else {
      const pas = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] }[code];
      if (pas) {
        E.dehors = E.neutre = false;
        E.curseur = [Math.max(0, Math.min(mal.l - 1, E.curseur[0] + pas[0])), Math.max(0, Math.min(mal.h - 1, E.curseur[1] + pas[1]))];
        jouer('menu');
      }
    }
  }

  // Menu de debug : onglets (← →), lignes (↑ ↓), action (Entrée / clic),
  // action secondaire (Espace / clic droit), F2 ou Échap pour fermer
  function agirDebug(secondaire) {
    const l = lignesDebug[debug.choix];
    if (!l) return;
    const [texte, couleur] = l.agir(monde, secondaire);
    debug.message = { texte, couleur, t: 2.2 };
    son.valider();
  }
  function toucheDebug(code) {
    const E = debug;
    if (code === 'F2' || code === 'Escape') {
      debug = null;
      son.menu();
      return;
    }
    const pas = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }[code];
    if (pas) {
      E.onglet = (E.onglet + pas + ONGLETS_DEBUG.length) % ONGLETS_DEBUG.length;
      E.choix = 0;
      son.menu();
    } else if (code === 'ArrowUp' || code === 'KeyW' || code === 'ArrowDown' || code === 'KeyS') {
      const n = Math.max(1, lignesDebug.length);
      E.choix = (E.choix + (code === 'ArrowUp' || code === 'KeyW' ? -1 : 1) + n) % n;
      son.menu();
    } else if (code === 'Enter' || code === 'NumpadEnter') agirDebug(false);
    else if (code === 'Space') agirDebug(true);
    else if (code === 'SourisGauche' || code === 'SourisDroite') {
      const v = renduDebug.survol(entrees.souris.x, entrees.souris.y);
      if (v?.onglet != null) {
        E.onglet = v.onglet;
        E.choix = 0;
        son.menu();
      } else if (v?.ligne != null) {
        E.choix = v.ligne;
        agirDebug(code === 'SourisDroite');
      }
    }
  }

  // Écran des touches : navigation, et capture de la touche à attribuer
  function validerTouches(place = ecranTouches.etat.colonne) {
    const E = ecranTouches.etat;
    const A = ecranTouches.action();
    son.valider();
    if (A) {
      E.colonne = place;
      E.ecoute = { id: A.id, place };
    } else if (E.choix === ACTIONS.length) {
      touches.reinitialiser();
      majAide();
      ecranTouches.dire('Touches par défaut remises');
    } else ecranTouches.fermer();
  }
  function toucheEcranTouches(code) {
    const E = ecranTouches.etat;
    if (E.ecoute) {
      if (code === 'Escape') {
        E.ecoute = null;
        son.menu();
      } else if (RESERVEES.has(code)) {
        son.vide();
        ecranTouches.dire('Cette touche est réservée (pause, aide, armes…)');
      } else {
        touches.lier(E.ecoute.id, E.ecoute.place, code);
        E.ecoute = null;
        majAide();
        son.valider();
      }
      return;
    }
    if (code === 'Escape' || code === 'KeyP') {
      ecranTouches.fermer();
      son.menu();
    } else if (code === 'ArrowUp' || code === 'KeyW') {
      if (ecranTouches.deplacer(-1)) son.menu();
    } else if (code === 'ArrowDown' || code === 'KeyS') {
      if (ecranTouches.deplacer(1)) son.menu();
    } else if (code === 'ArrowLeft' || code === 'KeyA' || code === 'ArrowRight' || code === 'KeyD') {
      const c = code === 'ArrowLeft' || code === 'KeyA' ? 0 : 1;
      if (c !== E.colonne) son.menu();
      E.colonne = c;
    } else if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') validerTouches();
    else if (code === 'Delete' || code === 'Backspace') {
      const A = ecranTouches.action();
      if (A) {
        touches.effacer(A.id, E.colonne);
        majAide();
        son.menu();
      }
    } else if (code === 'SourisGauche') {
      const sm = versMenu(entrees.souris.x, entrees.souris.y);
      const b = ecranTouches.survol(sm.x, sm.y);
      if (b) {
        E.choix = b.ligne;
        validerTouches(b.place >= 0 ? b.place : E.colonne);
      }
    }
  }

  const entrees = creerEntrees(toile, (code, touche) => {
    son.activer();
    if (touche && touche.length === 1 && touche.trim()) disposition.set(code, touche);
    if (pause.etat.ouverte && ecranTouches.etat.ouvert) {
      toucheEcranTouches(code);
      return;
    }
    // L'entrée en jeu : Entrée / clic font avancer, Échap passe
    if (intro && !pause.etat.ouverte && !debug && toucheIntro(intro, CONFIG, code)) return;
    // À l'ordinateur : la souris ; Échap ferme, revient, se lève ; ← → : un écran ou l'autre
    if (ordi.ouvert() && !pause.etat.ouverte) {
      if (code === 'SourisGauche') ordi.clic(monde, entrees.souris.x, entrees.souris.y);
      else if (code === 'Escape') ordi.echap(monde);
      else if (touches.liaisons.mallette.includes(code)) ordi.fermer();
      else if (code === 'ArrowLeft' || touches.liaisons.gauche.includes(code)) ordi.regarder(monde, 'thinkpad');
      else if (code === 'ArrowRight' || touches.liaisons.droite.includes(code)) ordi.regarder(monde, 'moniteur');
      return;
    }
    if (mallette && !pause.etat.ouverte) {
      toucheMallette(code);
      return;
    }
    if (debug && !pause.etat.ouverte) {
      toucheDebug(code);
      return;
    }
    // Carte ouverte : Échap ou sa touche la ferment, un clic téléporte
    if (carte && !pause.etat.ouverte) {
      if (code === 'Escape' || touches.liaisons.carte.includes(code)) {
        carte = null;
        son.menu();
      } else if (code === 'SourisGauche' && carte.survol && peutVoyager(monde, carte.survol)) {
        if (invite()) reseau.envoyer({ action: 'voyage', cle: carte.survol });
        else monde.voyage = carte.survol;
        carte = null;
        son.valider();
      }
      return;
    }
    if (code === 'F2' && !pause.etat.ouverte && !transition && !invite()) {
      debug = { onglet: 0, choix: 0, message: null };
      sourisPause.x = sourisPause.y = -1;
      son.menu();
      return;
    }
    if (code === 'Escape' || code === 'KeyP') {
      if (pause.etat.ouverte) pause.fermer();
      else pause.ouvrir();
      son.menu();
      return;
    }
    if (pause.etat.ouverte) {
      if (code === 'ArrowUp' || code === 'KeyW') choisirPause(-1);
      if (code === 'ArrowDown' || code === 'KeyS') choisirPause(1);
      if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') validerPause();
      if (code === 'SourisGauche') {
        const sm = versMenu(entrees.souris.x, entrees.souris.y);
        const i = pause.survol(sm.x, sm.y);
        if (i >= 0) {
          pause.etat.choix = i;
          validerPause();
        }
      }
      return;
    }
    if (touche === '+' || touche === '=' || code === 'NumpadAdd') changerZoom(echelle + 1);
    if (touche === '-' || touche === '_' || code === 'NumpadSubtract') changerZoom(Math.max(1, echelle - 1));
    if (touche === '0' || touche === 'à' || code === 'Numpad0') changerZoom(0);
    if (code === 'F1') options.debug = !options.debug;
    if (code === 'KeyH') aide.hidden = !aide.hidden;
    if (code === 'KeyN' && !invite()) salleRendu();
  });

  const SONS = { couteau: 'couteau', parade: 'parade', casse: 'casse', changeArme: 'changeArme', tir: 'tir', vide: 'vide', recharge: 'recharge', pret: 'pret', blesse: 'blesse', ennemiMeurt: 'ennemiMeurt', bossMeurt: 'bossMeurt', tirEnnemi: 'tirEnnemi', ruee: 'ruee', bossRugit: 'bossRugit', porteOuvre: 'porteOuvre', porteFerme: 'porteFerme', salleVidee: 'salleVidee', ramasse: 'ramasse', perdu: 'perdu', victoire: 'victoire', deLance: 'deLance', deChoc: 'deChoc', deResultat: 'deResultat', dePret: 'dePret', roulade: 'roulade', atterrit: 'atterrit', chair: 'chair', meurt: 'meurt', mur: 'mur', remonte: 'remonte', carton: 'carton', cartonCasse: 'cartonCasse', argent: 'piece', achat: 'achat', refus: 'vide', explosion: 'cartonCasse', neige: 'neige', main: 'main', mise: 'mise', rouleau: 'rouleau', jackpot: 'jackpot', maudit: 'maudit' };

  const sourisPause = { x: -1, y: -1 };
  let avant = performance.now();
  let images = 0;
  let chrono = 0;
  function boucle(maintenant) {
    contexte(monde, local());
    // (le panneau incliné de l'arme, à part du jeu : caché sous les menus)
    rendu.panneauOpacite(pause.etat.ouverte || debug || carte || mallette || ordi.ouvert() || monde.perdu || monde.victoire ? 0 : 1);
    const dt = Math.min(1 / 30, (maintenant - avant) / 1000);
    avant = maintenant;
    // La musique du jukebox (CONFIG.musique.partout : aussi dans les étages,
    // sinon elle s'efface hors de la planque) ; m.jukebox pour le rendu
    musique.maj(dt, (CONFIG.musique.partout || !!monde.etage?.planque) && !monde.perdu);
    monde.jukebox = { joue: musique.joue(), niveau: musique.niveau(), titre: musique.titre(), nombre: musique.nombre(), dernier: musique.dernier() };
    images++;
    chrono += dt;
    if (chrono >= 0.5) {
      options.fps = Math.round(images / chrono);
      images = 0;
      chrono = 0;
    }

    // En pause : le monde est figé, la souris et la molette choisissent une option
    const s = entrees.souris;
    const enAttente = reseau && (reseau.hote ? reseau.pret && !reseau.joignable() : !idLocal); // (connexion en cours : à montrer partout)
    options.reseau = monde.etage.planque || enAttente ? texteReseau() : null; // (en salle : elle gênerait, la barre du boss surtout)
    toile.style.cursor = 'none'; // viseur en jeu, curseur en pixels dans les menus
    aide.style.visibility = pause.active() || mallette || debug || carte || ordi.ouvert() || monde.perdu || monde.victoire ? 'hidden' : '';
    if (!pause.active() && menuSale) {
      toileMenu.getContext('2d').clearRect(0, 0, toileMenu.width, toileMenu.height);
      menuSale = false;
    }
    if (pause.active()) {
      if (reseau) avancer(dt, null);
      const T = ecranTouches.etat;
      const sm = versMenu(s.x, s.y);
      const gm = toileMenu.getContext('2d');
      gm.setTransform(1, 0, 0, 1, 0, 0);
      gm.clearRect(0, 0, toileMenu.width, toileMenu.height);
      menuSale = true;
      const bougee = s.x !== sourisPause.x || s.y !== sourisPause.y;
      if (pause.etat.ouverte && T.ouvert) {
        const n = entrees.molette();
        if (n && !T.ecoute && ecranTouches.deplacer(n)) son.menu();
        if (bougee && !T.ecoute) {
          const b = ecranTouches.survol(sm.x, sm.y);
          if (b && (b.ligne !== T.choix || (b.place >= 0 && b.place !== T.colonne))) {
            T.choix = b.ligne;
            if (b.place >= 0) T.colonne = b.place;
            son.menu();
          }
        }
      } else if (pause.etat.ouverte) {
        const n = entrees.molette();
        if (n) choisirPause(n);
        if (bougee) {
          const i = pause.survol(sm.x, sm.y);
          if (i >= 0 && i !== pause.etat.choix) {
            pause.etat.choix = i;
            son.menu();
          }
        }
      }
      if (!pause.etat.ouverte && T.ouvert) ecranTouches.fermer();
      sourisPause.x = s.x;
      sourisPause.y = s.y;
      rendu.dessiner(monde, vue, { ...s, dansFenetre: s.dansFenetre && !pause.etat.ouverte }, options);
      renduMallette.hud(monde, 0, rendu.placeHud(), rendu.hudCible());
      renduDestin.dessiner(etatDestin, monde, 0, null);
      renduDe.dessiner(etatDe, monde, 0, cleDe(), { place: rendu.placeDe(), cible: rendu.deCible() });
      renduBilan.dessiner(monde, 0, { invite: invite() });
      pause.dessiner(libellesPause(), dt, T.ouvert ? (f) => ecranTouches.dessiner(f, dt, touches.liaisons, disposition, (c) => entrees.enfoncee(c)) : null);
      if (s.dansFenetre) {
        const sur = T.ouvert ? !T.ecoute && ecranTouches.survol(sm.x, sm.y) !== null : pause.survol(sm.x, sm.y) >= 0;
        dessinerCurseur(gm, sm.x, sm.y, pause.etat.ouverte && sur, entrees.enfoncee('SourisGauche'), pause.etat.fondu);
      }
      entrees.finImage();
      requestAnimationFrame(boucle);
      return;
    }

    // Assis à l'ordinateur de la chambre : le monde tourne (les rouleaux,
    // les cartons qui tombent), le héros attend ; l'écran par-dessus
    if (monde.etage?.planque && monde.salle?.descr?.piece) ordi.precharger();
    if (ordi.ouvert() && (!ordiIci(monde) || monde.perdu || monde.victoire)) ordi.fermer(true); // (la partie a changé sous nous)
    if (ordi.ouvert()) {
      avancer(dt, null);
      ordi.molette(entrees.molette());
      rendu.dessiner(monde, vue, { ...s, dansFenetre: false }, options);
      renduMallette.hud(monde, dt, rendu.placeHud(), rendu.hudCible());
      const libre = ordi.dessiner(monde, dt, s.dansFenetre ? s : null);
      if (libre && s.dansFenetre) dessinerCurseur(toile.getContext('2d'), s.x, s.y, ordi.survol(), entrees.enfoncee('SourisGauche'), 1);
      entrees.finImage();
      requestAnimationFrame(boucle);
      return;
    }

    // Menu de debug ouvert : le monde est figé
    if (debug) {
      entrees.molette();
      if (s.x !== sourisPause.x || s.y !== sourisPause.y) {
        const v = renduDebug.survol(s.x, s.y);
        if (v?.ligne != null && v.ligne !== debug.choix) debug.choix = v.ligne;
      }
      sourisPause.x = s.x;
      sourisPause.y = s.y;
      if (reseau) avancer(dt, null);
      else majParticules(monde, dt); // (les étincelles des objets posés)
      rendu.dessiner(monde, vue, { ...s, dansFenetre: false }, options);
      renduMallette.hud(monde, dt, rendu.placeHud(), rendu.hudCible());
      renduDestin.dessiner(etatDestin, monde, 0, null);
      renduDe.dessiner(etatDe, monde, 0, cleDe(), { place: rendu.placeDe(), cible: rendu.deCible() });
      lignesDebug = renduDebug.dessiner(monde, debug, dt);
      if (s.dansFenetre) dessinerCurseur(toile.getContext('2d'), s.x, s.y, !!renduDebug.survol(s.x, s.y), entrees.enfoncee('SourisGauche'), 1);
      entrees.finImage();
      requestAnimationFrame(boucle);
      return;
    }

    // Carte de l'étage ouverte : le monde est figé (hors ligne)
    if (carte) {
      if (reseau) avancer(dt, null);
      entrees.molette();
      rendu.dessiner(monde, vue, { ...s, dansFenetre: false }, options);
      renduMallette.hud(monde, 0, rendu.placeHud(), rendu.hudCible());
      const g = toile.getContext('2d');
      const survol = dessinerCarte(g, monde, toile.width, toile.height, s.dansFenetre ? s : null, CONFIG.interface.vert);
      if (survol !== carte.survol && survol && peutVoyager(monde, survol)) son.menu();
      carte.survol = survol;
      if (s.dansFenetre) dessinerCurseur(g, s.x, s.y, !!(survol && peutVoyager(monde, survol)), entrees.enfoncee('SourisGauche'), 1);
      // (la partie a changé sous nos yeux, en ligne : on referme)
      if (monde.etage.planque || monde.perdu || monde.victoire) carte = null;
      entrees.finImage();
      requestAnimationFrame(boucle);
      return;
    }

    // Mallette ouverte (ou qui s'ouvre, se referme) : le monde est figé
    if (mallette) {
      if (reseau) avancer(dt, null);
      entrees.molette(); // (pas de changement d'arme en sortant)
      const bougee = s.x !== sourisPause.x || s.y !== sourisPause.y;
      sourisPause.x = s.x;
      sourisPause.y = s.y;
      if (bougee && renduMallette.ouverte()) suivreSouris();
      rendu.dessiner(monde, vue, { ...s, dansFenetre: false }, options);
      renduDestin.dessiner(etatDestin, monde, 0, null);
      renduDe.dessiner(etatDe, monde, 0, cleDe(), { place: rendu.placeDe(), cible: rendu.deCible() });
      renduMallette.dessiner(monde, mallette, dt, s);
      if (renduMallette.ouverte() && s.dansFenetre && !(mallette.tenu && (mallette.dehors || mallette.neutre))) dessinerCurseur(toile.getContext('2d'), s.x, s.y, false, entrees.enfoncee('SourisGauche'), 1);
      if (!renduMallette.visible()) mallette = null;
      entrees.finImage();
      requestAnimationFrame(boucle);
      return;
    }

    // Le viseur dans le monde, d'après la caméra de l'image précédente
    const vx = s.x - toile.width / 2 + vue.x;
    const vy = s.y - toile.height / 2 + vue.y;
    // Commandes d'après les touches configurées
    const tenue = (id) => touches.liaisons[id].some((c) => c && entrees.enfoncee(c));
    const appuyee = (id) => touches.liaisons[id].some((c) => c && entrees.appui(c));
    if (intro) {
      jouerIntro(dt, s);
      entrees.finImage();
      requestAnimationFrame(boucle);
      return;
    }
    // Perdu ou gagné : l'écran du bilan (rendu/bilan.js). Entrée, Espace ou
    // clic : tout le bilan d'un coup, puis une nouvelle partie (en ligne : l'hôte)
    if ((monde.perdu || monde.victoire) && ['Enter', 'NumpadEnter', 'Space', 'SourisGauche'].some((c) => entrees.appui(c))) {
      if (!renduBilan.complet()) renduBilan.passer();
      else if (!invite()) {
        recommencer();
        son.valider();
      }
    }
    // Dé de chance : lancé avec sa touche (pas pendant le dé de destin)
    if (appuyee('de') && !monde.perdu && !monde.victoire && !monde.descente && !monde.P.aTerre) {
      if (!etatDestin.lancer && lancerDe(etatDe, monde, CONFIG.de, toile.width, toile.height)) {
        monde.evenements.push({ type: 'deLance' });
        if (invite()) {
          reseau.envoyer({ action: 'deLance' });
          videeLocale = true;
        }
      } else if (!etatDe.lancer) monde.evenements.push({ type: 'vide' }); // jauge pas encore pleine
    }
    // Touche de la mallette : se sert du meuble à portée (trappe, soin,
    // présentoir : jeu/planque.js), sinon ouvre la mallette (et prend l'objet à portée)
    const libreMain = !monde.perdu && !monde.victoire && !transition && !monde.descente && !monde.chute && !monde.P.aTerre && !etatDe.lancer && !etatDestin.lancer;
    if (appuyee('mallette') && libreMain && peutMiser(monde)) {
      // La mise proposée en début de combat : on l'accepte, puis on la monte (jeu/mise.js)
      if (invite()) reseau.envoyer({ action: 'miser' });
      else {
        const nom = accepterMise(monde);
        if (nom) son[nom]?.();
      }
    } else if ((appuyee('mallette') || appuyee('recharge')) && libreMain && monde.interactif?.sorte === 'jukebox') {
      // (la musique est à chacun : rien ne part chez l'hôte.) Recharge, ou
      // pas encore de disque : charger un dossier de musiques de l'ordinateur
      if (appuyee('recharge') || !musique.nombre()) chargerDossierMusique();
      else {
        const titre = musique.suivante();
        son.menu();
        options.message = { texte: titre ? `DISQUE : ${enAscii(titre)}` : 'JUKEBOX ARRETE', t: 2.5 };
      }
    } else if (appuyee('mallette') && libreMain && monde.interactif?.poste && ordiIci(monde)) {
      // L'ordinateur de la chambre : on s'y assoit (rendu/ordi.js)
      ordi.ouvrir(monde);
    } else if (appuyee('mallette') && libreMain && monde.interactif) {
      if (invite()) reseau.envoyer({ action: 'interagir' });
      else {
        const nom = interagir(monde);
        if (nom) son[nom]?.();
      }
    } else if (appuyee('mallette') && libreMain && !monde.salle.demande && monde.aPortee) {
      // Objet à portée : il se range tout seul s'il tient, sinon la mallette
      // s'ouvre avec lui en main pour lui faire de la place
      if (invite()) reseau.envoyer({ action: 'prendre' });
      else {
        const nom = rangerDuSol(monde, monde.aPortee);
        if (nom) son[nom]?.();
        else {
          mallette = ouvrirMallette(monde, monde.aPortee);
          renduMallette.ouvrir();
          sourisPause.x = sourisPause.y = -1;
        }
      }
    } else if (appuyee('mallette') && libreMain && !monde.salle.demande) {
      if (invite()) {
        // (l'hôte l'ouvre ; elle arrive avec l'état suivant)
        reseau.envoyer({ action: 'mallette', op: 'ouvrir' });
        mallette = { tenu: null, curseur: [0, 0], dehors: false, neutre: false, message: null, sol: null, attente: performance.now() };
      } else mallette = ouvrirMallette(monde, null);
      renduMallette.ouvrir();
      sourisPause.x = sourisPause.y = -1; // (ses sons : rendu/mallette.js)
    }
    // Carte de l'étage (voyage rapide), pas dans la planque
    if (appuyee('carte') && !monde.etage.planque && !monde.perdu && !monde.victoire && !transition) {
      carte = { survol: null };
      sourisPause.x = sourisPause.y = -1;
      son.menu();
    }
    // Soin rapide, sans ouvrir la mallette (en combat)
    if (appuyee('soin') && libreMain) {
      if (invite()) reseau.envoyer({ action: 'soin' });
      else jouer(soinRapide(monde));
    }
    // Dé de destin : la salle le réclame (portes ou difficulté ; en ligne : chez
    // l'hôte, qui envoie son lancer aux invités)
    const D = monde.salle.demande;
    if (D && D !== 'lance' && !invite() && !etatDestin.lancer && !etatDe.lancer && !transition) {
      const faces = D === 'portes' ? CONFIG.destin.portes : CONFIG.destin.difficulte;
      if (lancerDestin(etatDestin, DESTIN, toile.width, toile.height, faces, D)) {
        monde.evenements.push({ type: 'deLance' });
        // (en texte : les nombres de l'état sont arrondis, la course doit être exacte)
        if (reseau?.hote) aEnvoyer.push({ type: 'destin', genre: D, tir: JSON.stringify(etatDestin.lancer.tir) });
      }
      monde.salle.demande = 'lance';
    }
    // Au présentoir de la planque, arme suivante / précédente (E / A en
    // AZERTY) font défiler ses armes au lieu de changer l'arme en main
    let sensArme = (appuyee('armeSuivante') ? 1 : 0) - (appuyee('armePrecedente') ? 1 : 0);
    if (sensArme && defilant(monde.interactif) && libreMain) {
      if (invite()) {
        reseau.envoyer({ action: 'presentoir', sens: sensArme });
        son.menu();
        sensArme = 0;
      } else if (changerPresentoir(monde, sensArme)) {
        son.menu();
        sensArme = 0;
      }
    }
    // (invité : le résultat de son dé de chance part chez l'hôte)
    monde.distant = invite() ? (face) => reseau.envoyer({ action: 'de', face }) : null;
    const lent = Math.min(majDe(monde, etatDe, CONFIG.de, dt), majDe(monde, etatDestin, DESTIN, dt));
    visee.x = vx;
    visee.y = vy;
    avancer(
      dt,
      {
        dx: (tenue('droite') ? 1 : 0) - (tenue('gauche') ? 1 : 0),
        dy: (tenue('bas') ? 1 : 0) - (tenue('haut') ? 1 : 0),
        cx: vx,
        cy: vy,
        roulade: appuyee('roulade'),
        tirAppui: appuyee('tir'),
        tirMaintenu: tenue('tir'),
        recharger: appuyee('recharge') && monde.interactif?.sorte !== 'jukebox', // (au jukebox : charger un dossier)
        couteau: appuyee('couteau'),
        arme: [1, 2, 3, 4, 5, 6, 7, 8, 9].findIndex((n) => entrees.appui(`Digit${n}`) || entrees.appui(`Numpad${n}`)),
        armeSuivante: Math.sign(entrees.molette() + sensArme),
      },
      lent,
    );
    entrees.finImage();

    // Caméra : vers le héros, tirée vers le viseur
    const j = monde.joueur;
    const C = CONFIG.camera;
    const cible = { x: j.x + (vx - j.x) * C.visee, y: j.y - 12 + (vy - j.y) * C.visee };
    const k = 1 - Math.exp(-C.lissage * dt);
    cam.x += (cible.x - cam.x) * k;
    cam.y += (cible.y - cam.y) * k;

    vue.x = Math.round(j.x) + Math.round(cam.x - j.x + monde.coup.x);
    vue.y = Math.round(j.y) + Math.round(cam.y - j.y + monde.coup.y);
    if (options.message && (options.message.t -= dt) <= 0) options.message = null;
    options.cleMallette = monde.aPortee || monde.interactif || peutMiser(monde) ? cleMallette() : null;
    options.clesPresentoir = defilant(monde.interactif) ? { precedente: cleAction('armePrecedente'), suivante: cleAction('armeSuivante') } : null;
    options.cleCouteau = monde.interactif?.sorte === 'etabli' ? cleAction('couteau') : null; // (V à l'établi : réparer le couteau)
    options.cleRecharge = monde.interactif?.sorte === 'jukebox' ? cleAction('recharge') : null; // (R au jukebox : charger un dossier)
    options.zoom = zoomTransition();
    rendu.dessiner(monde, vue, s, options);
    renduMallette.hud(monde, dt, rendu.placeHud(), rendu.hudCible());
    renduDestin.dessiner(etatDestin, monde, dt, null);
    renduDe.dessiner(etatDe, monde, dt, cleDe(), { place: rendu.placeDe(), cible: rendu.deCible() });
    renduBilan.dessiner(monde, dt, { invite: invite() });
    if (transition) {
      const t = transition.t;
      const Tr = CONFIG.transition;
      const noir = t < Tr.sortie ? (t / Tr.sortie) ** 1.5 : Math.max(0, 1 - (t - Tr.sortie) / Tr.entree) ** 2;
      const g = toile.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = noir;
      rendu.panneauOpacite(1 - noir);
      g.fillStyle = '#0a070d';
      g.fillRect(0, 0, toile.width, toile.height);
      g.globalAlpha = 1;
      if (t >= Tr.sortie + Tr.entree) transition = null;
    }
    requestAnimationFrame(boucle);
  }
  // Une image de l'entrée en jeu (jeu/intro.js) : le héros mené par la
  // scène (sans commandes), la caméra sur la porte, zoomée, des bandes
  // noires, l'interface cachée ; la transmission par-dessus
  function jouerIntro(dt, s) {
    const E = majIntro(intro, CONFIG, dt);
    for (const n of intro.sons) son[n]?.();
    const j = monde.joueur;
    monde.porte = E.porte;
    monde.rangee = !E.fini; // (l'arme rangée pendant la scène : elle ressort à la fin)
    j.cache = E.cache;
    const placer = () => {
      if (E.y == null) return;
      j.x = PORTE.x;
      j.y = E.y;
      j.vx = j.vy = 0;
    };
    placer();
    avancer(dt, { dx: 0, dy: E.marche ? 1 : 0, cx: j.x, cy: j.y + 200, roulade: false, tirAppui: false, tirMaintenu: false, recharger: false, couteau: false, arme: -1, armeSuivante: 0 });
    placer();
    if (E.camera) {
      cam.x = E.camera.x;
      cam.y = E.camera.y;
    } else {
      const k = 1 - Math.exp(-CONFIG.camera.lissage * dt);
      cam.x += (j.x - cam.x) * k;
      cam.y += (j.y - 12 - cam.y) * k;
    }
    vue.x = Math.round(cam.x);
    vue.y = Math.round(cam.y);
    options.cinema = true;
    options.zoom = { k: E.zoom, x: vue.x, y: vue.y };
    aide.style.visibility = 'hidden';
    rendu.dessiner(monde, vue, { ...s, dansFenetre: false }, options);
    renduMallette.hud(monde, dt, rendu.placeHud(), rendu.hudCible());
    renduDe.dessiner(etatDe, monde, dt, cleDe(), { place: rendu.placeDe(), cible: rendu.deCible() });
    rendu.panneauOpacite(E.hud);
    const g = toile.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    const hb = Math.round(toile.height * CONFIG.intro.bandes * E.bandes);
    g.fillStyle = '#0a070d';
    g.fillRect(0, 0, toile.width, hb);
    g.fillRect(0, toile.height - hb, toile.width, hb);
    renduBriefing.dessiner(intro, toile.width, toile.height);
    if (E.noir > 0) {
      g.globalAlpha = E.noir;
      g.fillRect(0, 0, toile.width, toile.height);
      g.globalAlpha = 1;
    }
    if (E.fini) {
      intro = null;
      j.cache = false;
      monde.porte = 0;
      options.cinema = false;
      options.zoom = null;
    }
  }
  // Le zoom du passage d'une salle à l'autre (CONFIG.transition) : on
  // s'approche du héros en sortant (de plus en plus vite), et l'on recule
  // en douceur dans la salle d'arrivée ; null hors des passages
  function zoomTransition() {
    if (!transition) return null;
    const Tr = CONFIG.transition;
    const t = transition.t;
    const e = t < Tr.sortie ? (t / Tr.sortie) ** 2 : (1 - Math.min(1, (t - Tr.sortie) / Tr.entree)) ** 3;
    return { k: 1 + (Tr.zoom - 1) * e, x: monde.joueur.x, y: monde.joueur.y - 14 };
  }
  // Pour les tests (mode développement seulement)
  if (import.meta.env.DEV) Object.assign(window, { __pause: pause, __ecranTouches: ecranTouches, __jeu: () => ({ monde, etatDe, etatDestin, carte }), __mallette: () => mallette, __reseau: () => ({ reseau, idLocal, distants, tailleEnvoi, inv, heberger: hebergerPartie, rejoindre: rejoindrePartie, quitter: () => quitterReseau(null) }) });
  // Rejoindre directement une partie : adresse du jeu suivie de ?partie=CODE
  const codeAdresse = new URLSearchParams(location.search).get('partie');
  if (codeAdresse) {
    // (retiré de l'adresse : recharger la page plus tard ne renverrait pas
    // vers cette partie, peut-être fermée depuis)
    history.replaceState(null, '', location.pathname);
    rejoindrePartie(codeAdresse);
  } else intro = lancerIntro(true);
  requestAnimationFrame(boucle);
}

demarrer().catch((e) => {
  document.body.insertAdjacentHTML('beforeend', `<pre style="color:#e0566c;font:16px monospace;padding:16px">${e.message}</pre>`);
  console.error(e);
});
