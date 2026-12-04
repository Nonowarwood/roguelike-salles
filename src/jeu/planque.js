// La planque (CONFIG.planque) : la salle où commence la partie, hors de
// l'étage. On y essaie des armes sur le stand de tir, puis on
// descend par la trappe vers la 1re salle de l'étage (où le dé de destin
// fixe les portes, comme avant). La même trappe s'ouvre dans la salle du
// boss vaincu : on la prend quand on veut (après avoir ramassé, fouillé…).
//
// Les meubles d'une salle (salle.meubles, dessinés par rendu/planque.js) :
//  - trappe { x, y, ouverture, cible, apparition } : on descend ;
//  - presentoir { x, y, armes, i, ref } : une arme à essayer (m.essai), rendue
//    en partant ; à portée, les touches arme suivante / précédente (E / A en
//    AZERTY) font défiler ses armes ;
//  - carton (jeu/carton.js) : un objet dedans, à crever ou à ouvrir ;
//  - decor { modele, x, y, lacet, bloc, corps } : un meuble du bureau
//    (casiers, étagère…), qui arrête le héros et les balles.
// Ceux qui ont un `bloc` [x0, y0, x1, y1] arrêtent le héros.
// Touche d'action : celle de la mallette (main.js), comme pour prendre un objet.
//
// m.descente : le héros descend par la trappe (le jeu ne répond plus) ;
// m.chute : il tombe du plafond en arrivant ; m.essai : l'arme essayée.

import { creerEtage, entrerSalle } from './etage.js';
import { creerMasque } from './forme.js';
import { particule, effet } from './particules.js';
import { changerArme } from './arme.js';
import { majCarton, ouvrirCarton, majSauts, TAILLES } from './carton.js';
import { pourChaque, champ, rangerContexte } from './joueurs.js';

// Plan de la planque (salle de 480 × 320) : la trappe au milieu, le stand
// de tir à gauche (ligne au sol, cibles), à droite trois cartons ouverts, un
// par famille d'armes (CONFIG.armes[i].famille), les armes flottant au-dessus.
// cartons : [famille, nom (invite), nom court (au sol), modèle de carton (jeu/carton.js), x, y, lacet]
export const PLAN = {
  trappe: [240, 142],
  ligne: 100, // x de la ligne de tir
  cibles: [[40, 124], [40, 222]],
  cartons: [
    ['poing', 'ARMES DE POING', 'POING', 1, 312, 84, 0.45],
    ['pm', 'PISTOLETS MITRAILLEURS', 'PM', 3, 382, 84, -0.4],
    ['fusil', 'FUSILS ET FUSILS A POMPE', 'FUSILS', 3, 452, 84, 0.35],
  ],
  echelle: 1.45, // taille des cartons (×)
  // Le bureau (rendu/bureau.js) : panneaux du mur du haut, de gauche à droite
  // (96 px chacun), avec leurs décorations [modèle, dx depuis le milieu du
  // panneau, hauteur du bas au-dessus du sol (px)]
  murs: {
    panneaux: [
      ['mur', [['cadre1', -28, 36], ['cadre4', -9, 45], ['cadre3', 10, 34], ['cadre2', 29, 42]]],
      ['murFenetre'],
      ['murPorte'],
      ['murFenetre'],
      ['mur', [['liege', -22, 22]]],
    ],
  },
  // Meubles posés au sol : [modèle, x, y (milieu de la base), lacet] ;
  // y = 0 : collé au mur du haut. « carton » : un carton du jeu (le même que
  // ceux des trésors, jeu/carton.js), son numéro de modèle en 5e.
  meubles: [
    ['casiers', 48, 0, 0],
    ['casiersEmpiles', 166, 0, 0],
    ['portemanteau', 296, 14, 0],
    ['etagere', 454, 0, 0],
    ['carton', 450, 294, 0.3, 6],
    ['carton', 422, 304, -0.35, 1],
    ['carton', 456, 262, 0.5, 3],
    ['carton', 152, 302, 0.25, 7],
  ],
  // Le ventilateur de plafond (rendu/planque.js) : [x, y] de son point au
  // sol (il pend `hauteur` px au-dessus), et sa lampe, la lumière de la pièce
  ventilateur: { x: 214, y: 236, hauteur: 46, tours: 0.9 },
};

