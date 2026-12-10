// Les cartons (CONFIG.cartons ; dessin : rendu/carton.js et rendu/planque.js).
// Dans les salles au trésor et la salle dorée, chaque objet attend dans son
// carton, au clin d'œil de Metal Gear. Deux façons de l'en sortir :
//  - tirer dessus : il encaisse (il tremble, des bouts de carton volent),
//    puis crève et reste écrasé au sol ;
//  - la touche d'action (celle de la mallette) : ses rabats s'ouvrent.
// L'objet saute alors dehors, devant le carton, et retombe au sol (on le
// prend comme d'habitude).
//
// Un carton peut aussi tomber du plafond (cartonDuCiel : récompense d'un
// défi, d'un mini-boss) : son ombre grandit au sol, il s'écrase au milieu de
// la salle. Celui du défi est plein de billets (contenu { sorte: 'argent',
// valeur }) : il en crache un à chaque balle, puis les lâche tous en crevant ;
// il ne s'ouvre pas à la main (`tirSeul`).
//
// carton = { sorte: 'carton', x, y (milieu de la base), modele, lacet,
//   contenu: [objets], etat: 'ferme' | 'ouvre' | 'ouvert' | 'casse', pv,
//   secoue, flash, t, bloc, echelle?, z? (hauteur en tombant), vz?, tirSeul? }

import { particule } from './particules.js';
import { lacherArgent } from './argent.js';
import { libererCases } from './couverture.js';

// Taille de chaque modèle, en blocs de 16 px [x, hauteur, z]
// (scripts/extraire-cartons.py, public/sprites/cartons/cartons.json)
export const TAILLES = [[1, 0.5, 1], [1, 0.9375, 1], [1, 0.9375, 1.5], [1, 0.625, 1.375], [0.6875, 2, 0.6875], [0.75, 0.25, 1.25], [1.5, 1.4375, 1.5], [1.25, 0.375, 1.375]];

const BRUN = ['#c39a66', '#a67d58', '#8a6444', '#e8dcc4', '#d9c49e'];
const OR = ['#e8a830', '#ffd65c', '#96581a', '#fff6c4', '#c98a2a']; // (cartons à récompense)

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

// Demi-largeur au sol et hauteur à l'écran d'un carton (px)
export const rayonCarton = (K) => (Math.max(TAILLES[K.modele][0], TAILLES[K.modele][2]) * 16 * (K.echelle ?? 1)) / 2;
export const hautCarton = (K) => TAILLES[K.modele][1] * 16 * 0.67 * (K.echelle ?? 1);

// Un carton qui tombe du plafond et s'écrase en (x, y) : `chute` px de haut
export function cartonDuCiel(cfg, x, y, contenu, { modele = null, echelle = 1, pv = null, chute = 240, tirSeul = false } = {}) {
  const K = nouveauCarton(cfg, x, y, contenu);
  if (modele != null) K.modele = modele;
  K.echelle = echelle;
  if (pv) K.pv = pv;
  K.z = chute;
  K.vz = 0;
  K.tirSeul = tirSeul;
  K.lacet = (Math.random() < 0.5 ? -1 : 1) * (0.15 + Math.random() * 0.3);
  const r = rayonCarton(K);
  K.posee = [x - r * 0.8, y - r * 0.45, x + r * 0.8, y + r * 0.45]; // (son bloc une fois au sol)
  K.bloc = null;
  return K;
}

// Boîte touchée par les balles : [x0, y0, x1, y1]
export function boiteCarton(K) {
  const r = rayonCarton(K);
  return [K.x - r * 0.85, K.y - hautCarton(K) - r * 0.7, K.x + r * 0.85, K.y + r * 0.7];
}

