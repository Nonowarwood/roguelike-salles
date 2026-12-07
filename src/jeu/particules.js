// Petites choses qui ne servent qu'à l'œil : étincelles, poussière, éclats,
// douilles, chiffres de dégâts.

import { murEn } from './forme.js';

const MAX_PARTICULES = 300;

// Numéro unique d'un ennemi, d'une balle, d'un projectile : en ligne, les
// invités suivent ainsi chacun d'un état reçu à l'autre (reseau/invite.js)
let dernierId = 0;
export const nouvelId = () => ++dernierId;
const MAX_DOUILLES = 80;

// p : { x, y, vx, vy, vie, couleur, taille, frein, gravite }
export function particule(m, p) {
  if (m.particules.length >= MAX_PARTICULES) m.particules.shift();
  m.particules.push({ frein: 0, gravite: 0, taille: 1, ...p, vieMax: p.vie });
}

// Douille éjectée : position au sol (x, y) et hauteur z ; elle rebondit puis reste.
// sorte : 'flechette' (la fléchette en mousse qui retombe), 'cartouche' (fusil
// à pompe) : rendu/tirs.js
export function douille(m, x, y, z, vx, vy, vz, sorte) {
  if (m.douilles.length >= MAX_DOUILLES) m.douilles.shift();
  m.douilles.push({ x, y, z, vx, vy, vz, rebonds: 0, posee: false, t: 0, sens: Math.random() < 0.5, sorte });
}

// Impact d'un tir (rendu/tirs.js, durées : CONFIG.tirs.impacts) : genre
// (mur, chair, fin, fumee, souffle, plasma, bulle), angle (d'où il part),
// couleur (bulle, chair), r (bulle)
const MAX_IMPACTS = 60;
export function impact(m, genre, x, y, angle = 0, plus = {}) {
  m.impacts ??= [];
  if (m.impacts.length >= MAX_IMPACTS) m.impacts.shift();
  m.impacts.push({ genre, x: Math.round(x), y: Math.round(y), angle, t: 0, ...plus });
}

// Effet animé (fumée, poussière : CONFIG.effets) posé au sol en (x, y).
// `vers` : sens où part la fumée (−1 gauche, +1 droite, 0 tel quel).
export function effet(m, sorte, x, y, vers = 0, opacite = 1) {
  const E = m.cfg.effets[sorte];
  if (!E) return;
  const miroir = vers !== 0 && (E.gauche ? vers > 0 : vers < 0);
  m.effets.push({ sorte, x: Math.round(x), y: Math.round(y), t: 0, miroir, opacite });
}

export function nombre(m, x, y, texte, couleur = '#fff4c2') {
  m.nombres.push({ x: x + (Math.random() - 0.5) * 8, y, texte, couleur, t: 0, vx: (Math.random() - 0.5) * 20 });
}

export function majParticules(m, dt) {
  for (const p of m.particules) {
    p.vie -= dt;
    const f = Math.exp(-p.frein * dt);
    p.vx *= f;
    p.vy = p.vy * f + p.gravite * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  m.particules = m.particules.filter((p) => p.vie > 0);
  if (m.impacts) {
    const D = m.cfg.tirs.impacts;
    for (const i of m.impacts) i.t += dt;
    m.impacts = m.impacts.filter((i) => i.t < D[i.genre]);
  }

  const G = 520;
  for (const d of m.douilles) {
    d.t += dt;
    if (d.posee) continue;
    d.vz -= G * dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.z += d.vz * dt;
    if (d.z <= 0) {
      d.z = 0;
      d.rebonds++;
      if (d.rebonds >= 3 || Math.abs(d.vz) < 40) {
        d.posee = true;
        continue;
      }
      d.vz = -d.vz * 0.4;
      d.vx *= 0.5;
      d.vy *= 0.5;
    }
    d.x = Math.max(1, Math.min(m.salle.W - 1, d.x));
    d.y = Math.max(1, Math.min(m.salle.H - 1, d.y));
    // Dans un mur de la salle : elle rebondit dessus
    if (murEn(m, d.x, d.y)) {
      d.x -= d.vx * dt;
      d.y -= d.vy * dt;
      d.vx = -d.vx * 0.5;
      d.vy = -d.vy * 0.5;
    }
  }
  // Les douilles restent au sol un moment, puis s'effacent.
  m.douilles = m.douilles.filter((d) => d.t < 12);

  for (const e of m.effets) e.t += dt;
  m.effets = m.effets.filter((e) => e.t * m.cfg.effets[e.sorte].fps < m.cfg.effets[e.sorte].images);

  for (const n of m.nombres) {
    n.t += dt;
    n.x += n.vx * dt;
  }
  m.nombres = m.nombres.filter((n) => n.t < 0.8);
}