// Taille des meubles du bureau, en blocs de 16 px [largeur x, hauteur y,
// profondeur z] (public/sprites/bureau/bureau.json, scripts/extraire-bureau.py)
export const TAILLES_BUREAU = {
  casiers: [2.658, 2.6404, 0.9567],
  casiersEmpiles: [1.8408, 2.6404, 1.0084],
  etagere: [3.0, 3.0, 0.5357],
  portemanteau: [1.003, 2.9623, 1.003],
};
const SOL3D = 0.745; // profondeur au sol → px à l'écran (rendu/modele3d.js)
const HAUT3D = 0.67; // hauteur → px à l'écran

// Un meuble du bureau : `bloc` arrête le héros (sa base), `corps` arrête les
// balles (tout ce qu'on voit de lui, hauteur comprise)
export function nouveauDecor(modele, x, y, lacet = 0, carton = 0) {
  const [l, h, p] = modele === 'carton' ? TAILLES[carton] : TAILLES_BUREAU[modele];
  const demiL = (l * 16) / 2;
  const demiP = (p * 16 * SOL3D) / 2;
  if (y === 0) y = Math.ceil(demiP) + 1; // collé au mur du haut
  const fin = modele === 'portemanteau' ? 0.3 : 1; // (un pied fin : on passe presque autour)
  return {
    sorte: 'decor',
    modele,
    carton,
    x,
    y,
    lacet,
    bloc: [x - demiL * fin, y - demiP * fin, x + demiL * fin, y + demiP * fin],
    corps: [x - demiL * fin, y - demiP - h * 16 * HAUT3D, x + demiL * fin, y + demiP],
  };
}

export const nouvelleTrappe = (x, y, apparait = false) => ({ sorte: 'trappe', x, y, ouverture: 0, cible: 0, apparition: apparait ? 0 : 1 });

// Armes d'une famille à essayer : toutes (l'essai ne les donne pas), sauf celles déjà dans la mallette, par rang
function armesAEssayer(m, numero, famille) {
  const cfg = m.cfg;
  const portees = new Set(m.mallette.objets.filter((o) => o.sorte === 'arme').map((o) => o.ref));
  return cfg.armes
    .map((A, i) => i)
    .filter((i) => !portees.has(i) && cfg.armes[i].famille === famille && cfg.armes[i].rang >= 1)
    .sort((a, b) => cfg.armes[a].rang - cfg.armes[b].rang || a - b);
}

// La planque d'avant l'étage `numero` (un « étage » d'une seule salle)
export function creerPlanque(m, numero) {
  const cfg = m.cfg;
  const P = PLAN;
  const salle = { cle: 'planque', x: 0, y: 0, type: 'planque', distance: 0, portes: { haut: null, bas: null, gauche: null, droite: null }, visitee: false, videe: true, objets: [] };
  salle.masque = creerMasque(cfg, 'carre', salle.portes);
  salle.mannequins = P.cibles;
  salle.decor = { ligne: P.ligne };
  const meubles = [nouvelleTrappe(...P.trappe)];
  for (const [famille, nom, court, carton, x, y, lacet] of P.cartons) {
    const armes = armesAEssayer(m, numero, famille);
    const T = TAILLES[carton];
    const r = (Math.max(T[0], T[2]) * 16 * P.echelle) / 2;
    meubles.push({ sorte: 'presentoir', famille, nom, court, carton, lacet, x, y, armes, i: 0, ref: armes[0] ?? null, t: Math.random() * 3, change: 0, bloc: [x - r * 0.8, y - r * 0.45, x + r * 0.8, y + r * 0.45] });
  }
  for (const [modele, x, y, lacet, carton] of P.meubles) meubles.push(nouveauDecor(modele, x, y, lacet, carton));
  salle.meubles = meubles;
  // La jauge du dé est rendue telle quelle en partant (pas de dé chargé sur les cibles)
  rangerContexte(m);
  const charges = Object.fromEntries(m.joueurs.map((P) => [P.id, P.charge]));
  return { numero, planque: true, charges, salles: new Map([[salle.cle, salle]]), cle: salle.cle, genere: true, revele: true };
}