// Fait sortir les objets : ils sautent devant le carton et retombent
function liberer(m, K) {
  const devant = rayonCarton(K) + 12;
  // Les billets jaillissent de partout
  for (const o of K.contenu.filter((o) => o.sorte === 'argent')) lacherArgent(m, K.x, K.y - hautCarton(K) / 2, o.valeur, o.billets ?? null, 1.8);
  const objets = K.contenu.filter((o) => o.sorte !== 'argent');
  const n = objets.length;
  const d = m.salle.descr;
  objets.forEach((o, i) => {
    const x = K.x + (i - (n - 1) / 2) * 22 + (Math.random() - 0.5) * 6;
    const y = Math.min(m.salle.H - 14, K.y + devant);
    Object.assign(o, { x, y, dx: x - m.salle.W / 2, dy: y - m.salle.H / 2, saut: { t: 0, x0: K.x, y0: K.y - 4, x1: x, y1: y } });
    if (!Number.isFinite(o.t)) o.t = Math.random() * 3; // (son horloge : les objets 3D tournent avec ; jamais NaN)
    d.objets.push(o);
  });
  m.objets = d.objets;
  K.contenu = [];
}

function eclats(m, K, n, force) {
  const h = hautCarton(K);
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6;
    const v = (40 + Math.random() * 70) * force;
    particule(m, { x: K.x + (Math.random() - 0.5) * 14, y: K.y - h * Math.random(), vx: Math.cos(a) * v, vy: Math.sin(a) * v, vie: 0.5 + Math.random() * 0.5, couleur: (K.couverture ? BRUN : OR)[Math.floor(Math.random() * (K.couverture ? BRUN : OR).length)], taille: Math.random() < 0.4 ? 2 : 1, gravite: 300, frein: 1.5 });
  }
}

// Une balle (ou autre) le touche
export function toucherCarton(m, K, degats, vx) {
  if (K.etat !== 'ferme' || K.z > 0) return;
  K.pv -= degats;
  K.secoue = 1;
  K.flash = 0.06;
  K.sens = vx >= 0 ? 1 : -1;
  eclats(m, K, 3, 0.7);
  // Plein de billets : il en crache un à chaque balle
  const A = K.contenu.find((o) => o.sorte === 'argent');
  if (A && A.valeur > 1 && K.pv > 0) {
    A.valeur -= 1;
    lacherArgent(m, K.x, K.y - hautCarton(K), 1, 1, 1.4);
  }
  if (K.pv > 0) {
    m.evenements.push({ type: 'carton' });
    return;
  }
  // Crevé : il s'aplatit, les morceaux volent, l'objet saute dehors
  K.etat = 'casse';
  K.t = 0;
  K.bloc = null;
  libererCases(m, K); // (couverture : ses cases redeviennent du sol)
  eclats(m, K, 26, 1.4);
  m.secousse = Math.max(m.secousse, 2.5);
  m.evenements.push({ type: 'cartonCasse' });
  liberer(m, K);
}

// Touche d'action : il s'ouvre
export function ouvrirCarton(m, K) {
  if (K.etat !== 'ferme' || K.tirSeul || K.z > 0) return null;
  K.etat = 'ouvre';
  K.t = 0;
  return 'cartonOuvre';
}

// Chaque image (jeu/planque.js, majMeubles)
export function majCarton(m, K, dt) {
  K.t += dt;
  // Il tombe du plafond, et s'écrase au sol
  if (K.z > 0) {
    K.vz += 900 * dt;
    K.z -= K.vz * dt;
    if (K.z <= 0) {
      K.z = 0;
      K.bloc = K.posee;
      K.secoue = 1;
      m.secousse = Math.max(m.secousse, 6);
      m.evenements.push({ type: 'atterrit' }, { type: 'cartonCasse' });
      const r = rayonCarton(K);
      for (let i = 0; i < 26; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 40 + Math.random() * 90;
        particule(m, { x: K.x + Math.cos(a) * r, y: K.y + Math.sin(a) * r * 0.45, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.45 - 10, vie: 0.4 + Math.random() * 0.3, couleur: Math.random() < 0.5 ? '#6b5d52' : '#9a8a78', taille: Math.random() < 0.4 ? 2 : 1, frein: 3 });
      }
    }
  }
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
  const pose = { dore: !K.couverture, lacet: K.lacet + tremble * 0.06, ecrase: 1 - s * 0.12, etire: 1 + s * 0.06, penche: -K.sens * s * 0.12, flash: K.flash > 0 ? 1 : 0, echelle: K.echelle ?? 1 };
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
