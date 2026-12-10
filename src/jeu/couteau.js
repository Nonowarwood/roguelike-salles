// Le couteau (à la Resident Evil 4), toujours sur soi, à part de la mallette
// (CONFIG.couteau, touche V : touches.js couteau) :
//  - un coup rapide en arc devant le viseur : il touche chaque ennemi de
//    l'arc une fois (dégâts, recul), les mannequins et les cartons fermés ;
//    l'arme à feu se range le temps du coup (jeu/arme.js) ;
//  - la parade, au début du coup : une bulle ennemie qui arrive dans l'arc
//    est renvoyée vers le viseur (une balle du héros : genre 'renvoi') ; un
//    coup au contact est paré (jeu/ennemis.js blesserJoueur → parer) et
//    l'ennemi est sonné ; un bref arrêt sur image, un éclat ;
//  - l'usure : chaque ennemi touché, chaque parade ; à 0 il casse (V ne
//    fait plus rien qu'un refus) ;
//  - à l'établi (m.interactif), V le répare avec la cagnotte.
// État : P.couteau = { usure, t (depuis le début du coup, null au repos),
// angle, touches (ennemis déjà touchés), attente, refus, pare (dernière
// parade, m.temps), casse (m.temps) }.

import { particule, nombre, nouvelId, impact } from './particules.js';
import { toucherEnnemi, ennemiTouchable, gabarit } from './ennemis.js';
import { toucherMannequin, mannequinTouchable } from './mannequin.js';
import { boiteCarton, toucherCarton } from './carton.js';

export function creerCouteau(cfg) {
  return { usure: cfg.couteau.usure.max, t: null, angle: 0, touches: [], attente: 0, refus: 0, pare: -9, casse: -9 };
}