// Présentoir à portée : passe à l'arme suivante (sens = 1) ou précédente (−1)
export function changerPresentoir(m, sens) {
  const M = m.interactif;
  if (M?.sorte !== 'presentoir' || !sens) return false;
  const n = M.armes.length;
  M.i = (((M.i + sens) % n) + n) % n;
  M.ref = M.armes[M.i];
  M.change = sens; // petit glissement de l'arme (rendu)
  return true;
}

// Où se placer pour se servir d'un meuble, et à quelle distance
function prise(M) {
  if (M.sorte === 'trappe') return M.apparition >= 1 ? [M.x, M.y + 2, 30] : null;
  if (M.sorte === 'presentoir') return M.armes.length ? [M.x, M.y + 22, 30] : null;
  if (M.sorte === 'carton') {
    const r = (Math.max(TAILLES[M.modele][0], TAILLES[M.modele][2]) * 16) / 2;
    return M.etat === 'ferme' ? [M.x, M.y + r * 0.5, r + 28] : null;
  }
  return null;
}

// Chaque image (après majSalle) : animations des meubles (une fois), puis
// pour chaque joueur : meuble à portée, descente, chute, collisions
export function majMeubles(m, dt) {
  const meubles = m.salle.descr.meubles ?? [];
  const descente = m.joueurs.some((P) => champ(m, P, 'descente'));
  for (const M of meubles) {
    if (M.sorte === 'trappe') {
      if (M.apparition < 1) {
        M.apparition = Math.min(1, M.apparition + dt / 0.9);
        if (Math.random() < 0.6) particule(m, { x: M.x + (Math.random() - 0.5) * 40, y: M.y + (Math.random() - 0.5) * 24, vx: (Math.random() - 0.5) * 30, vy: -10 - Math.random() * 20, vie: 0.5, couleur: Math.random() < 0.5 ? '#6b5d52' : '#9a8a78', frein: 3 });
        if (M.apparition >= 1) {
          m.secousse = Math.max(m.secousse, 3);
          m.evenements.push({ type: 'porteFerme' });
        }
      }
      // Elle s'entrouvre quand un héros approche (on voit la lueur dessous)
      const pres = M.apparition >= 1 && m.joueurs.some((P) => Math.hypot(P.joueur.x - M.x, P.joueur.y - M.y) < 34);
      const cible = descente ? 1 : pres ? 0.18 : 0;
      M.ouverture += (cible - M.ouverture) * (1 - Math.exp(-dt * (descente ? 9 : 6)));
    }
    if (M.sorte === 'carton') majCarton(m, M, dt);
    else if (M.t != null) M.t += dt;
    if (M.change) M.change -= Math.sign(M.change) * Math.min(Math.abs(M.change), dt * 7);
  }

  majSauts(m, dt);
  pourChaque(m, (P) => majMeublesJoueur(m, P, meubles, dt));
}

function majMeublesJoueur(m, P, meubles, dt) {
  const j = P.joueur;
  // Meuble à portée (sauf si un objet au sol est plus près)
  m.interactif = null;
  if (!m.descente && !m.chute && !m.perdu && !P.aTerre) {
    let proche = Infinity;
    for (const M of meubles) {
      const p = prise(M);
      if (!p) continue;
      const d = Math.hypot(j.x - p[0], j.y - p[1]);
      if (d < p[2] && d < proche) {
        proche = d;
        m.interactif = M;
      }
    }
    if (m.interactif && m.aPortee) {
      const p = prise(m.interactif);
      if (Math.hypot(m.aPortee.x - j.x, m.aPortee.y - j.y) < Math.hypot(p[0] - j.x, p[1] - j.y)) m.interactif = null;
      else m.aPortee = null;
    }
  }

  // Descente : le héros va au milieu de la trappe, puis s'y enfonce ; le
  // groupe change d'étage avec lui
  const D = m.descente;
  if (D) {
    D.t += dt;
    const T = D.trappe;
    const u = Math.min(1, D.t / 0.3);
    j.x = D.x0 + (T.x - D.x0) * u;
    j.y = D.y0 + (T.y + 3 - D.y0) * u;
    j.vx = j.vy = 0;
    if (D.t > 0.3) j.z = -Math.pow((D.t - 0.3) / 0.5, 2) * 34;
    if (D.t > 0.85 && !m.changerEtage) m.changerEtage = true;
  }

  // Chute en arrivant : il tombe du plafond et atterrit dans la poussière
  const C = m.chute;
  if (C) {
    C.v += 700 * dt;
    j.z -= C.v * dt;
    j.vx = j.vy = 0;
    if (j.z <= 0) {
      j.z = 0;
      m.chute = null;
      m.secousse = Math.max(m.secousse, 4);
      m.evenements.push({ type: 'atterrit' });
      effet(m, m.cfg.poussiere.atterrissage, j.x, j.y, -1);
      effet(m, m.cfg.poussiere.atterrissage, j.x, j.y, 1);
    }
  }

  bloquerMeubles(m, j, meubles);
}

