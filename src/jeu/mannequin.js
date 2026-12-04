// La cible d'entraînement (le mannequin de tir, CONFIG.mannequin) : elle encaisse,
// affiche ses dégâts et ses DPS, s'effondre à 0 PV puis se relève au bout de
// quelques secondes. Elle regarde toujours le héros.

import { particule, nombre } from './particules.js';

export function creerMannequin(x, y, pv) {
  return { x, y, pv, etat: 'repos', t: 0, secoue: 0, sens: 1, barre: 0, salve: null, regard: -1, flash: 0 };
}

// Image à montrer : [planche, numéro].
export function imageMannequin(mq, cfg, temps) {
  const C = cfg.mannequin;
  const R = C.planches.repos;
  const M = C.planches.mort;
  switch (mq.etat) {
    case 'casse':
      return ['mort', Math.min(M.images - 1, Math.floor(mq.t * M.fps))];
    case 'remonte':
      return ['mort', Math.max(0, M.images - 1 - Math.floor(mq.t * C.releve))];
    case 'touche':
      if (C.planches.touche) return ['touche', Math.min(C.planches.touche.images - 1, Math.floor(mq.t * C.planches.touche.fps))];
      return ['repos', 0];
    default:
      return ['repos', Math.floor(temps * R.fps) % R.images];
  }
}

export const mannequinTouchable = (mq) => mq.etat === 'repos' || mq.etat === 'touche';

export function toucherMannequin(m, mq, degats, vx) {
  // Les dégâts vraiment infligés remplissent la jauge du dé
  m.charge = Math.min(m.cfg.de.charge, m.charge + Math.min(degats, mq.pv));
  mq.pv = Math.max(0, mq.pv - degats);
  mq.barre = 2;
  mq.secoue = 0.08;
  mq.flash = m.cfg.mannequin.flash;
  mq.sens = vx >= 0 ? 1 : -1;
  // Salve en cours (pour les DPS) : s'arrête après 1,5 s sans coup.
  if (!mq.salve || m.temps - mq.salve.dernier > 1.5) mq.salve = { debut: m.temps, dernier: m.temps, total: 0 };
  mq.salve.dernier = m.temps;
  mq.salve.total += degats;
  const C = m.cfg.mannequin;
  nombre(m, mq.x, mq.y - C.hauteur - 4, String(degats));
  for (let i = 0; i < 4; i++) {
    const a = Math.atan2(0, -mq.sens) + (Math.random() - 0.5) * 1.8;
    const v = 40 + Math.random() * 50;
    particule(m, { x: mq.x - mq.sens * 6, y: mq.y - C.hauteur * 0.55 + (Math.random() - 0.5) * 12, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, vie: 0.35 + Math.random() * 0.2, couleur: C.eclats[Math.floor(Math.random() * C.eclats.length)], taille: Math.random() < 0.3 ? 2 : 1, gravite: 260, frein: 2 });
  }
  if (mq.pv <= 0) {
    mq.etat = 'casse';
    mq.t = 0;
    m.evenements.push({ type: 'meurt' });
    m.secousse = Math.max(m.secousse, 3);
    return;
  }
  mq.etat = 'touche';
  mq.t = 0;
  m.evenements.push({ type: 'chair' });
}

export function majMannequin(m, mq, dt) {
  const C = m.cfg.mannequin;
  const M = C.planches.mort;
  mq.t += dt;
  mq.secoue = Math.max(0, mq.secoue - dt);
  mq.flash = Math.max(0, mq.flash - dt);
  mq.barre = Math.max(0, mq.barre - dt);
  // Il regarde le héros (pas pendant qu'il est à terre)
  const dx = m.joueur.x - mq.x;
  if ((mq.etat === 'repos' || mq.etat === 'touche') && Math.abs(dx) > 4) mq.regard = Math.sign(dx);
  if (mq.etat === 'touche' && mq.t >= C.touche) {
    mq.etat = 'repos';
    mq.t = 0;
  } else if (mq.etat === 'casse' && mq.t >= M.images / M.fps + C.reparation) {
    mq.etat = 'remonte';
    mq.t = 0;
    m.evenements.push({ type: 'remonte' });
  } else if (mq.etat === 'remonte' && mq.t * C.releve >= M.images) {
    mq.etat = 'repos';
    mq.t = 0;
    mq.pv = C.pv;
    mq.salve = null;
  }
}

// DPS de la salve en cours (null s'il n'y en a pas de récente).
export function dpsMannequin(m, mq) {
  const s = mq.salve;
  if (!s || m.temps - s.dernier > 2.5) return null;
  const duree = Math.max(0.5, s.dernier - s.debut);
  return { total: s.total, dps: s.total / duree };
}