// Le centre du coup : le milieu du corps du héros
const centre = (j) => [j.x, j.y - 10 - (j.z ?? 0)];
// Écart d'angle (−π à π)
const ecart = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// P : le joueur (m.P), j : son héros, c : ses commandes de l'image
export function majCouteau(m, P, j, c, dt) {
  const K = m.cfg.couteau;
  const C = (P.couteau ??= creerCouteau(m.cfg));
  C.attente = Math.max(0, C.attente - dt);
  C.refus = Math.max(0, C.refus - dt * 3);
  if (C.t != null && (C.t += dt) >= K.duree) C.t = null;

  if (c.couteau && !m.perdu && !P.aTerre) {
    const M = m.interactif;
    if (M?.sorte === 'etabli' && C.usure < K.usure.max) reparer(m, C, M);
    else if (C.usure <= 0) {
      C.refus = 1;
      m.evenements.push({ type: 'refus' });
    } else if (C.attente <= 0 && !j.roulade) {
      const [x, y] = centre(j);
      C.t = 0;
      C.angle = Math.atan2(c.cy - y, c.cx - x);
      C.touches = [];
      C.attente = K.recharge;
      m.evenements.push({ type: 'couteau' });
      impact(m, 'lame', x + Math.cos(C.angle) * 12, y + Math.sin(C.angle) * 12, C.angle, { tireur: P.id });
    }
  }
  if (C.t == null) return;
  const [x, y] = centre(j);
  const dans = (px, py, marge = 0) => Math.hypot(px - x, py - y) < K.portee + marge && Math.abs(ecart(Math.atan2(py - y, px - x), C.angle)) < K.arc;

  // Parade : les bulles qui arrivent dans l'arc repartent vers le viseur
  if (C.t < K.parade) {
    for (const p of m.projectiles) {
      if (p.fini || !dans(p.x, p.y, p.r + 4)) continue;
      p.fini = true;
      const a = C.angle;
      const R = K.renvoi;
      m.balles.push({ id: nouvelId(), x: p.x, y: p.y, vx: Math.cos(a) * R.vitesse, vy: Math.sin(a) * R.vitesse, vitesse: R.vitesse, portee: R.portee, parcouru: 0, degats: R.degats, angle: a, teinte: null, tireur: P.id, crit: false, touches: [], genre: 'renvoi', r: p.r });
      parade(m, C, p.x, p.y);
      if (C.usure <= 0) return;
    }
  }

  // Le coup : chaque ennemi de l'arc une fois
  if (C.t >= K.frappe[0] && C.t <= K.frappe[1]) {
    const vx = Math.cos(C.angle) * K.recul;
    const vy = Math.sin(C.angle) * K.recul;
    for (const e of m.ennemis) {
      if (!ennemiTouchable(e) || C.touches.includes(e.id)) continue;
      const G = gabarit(m.cfg, e).corps;
      const ex = e.x + G[0] + G[2] / 2;
      const ey = e.y + G[1] + G[3] / 2;
      if (!dans(ex, ey, Math.min(G[2], G[3]) / 2)) continue;
      C.touches.push(e.id);
      toucherEnnemi(m, e, K.degats, vx, vy);
      impact(m, 'chair', ex, ey, C.angle + Math.PI, { gros: true });
      m.gel = Math.max(m.gel, 0.035); // (le coup se sent)
      user(m, C, K.usure.coup);
      if (C.usure <= 0) return;
    }
    const B = m.cfg.mannequin.corps;
    for (const mq of m.mannequins) {
      if (!mannequinTouchable(mq) || C.touches.includes(mq)) continue;
      if (!dans(mq.x + B[0] + B[2] / 2, mq.y + B[1] + B[3] / 2, B[2] / 2)) continue;
      C.touches.push(mq);
      toucherMannequin(m, mq, K.degats, vx);
      impact(m, 'chair', mq.x, mq.y + B[1] + B[3] / 2, C.angle + Math.PI, { gros: true });
    }
    for (const Kc of m.salle.descr?.meubles ?? []) {
      if (Kc.sorte !== 'carton' || Kc.etat !== 'ferme' || Kc.z > 0 || C.touches.includes(Kc)) continue;
      const [x0, y0, x1, y1] = boiteCarton(Kc);
      if (!dans((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2)) continue;
      C.touches.push(Kc);
      toucherCarton(m, Kc, K.degats, vx);
    }
  }
}

// Un coup au contact pendant la parade (jeu/ennemis.js blesserJoueur), venu
// de (ox, oy) : paré si l'ennemi qui frappe est dans l'arc ; il est sonné et
// repoussé. Rend vrai si le coup est paré.
export function parer(m, ox, oy) {
  const P = m.P;
  const C = P?.couteau;
  const K = m.cfg.couteau;
  if (!C || C.t == null || C.t >= K.parade || C.usure <= 0) return false;
  const [x, y] = centre(m.joueur);
  if (Math.abs(ecart(Math.atan2(oy - y, ox - x), C.angle)) > K.arc + 0.4) return false;
  // L'ennemi qui frappe : le plus proche d'où vient le coup
  let e = null;
  let dmin = 26;
  for (const f of m.ennemis) {
    const d = Math.hypot(f.x - ox, f.y - oy);
    if (ennemiTouchable(f) && d < dmin) {
      dmin = d;
      e = f;
    }
  }
  if (!e) return false;
  e.sonne = K.sonne;
  const a = Math.atan2(e.y - y, e.x - x);
  e.kx = (e.kx ?? 0) + Math.cos(a) * K.recul * 1.4;
  e.ky = (e.ky ?? 0) + Math.sin(a) * K.recul * 1.4;
  e.flash = 0.1;
  parade(m, C, (x + e.x) / 2, (y + e.y - 10) / 2);
  return true;
}

// Une parade réussie : l'éclat, l'arrêt sur image, l'usure
function parade(m, C, x, y) {
  C.pare = m.temps;
  impact(m, 'parade', x, y, C.angle);
  m.evenements.push({ type: 'parade' });
  m.gel = Math.max(m.gel, 0.07);
  m.secousse = Math.max(m.secousse, 3);
  for (let i = 0; i < 8; i++) {
    const a = C.angle + (Math.random() - 0.5) * 1.6;
    const v = 70 + Math.random() * 80;
    particule(m, { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vie: 0.15 + Math.random() * 0.12, couleur: i % 2 ? '#ffffff' : '#3dff7f', frein: 6 });
  }
  user(m, C, m.cfg.couteau.usure.parade);
}

// Le couteau s'use ; à 0, il casse (des éclats de lame)
function user(m, C, n) {
  C.usure = Math.max(0, C.usure - n);
  if (C.usure > 0) return;
  C.t = null;
  C.casse = m.temps;
  const j = m.joueur;
  m.evenements.push({ type: 'casse' });
  nombre(m, j.x, j.y - 34, 'COUTEAU CASSE', '#ff4d5e');
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * Math.PI * 2;
    particule(m, { x: j.x + Math.cos(C.angle) * 8, y: j.y - 10 + Math.sin(C.angle) * 8, vx: Math.cos(a) * 70, vy: Math.sin(a) * 70 - 30, vie: 0.4, couleur: i % 2 ? '#d8dee8' : '#8a93a6', gravite: 200, frein: 2 });
  }
}

// À l'établi (ou à l'atelier de l'ordinateur de la planque : jeu/ordi.js) :
// le couteau remis à neuf, `prix` $ par point d'usure
export function reparer(m, C, M) {
  const K = m.cfg.couteau;
  const prix = prixReparation(m.cfg, C);
  if (m.argent < prix) {
    M.refus = 1;
    C.refus = 1;
    m.evenements.push({ type: 'refus' });
    return;
  }
  m.argent -= prix;
  C.usure = K.usure.max;
  M.change = 1;
  m.evenements.push({ type: 'achat' });
  const j = m.joueur;
  nombre(m, j.x, j.y - 34, 'COUTEAU REPARE', '#3dff7f');
  for (let k = 0; k < 14; k++) {
    const a = Math.random() * Math.PI * 2;
    const v = 30 + Math.random() * 50;
    particule(m, { x: M.x + (Math.random() - 0.5) * 24, y: M.y - 22, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, vie: 0.5, couleur: k % 3 ? '#3dff7f' : '#ffffff', gravite: 120, frein: 2 });
  }
}

export const prixReparation = (cfg, C) => Math.ceil((cfg.couteau.usure.max - C.usure) * cfg.couteau.prix);