// Le héros j ne traverse pas les meubles (cercle contre rectangle) ; en
// ligne, l'invité s'en sert aussi pour son héros calculé chez lui
export function bloquerMeubles(m, j, meubles) {
  const r = m.cfg.joueur.rayon;
  for (const M of meubles) {
    const b = M.bloc;
    if (!b) continue;
    const px = Math.max(b[0], Math.min(b[2], j.x));
    const py = Math.max(b[1], Math.min(b[3], j.y));
    const ex = j.x - px;
    const ey = j.y - py;
    const d = Math.hypot(ex, ey);
    if (d >= r) continue;
    if (d > 0) {
      j.x = px + (ex / d) * r;
      j.y = py + (ey / d) * r;
    } else {
      // dedans : sortie par le côté le plus proche
      const sorties = [[b[0] - r - j.x, 0], [b[2] + r - j.x, 0], [0, b[1] - r - j.y], [0, b[3] + r - j.y]];
      const [sx, sy] = sorties.sort((a, c) => Math.abs(a[0] + a[1]) - Math.abs(c[0] + c[1]))[0];
      j.x += sx;
      j.y += sy;
    }
  }
}

// Touche d'action sur le meuble à portée ; rend le nom du son à jouer
export function interagir(m) {
  const M = m.interactif;
  if (!M) return null;
  const j = m.joueur;
  const cfg = m.cfg;
  if (M.sorte === 'trappe') {
    m.descente = { t: 0, trappe: M, x0: j.x, y0: j.y };
    j.roulade = null;
    m.interactif = null;
    return 'porteOuvre';
  }
  if (M.sorte === 'carton') return ouvrirCarton(m, M);
  if (M.sorte === 'presentoir') {
    if (m.essai === M.ref) {
      m.essai = null; // reposée (majArme reprend une arme de la mallette)
      return 'changeArme';
    }
    m.essai = M.ref;
    m.arme.chargeurs[M.ref] = cfg.armes[M.ref].chargeur;
    changerArme(m, m.arme, M.ref); // (son bruit : l'événement changeArme)
    return null;
  }
  return null;
}

// En partant de la planque : l'arme essayée reste ici, chargeurs pleins,
// jauge du dé et effet du dé comme en arrivant
function quitterPlanque(m) {
  pourChaque(m, (P) => {
    m.essai = null;
    m.arme.chargeurs = m.cfg.armes.map((A) => A.chargeur);
    m.arme.recharge = 0;
    m.charge = m.etage.charges?.[P.id] ?? m.charge;
    m.chance = null;
  });
}

// La trappe franchie (ou F2 › étage suivant) : planque → 1re salle de l'étage ;
// boss vaincu → planque (ou étage suivant, selon CONFIG.planque.entreEtages)
export function suite(m) {
  const cfg = m.cfg;
  const E = m.etage;
  m.changerEtage = false;
  pourChaque(m, () => (m.descente = null));
  if (E.planque) {
    quitterPlanque(m);
    m.etage = creerEtage(cfg, E.numero);
  } else if (cfg.planque.entreEtages) m.etage = creerPlanque(m, E.numero + 1);
  else m.etage = creerEtage(cfg, E.numero + 1);
  entrerSalle(m, m.etage.cle, null);
  // Tout le groupe tombe du plafond (en léger décalé)
  pourChaque(m, (P) => {
    P.joueur.z = cfg.planque.chute + m.joueurs.indexOf(P) * 14;
    m.chute = { v: 0 };
  });
}

// Début de partie : dans la planque, d'avant l'étage 1
export function entrerPlanque(m) {
  m.etage = creerPlanque(m, 1);
  entrerSalle(m, m.etage.cle, null);
}
