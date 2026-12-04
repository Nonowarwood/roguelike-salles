// Point d'entrée : charge les images, crée la salle, fait tourner la boucle.
// La toile du jeu fait environ CONFIG.ecran.hauteur pixels de haut et est
// agrandie d'un nombre entier de fois (pixels nets, jamais flous).

import { policeParDefaut, enAscii } from './rendu/texte.js';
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
import { creerDe, lancerDe, lancerDestin, majDe } from './jeu/de.js';
import { entrerSalle, appliquerDestin, OPPOSE } from './jeu/etage.js';
import { suite, interagir, changerPresentoir } from './jeu/planque.js';
import { creerTouches, ACTIONS, RESERVEES, nomTouche } from './touches.js';
import { remplacerCouleurs, retaillerCases, contourCases, silhouette } from './rendu/teinte.js';
import { ouvrirMallette, actionMallette, tournerTenu, utiliserMallette, jeterMallette, fermerMallette, retirerAccessoire } from './jeu/mallette.js';
import { changerArme } from './jeu/arme.js';
import { majParticules } from './jeu/particules.js';
import { creerRenduMallette } from './rendu/mallette.js';
import { creerRenduDebug } from './rendu/debug.js';
import { creerSoins3D } from './rendu/soins3d.js';
import { IMAGES_SOINS } from './rendu/objets.js';
import { ONGLETS as ONGLETS_DEBUG } from './jeu/debug.js';

policeParDefaut(CONFIG.interface.police); // police MGS1 partout (rendu/texte.js)

const toile = document.getElementById('jeu');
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
  document.documentElement.style.setProperty('--px', `${echelle / dpr}px`); // un pixel du jeu, en px CSS (aide en police MGS1)
}

