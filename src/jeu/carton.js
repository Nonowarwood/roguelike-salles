// Les cartons (CONFIG.cartons ; dessin : rendu/carton.js et rendu/planque.js).
// Dans les salles au trésor et la salle dorée, chaque objet attend dans son
// carton, au clin d'œil de Metal Gear. Deux façons de l'en sortir :
//  - tirer dessus : il encaisse (il tremble, des bouts de carton volent),
//    puis crève et reste écrasé au sol ;
//  - la touche d'action (celle de la mallette) : ses rabats s'ouvrent.
// L'objet saute alors dehors, devant le carton, et retombe au sol (on le
// prend comme d'habitude).
//
// carton = { sorte: 'carton', x, y (milieu de la base), modele, lacet,
//   contenu: [objets], etat: 'ferme' | 'ouvre' | 'ouvert' | 'casse', pv,
//   secoue, flash, t, bloc }

import { particule } from './particules.js';

// Taille de chaque modèle, en blocs de 16 px [x, hauteur, z]
// (scripts/extraire-cartons.py, public/sprites/cartons/cartons.json)
export const TAILLES = [[1, 0.5, 1], [1, 0.9375, 1], [1, 0.9375, 1.5], [1, 0.625, 1.375], [0.6875, 2, 0.6875], [0.75, 0.25, 1.25], [1.5, 1.4375, 1.5], [1.25, 0.375, 1.375]];

const BRUN = ['#c39a66', '#a67d58', '#8a6444', '#e8dcc4', '#d9c49e'];

// Le carton d'un objet : un grand pour une arme, moyen pour un soin, plat
// pour le reste (cœur, jauge, extension)
export function nouveauCarton(cfg, x, y, contenu) {
  const C = cfg.cartons;
  const o = contenu[0];
  const liste = o?.sorte === 'arme' ? C.modeles.arme : o?.sorte === 'soin' ? C.modeles.soin : C.modeles.petit;
  const modele = liste[Math.floor(Math.random() * liste.length)];
  const T = TAILLES[modele];
  const r = (Math.max(T[0], T[2]) * 16) / 2;
  // Tourné d'un côté ou de l'autre, jamais tout à fait de face
  const lacet = (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.4);
  return { sorte: 'carton', x, y, modele, lacet, contenu, etat: 'ferme', pv: C.pv, secoue: 0, flash: 0, sens: 1, t: 0, bloc: [x - r * 0.8, y - r * 0.45, x + r * 0.8, y + r * 0.45] };
}

// Boîte touchée par les balles : [x0, y0, x1, y1]
export function boiteCarton(K) {
  const T = TAILLES[K.modele];
  const r = (Math.max(T[0], T[2]) * 16) / 2;
  return [K.x - r * 0.85, K.y - T[1] * 16 * 0.67 - r * 0.7, K.x + r * 0.85, K.y + r * 0.7];
}

// Fait sortir les objets : ils sautent devant le carton et retombent
function liberer(m, K) {
  const T = TAILLES[K.modele];
  const devant = (Math.max(T[0], T[2]) * 16) / 2 + 12;
  const n = K.contenu.length;
  const d = m.salle.descr;
  K.contenu.forEach((o, i) => {
    const x = K.x + (i - (n - 1) / 2) * 22 + (Math.random() - 0.5) * 6;
    const y = Math.min(m.salle.H - 14, K.y + devant);
    Object.assign(o, { x, y, dx: x - m.salle.W / 2, dy: y - m.salle.H / 2, saut: { t: 0, x0: K.x, y0: K.y - 4, x1: x, y1: y } });
    d.objets.push(o);
  });
  m.objets = d.objets;
  K.contenu = [];
}

function eclats(m, K, n, force) {
  const T = TAILLES[K.modele];
  const h = T[1] * 16 * 0.67;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6;
    const v = (40 + Math.random() * 70) * force;
    particule(m, { x: K.x + (Math.random() - 0.5) * 14, y: K.y - h * Math.random(), vx: Math.cos(a) * v, vy: Math.sin(a) * v, vie: 0.5 + Math.random() * 0.5, couleur: BRUN[Math.floor(Math.random() * BRUN.length)], taille: Math.random() < 0.4 ? 2 : 1, gravite: 300, frein: 1.5 });
  }
}

// Une balle (ou autre) le touche
export function toucherCarton(m, K, degats, vx) {
  if (K.etat !== 'ferme') return;
  K.pv -= degats;
  K.secoue = 1;
  K.flash = 0.06;
  K.sens = vx >= 0 ? 1 : -1;
  eclats(m, K, 3, 0.7);
  if (K.pv > 0) {
    m.evenements.push({ type: 'carton' });
    return;
  }
  // Crevé : il s'aplatit, les morceaux volent, l'objet saute dehors
  K.etat = 'casse';
  K.t = 0;
  K.bloc = null;
  eclats(m, K, 26, 1.4);
  m.secousse = Math.max(m.secousse, 2.5);
  m.evenements.push({ type: 'cartonCasse' });
  liberer(m, K);
}

// Touche d'action : il s'ouvre
export function ouvrirCarton(m, K) {
  if (K.etat !== 'ferme') return null;
  K.etat = 'ouvre';
  K.t = 0;
  return 'cartonOuvre';
}

// Chaque image (jeu/planque.js, majMeubles)
export function majCarton(m, K, dt) {
  K.t += dt;
  K.secoue = Math.max(0, K.secoue - dt * 5);
  K.flash = Math.max(0, K.flash - dt);
  if (K.etat === 'ouvre' && K.t > 0.16 && K.contenu.length) {
    eclats(m, K, 6, 0.6);
    liberer(m, K);
  }
  if (K.etat === 'ouvre' && K.t > 0.45) K.etat = 'ouvert';
}

// Pose du carton à dessiner (rendu) : { etat du modèle, lacet, ecrase, etire, penche, flash }
export function poseCarton(K) {
  const s = K.secoue;
  const tremble = s > 0 ? Math.sin(K.t * 70) * s : 0;
  const pose = { lacet: K.lacet + tremble * 0.06, ecrase: 1 - s * 0.12, etire: 1 + s * 0.06, penche: -K.sens * s * 0.12, flash: K.flash > 0 ? 1 : 0 };
  if (K.etat === 'ferme') return { modele: 'ferme', ...pose };
  if (K.etat === 'casse') {
    // Écrasé au sol : il s'affaisse vite
    const u = Math.min(1, K.t / 0.18);
    return { modele: 'ouvert', ...pose, ecrase: 1 - 0.72 * u, etire: 1 + 0.15 * u };
  }
  // S'ouvre : il se tasse, puis les rabats jaillissent (et il rebondit un peu)
  const t = K.t;
  if (K.etat === 'ouvre' && t < 0.14) return { modele: 'ferme', ...pose, ecrase: 1 - (t / 0.14) * 0.16, etire: 1 + (t / 0.14) * 0.06 };
  const u = Math.min(1, (t - 0.14) / 0.3);
  const rebond = K.etat === 'ouvre' ? Math.sin(u * Math.PI) * 0.14 * (1 - u) + (1 - u) * 0.05 : 0;
  return { modele: 'ouvert', ...pose, ecrase: 1 + rebond, etire: 1 - rebond * 0.4 };
}

// Les objets qui sortent d'un carton : leur saut (jeu/etage.js ne les laisse
// pas prendre avant qu'ils soient retombés)
export function majSauts(m, dt) {
  for (const o of m.objets) {
    const S = o.saut;
    if (!S) continue;
    S.t += dt;
    const u = Math.min(1, S.t / 0.42);
    o.x = S.x0 + (S.x1 - S.x0) * u;
    o.y = S.y0 + (S.y1 - S.y0) * u;
    o.haut = Math.sin(u * Math.PI) * 22;
    if (u >= 1) {
      o.saut = null;
      o.haut = 0;
      for (let i = 0; i < 5; i++) particule(m, { x: o.x + (Math.random() - 0.5) * 8, y: o.y, vx: (Math.random() - 0.5) * 40, vy: -Math.random() * 20, vie: 0.3, couleur: '#9a8a78', frein: 4 });
    }
  }
}