async function demarrer() {
  ajuster();
  window.addEventListener('resize', ajuster);
  const [paires] = await Promise.all([Promise.all(Object.entries(IMAGES).map(async ([nom, url]) => [nom, await charger(url)])), Promise.all(['16px Fibberish', '16px "MGS1 HUD"', '16px "MGS1 Codec"', '16px "MGS1 Ammo"'].map((f) => document.fonts.load(f))).catch(() => null)]);
  const img = Object.fromEntries(paires);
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

  // Cible (le zombie) : contour sombre aux couleurs du héros, liseré blanc,
  // et une silhouette blanche de chaque planche pour le flash quand il est touché.
  const C = CONFIG.mannequin;
  img.mannequin = {};
  for (const [nom, P] of Object.entries(C.planches)) {
    const im = contourCases(remplacerCouleurs(await charger(P.image), de, vers), C.case, C.contour);
    img.mannequin[nom] = im;
    img.mannequin[nom + 'Flash'] = silhouette(im, '#ffffff');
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
  const renduDe = creerRenduDe(toile, CONFIG.de);
  let etatDe = creerDe();
  // Dé de destin : même physique, couleurs à lui, pas d'interface
  const DESTIN = { ...CONFIG.de, couleurs: CONFIG.destin.couleurs };
  const renduDestin = creerRenduDe(toile, DESTIN, { hud: false });
  let etatDestin = creerDe(true);
  let transition = null; // { t, porte, faite } : fondu au noir entre deux salles
  // Mallette ouverte (jeu/mallette.js) : le jeu est figé tant qu'elle est là
  const renduMallette = creerRenduMallette(toile, CONFIG, rendu.iconeArme, (nom) => son[nom]?.());
  let mallette = null; // état E de la mallette ouverte (ou qui se referme)
  // Menu de debug (F2, jeu/debug.js) : le jeu est figé tant qu'il est ouvert
  const renduDebug = creerRenduDebug(toile, CONFIG);
  let debug = null; // { onglet, choix, message }
  let lignesDebug = [];
  let monde = creerMonde(CONFIG);
  rendu.nouvelleSalle(graineAuHasard(), monde.salle.masque);
  const cam = { x: monde.joueur.x, y: monde.joueur.y - 30 };
  // Caméra posée à l'écran : le héros arrondi + l'écart caméra − héros arrondi.
  // Arrondir les deux séparément faisait trembler le héros d'un pixel d'une
  // image à l'autre quand il va vite (roulade) ; ainsi il ne bouge à l'écran
  // que quand l'écart lui-même change d'un pixel.
  const vue = { x: Math.round(cam.x), y: Math.round(cam.y) };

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
    aide.innerHTML = enAscii(`${b(dep)} bouger · ${b(nomDe('tir'))} tirer · ${b(nomDe('roulade'))} roulade · ${b(nomDe('recharge'))} recharger · ${b(nomDe('de'))} lancer le dé · ${b(nomDe('mallette'))} mallette / interagir · ${b('1-9')} / ${b('molette')} changer d'arme · ${b('+ −')} zoom · ${b('F1')} boîtes de collision · ${b('F2')} debug · ${b('Échap')} pause · ${b('H')} cacher l'aide`).replace(/<\/?B>/g, (t) => t.toLowerCase());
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

  // Menu pause (Échap) : le jeu est figé tant qu'il est affiché.
  const pause = creerPause(toile, { ...CONFIG.pause, vert: CONFIG.interface.vert });
  const ecranTouches = creerEcranTouches(toile, { ...CONFIG.pause, vert: CONFIG.interface.vert }, clavier);
  const plein = () => !!document.fullscreenElement;
  const optionsPause = () => ['REPRENDRE', 'RECOMMENCER', `SON : ${son.estMuet() ? 'NON' : 'OUI'}`, 'TOUCHES', `PLEIN ÉCRAN : ${plein() ? 'OUI' : 'NON'}`];
  const recommencer = () => {
    monde = creerMonde(CONFIG);
    rendu.nouvelleSalle(graineAuHasard(), monde.salle.masque);
    etatDe = creerDe();
    etatDestin = creerDe(true);
    transition = null;
    mallette = null;
    debug = null;
    renduMallette.effacer();
    cam.x = monde.joueur.x;
    cam.y = monde.joueur.y - 30;
  };
  function validerPause() {
    son.valider();
    switch (pause.etat.choix) {
      case 0:
        pause.fermer();
        break;
      case 1:
        recommencer();
        pause.fermer();
        break;
      case 2:
        son.basculer();
        son.valider();
        break;
      case 3:
        ecranTouches.ouvrir();
        break;
      case 4:
        if (plein()) document.exitFullscreen?.();
        else document.documentElement.requestFullscreen?.().catch(() => {});
        break;
    }
  }
  function choisirPause(n) {
    if (pause.deplacer(n, optionsPause())) son.menu();
  }
  window.addEventListener('blur', () => {
    if (!pause.etat.ouverte && !mallette) pause.ouvrir();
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
  function fermerLaMallette() {
    if (!fermerMallette(monde, mallette)) return jouer('vide');
    renduMallette.fermer();
    jouer('malletteFerme');
  }
  function toucheMallette(code) {
    const E = mallette;
    if (!renduMallette.ouverte()) return; // pendant l'animation
    const mal = monde.mallette;
    if (code === 'Escape' || touches.liaisons.mallette.includes(code)) return fermerLaMallette();
    if (code === 'SourisGauche') {
      suivreSouris();
      if (!E.neutre) jouer(actionMallette(monde, E));
    } else if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') {
      E.dehors = E.neutre = false;
      jouer(actionMallette(monde, E));
    } else if (code === 'SourisDroite') {
      suivreSouris();
      jouer(E.tenu ? tournerTenu(monde, E) : utiliserMallette(monde, E, (m, ref) => changerArme(m, m.arme, ref)));
    } else if (code === 'KeyR') jouer(E.tenu ? tournerTenu(monde, E) : retirerAccessoire(monde, E));
    else if (code === 'KeyE') jouer(utiliserMallette(monde, E, (m, ref) => changerArme(m, m.arme, ref)));
    else if (code === 'KeyX' || code === 'Delete' || code === 'Backspace') jouer(jeterMallette(monde, E));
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
      const b = ecranTouches.survol(entrees.souris.x, entrees.souris.y);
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
    if (mallette && !pause.etat.ouverte) {
      toucheMallette(code);
      return;
    }
    if (debug && !pause.etat.ouverte) {
      toucheDebug(code);
      return;
    }
    if (code === 'F2' && !pause.etat.ouverte && !transition) {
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
        const i = pause.survol(entrees.souris.x, entrees.souris.y);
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
    if (code === 'KeyM') son.basculer();
    if (code === 'KeyN') rendu.nouvelleSalle(graineAuHasard(), monde.salle.masque);
  });

  const SONS = { changeArme: 'changeArme', tir: 'tir', vide: 'vide', recharge: 'recharge', pret: 'pret', blesse: 'blesse', ennemiMeurt: 'ennemiMeurt', bossMeurt: 'bossMeurt', tirEnnemi: 'tirEnnemi', ruee: 'ruee', bossRugit: 'bossRugit', porteOuvre: 'porteOuvre', porteFerme: 'porteFerme', salleVidee: 'salleVidee', ramasse: 'ramasse', perdu: 'perdu', deLance: 'deLance', deChoc: 'deChoc', deResultat: 'deResultat', dePret: 'dePret', roulade: 'roulade', atterrit: 'atterrit', chair: 'chair', meurt: 'meurt', mur: 'mur', remonte: 'remonte', carton: 'carton', cartonCasse: 'cartonCasse' };

  const sourisPause = { x: -1, y: -1 };
  let avant = performance.now();
  let images = 0;
  let chrono = 0;
  function boucle(maintenant) {
    const dt = Math.min(1 / 30, (maintenant - avant) / 1000);
    avant = maintenant;
    images++;
    chrono += dt;
    if (chrono >= 0.5) {
      options.fps = Math.round(images / chrono);
      images = 0;
      chrono = 0;
    }

    // En pause : le monde est figé, la souris et la molette choisissent une option
    const s = entrees.souris;
    toile.style.cursor = 'none'; // viseur en jeu, curseur en pixels dans les menus
    aide.style.visibility = pause.active() || mallette || debug ? 'hidden' : '';
    if (pause.active()) {
      const T = ecranTouches.etat;
      const bougee = s.x !== sourisPause.x || s.y !== sourisPause.y;
      if (pause.etat.ouverte && T.ouvert) {
        const n = entrees.molette();
        if (n && !T.ecoute && ecranTouches.deplacer(n)) son.menu();
        if (bougee && !T.ecoute) {
          const b = ecranTouches.survol(s.x, s.y);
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
          const i = pause.survol(s.x, s.y);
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
      renduMallette.hud(monde, 0, rendu.placeHud());
      renduDestin.dessiner(etatDestin, monde, 0, null);
      renduDe.dessiner(etatDe, monde, 0, cleDe());
      pause.dessiner(optionsPause(), dt, T.ouvert ? (f) => ecranTouches.dessiner(f, dt, touches.liaisons, disposition, (c) => entrees.enfoncee(c)) : null);
      if (s.dansFenetre) {
        const sur = T.ouvert ? !T.ecoute && ecranTouches.survol(s.x, s.y) !== null : pause.survol(s.x, s.y) >= 0;
        dessinerCurseur(toile.getContext('2d'), s.x, s.y, pause.etat.ouverte && sur, entrees.enfoncee('SourisGauche'), pause.etat.fondu);
      }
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
      majParticules(monde, dt); // (les étincelles des objets posés)
      rendu.dessiner(monde, vue, { ...s, dansFenetre: false }, options);
      renduMallette.hud(monde, dt, rendu.placeHud());
      renduDestin.dessiner(etatDestin, monde, 0, null);
      renduDe.dessiner(etatDe, monde, 0, cleDe());
      lignesDebug = renduDebug.dessiner(monde, debug, dt);
      if (s.dansFenetre) dessinerCurseur(toile.getContext('2d'), s.x, s.y, !!renduDebug.survol(s.x, s.y), entrees.enfoncee('SourisGauche'), 1);
      entrees.finImage();
      requestAnimationFrame(boucle);
      return;
    }

    // Mallette ouverte (ou qui s'ouvre, se referme) : le monde est figé
    if (mallette) {
      entrees.molette(); // (pas de changement d'arme en sortant)
      const bougee = s.x !== sourisPause.x || s.y !== sourisPause.y;
      sourisPause.x = s.x;
      sourisPause.y = s.y;
      if (bougee && renduMallette.ouverte()) suivreSouris();
      rendu.dessiner(monde, vue, { ...s, dansFenetre: false }, options);
      renduDestin.dessiner(etatDestin, monde, 0, null);
      renduDe.dessiner(etatDe, monde, 0, cleDe());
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
    // Perdu : Entrée, Espace ou clic pour recommencer
    if (monde.perdu && monde.perdu.t > 1.2 && ['Enter', 'NumpadEnter', 'Space', 'SourisGauche'].some((c) => entrees.appui(c))) {
      recommencer();
      son.valider();
    }
    // Dé de chance : lancé avec sa touche (pas pendant le dé de destin)
    if (appuyee('de') && !monde.perdu && !monde.descente) {
      if (!etatDestin.lancer && lancerDe(etatDe, monde, CONFIG.de, toile.width, toile.height)) monde.evenements.push({ type: 'deLance' });
      else if (!etatDe.lancer) monde.evenements.push({ type: 'vide' }); // jauge pas encore pleine
    }
    // Touche de la mallette : se sert du meuble à portée (trappe, soin,
    // présentoir : jeu/planque.js), sinon ouvre la mallette (et prend l'objet à portée)
    const libreMain = !monde.perdu && !transition && !monde.descente && !monde.chute && !etatDe.lancer && !etatDestin.lancer;
    if (appuyee('mallette') && libreMain && monde.interactif) {
      const nom = interagir(monde);
      if (nom) son[nom]?.();
    } else if (appuyee('mallette') && libreMain && !monde.salle.demande) {
      mallette = ouvrirMallette(monde, monde.aPortee);
      renduMallette.ouvrir();
      sourisPause.x = sourisPause.y = -1; // (ses sons : rendu/mallette.js)
    }
    // Dé de destin : la salle le réclame (portes ou difficulté)
    const D = monde.salle.demande;
    if (D && !etatDestin.lancer && !etatDe.lancer && !transition) {
      const faces = D === 'portes' ? CONFIG.destin.portes : CONFIG.destin.difficulte;
      if (lancerDestin(etatDestin, DESTIN, toile.width, toile.height, faces, D)) monde.evenements.push({ type: 'deLance' });
      monde.salle.demande = 'lance';
    }
    // Au présentoir de la planque, arme suivante / précédente (E / A en
    // AZERTY) font défiler ses armes au lieu de changer l'arme en main
    let sensArme = (appuyee('armeSuivante') ? 1 : 0) - (appuyee('armePrecedente') ? 1 : 0);
    if (sensArme && monde.interactif?.sorte === 'presentoir' && libreMain && changerPresentoir(monde, sensArme)) {
      son.menu();
      sensArme = 0;
    }
    const lent = Math.min(majDe(monde, etatDe, CONFIG.de, dt), majDe(monde, etatDestin, DESTIN, dt));
    // Porte franchie : fondu au noir, salle suivante, fondu
    if (monde.sortie && !transition) transition = { t: 0, porte: monde.sortie, faite: false };
    if (monde.changerEtage && !transition) transition = { t: 0, porte: null, faite: false };
    if (transition) {
      transition.t += dt;
      if (!transition.faite && transition.t >= 0.22) {
        const p = transition.porte;
        if (p) entrerSalle(monde, p.vers, OPPOSE[p.cote]);
        else suite(monde); // trappe : planque → étage, boss → planque
        rendu.nouvelleSalle(graineAuHasard(), monde.salle.masque);
        cam.x = monde.joueur.x;
        cam.y = monde.joueur.y - 12;
        transition.faite = true;
      }
    }
    if (!transition || transition.faite) majMonde(monde, dt * lent, {
      dx: (tenue('droite') ? 1 : 0) - (tenue('gauche') ? 1 : 0),
      dy: (tenue('bas') ? 1 : 0) - (tenue('haut') ? 1 : 0),
      cx: vx,
      cy: vy,
      roulade: appuyee('roulade'),
      tirAppui: appuyee('tir'),
      tirMaintenu: tenue('tir'),
      recharger: appuyee('recharge'),
      arme: [1, 2, 3, 4, 5, 6, 7, 8, 9].findIndex((n) => entrees.appui(`Digit${n}`) || entrees.appui(`Numpad${n}`)),
      armeSuivante: Math.sign(entrees.molette() + sensArme),
    });
    entrees.finImage();
    for (const e of monde.evenements) {
      son[(e.type === 'tir' && e.son) || SONS[e.type]]?.(e);
      if (e.type === 'destinResultat') appliquerDestin(monde, e.genre, e.face);
    }
    monde.evenements.length = 0;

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
    options.cleMallette = monde.aPortee || monde.interactif ? cleMallette() : null;
    options.clesPresentoir = monde.interactif?.sorte === 'presentoir' ? { precedente: cleAction('armePrecedente'), suivante: cleAction('armeSuivante') } : null;
    rendu.dessiner(monde, vue, s, options);
    renduMallette.hud(monde, dt, rendu.placeHud());
    renduDestin.dessiner(etatDestin, monde, dt, null);
    renduDe.dessiner(etatDe, monde, dt, cleDe());
    if (transition) {
      const t = transition.t;
      const noir = t < 0.22 ? t / 0.22 : Math.max(0, 1 - (t - 0.22) / 0.3);
      const g = toile.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = noir;
      g.fillStyle = '#0a070d';
      g.fillRect(0, 0, toile.width, toile.height);
      g.globalAlpha = 1;
      if (t >= 0.52) transition = null;
    }
    requestAnimationFrame(boucle);
  }
  // Pour les tests (mode développement seulement)
  if (import.meta.env.DEV) Object.assign(window, { __pause: pause, __ecranTouches: ecranTouches, __jeu: () => ({ monde, etatDe, etatDestin }), __mallette: () => mallette });
  requestAnimationFrame(boucle);
}

demarrer().catch((e) => {
  document.body.insertAdjacentHTML('beforeend', `<pre style="color:#e0566c;font:16px monospace;padding:16px">${e.message}</pre>`);
  console.error(e);
});
