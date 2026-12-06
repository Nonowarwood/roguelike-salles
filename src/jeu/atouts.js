// Atouts (CONFIG.atouts) : des améliorations qui changent la façon de faire
// des dégâts. Boss et mini-boss vaincus posent un choix de cartes au sol
// (objets { sorte: 'atout', ref, groupe }) ; on en prend une avec la touche
// de la mallette, les autres du même groupe s'envolent. Ils valent pour toute
// l'équipe : m.atouts = { ref: nombre pris }.
//
// Où ils agissent :
//  - statsAtouts (statsArme, jeu/mallette.js) : gâchette, calibre, chargeur ;
//  - modsTir (tirer, jeu/arme.js) : critique, dernière balle, et ce que porte
//    la balle (rebonds, perce, froid) ; jeu/monde.js s'en sert ;
//  - apresMort (jeu/ennemis.js) : mort explosive, fragmentation, sangsue ;
//  - jeu/joueur.js (roulade armée), jeu/ennemis.js (gilet), jeu/argent.js (avidité).

import { particule, nombre, nouvelId } from './particules.js';
import { exploser } from './ennemis.js';

export const niveauAtout = (m, ref) => m.atouts?.[ref] ?? 0;

// Les atouts qu'on peut encore prendre (pas au max), `n` au hasard
function tirer(m, n) {
  const L = Object.entries(m.cfg.atouts.liste).filter(([ref, A]) => niveauAtout(m, ref) < A.max).map(([ref]) => ref);
  for (let i = L.length - 1; i > 0; i--) {
    const k = Math.floor(Math.random() * (i + 1));
    [L[i], L[k]] = [L[k], L[i]];
  }
  return L.slice(0, n);
}

// Pose un choix d'atouts en rangée autour de (x, y) (salle actuelle)
export function poserChoix(m, x, y) {
  const S = m.salle;
  const d = S.descr;
  const refs = tirer(m, m.cfg.atouts.choix);
  if (!refs.length) return;
  const groupe = nouvelId();
  const ecart = 40;
  refs.forEach((ref, i) => {
    const ox = Math.max(20, Math.min(S.W - 20, x + (i - (refs.length - 1) / 2) * ecart));
    const o = { sorte: 'atout', ref, groupe, x: ox, y, dx: ox - S.W / 2, dy: y - S.H / 2, t: Math.random() * 3, saut: { t: 0, x0: x, y0: y - 6, x1: ox, y1: y } };
    d.objets.push(o);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      particule(m, { x: ox, y: y - 8, vx: Math.cos(a) * 50, vy: Math.sin(a) * 50 - 20, vie: 0.45, couleur: k % 2 ? m.cfg.atouts.liste[ref].couleur : '#ffffff', frein: 3 });
    }
  });
  m.objets = d.objets;
  m.evenements.push({ type: 'salleVidee' });
}

// Le héros prend la carte `o` : l'équipe gagne l'atout, les autres s'envolent
export function prendreAtout(m, o) {
  const d = m.salle.descr;
  if (!d.objets.includes(o)) return null; // (déjà prise : en ligne, par un autre)
  const A = m.cfg.atouts.liste[o.ref];
  (m.atouts ??= {})[o.ref] = niveauAtout(m, o.ref) + 1;
  for (const p of d.objets.filter((p) => p.sorte === 'atout' && p.groupe === o.groupe)) {
    p.pris = true;
    if (p === o) continue;
    for (let k = 0; k < 8; k++) particule(m, { x: p.x + (Math.random() - 0.5) * 10, y: p.y - 10, vx: (Math.random() - 0.5) * 30, vy: -40 - Math.random() * 40, vie: 0.5, couleur: '#9a90a8', frein: 2 });
  }
  d.objets = d.objets.filter((p) => !p.pris);
  m.objets = d.objets;
  const j = m.joueur;
  const n = niveauAtout(m, o.ref);
  nombre(m, j.x, j.y - 34, A.max > 1 ? `${A.nom} ${n}/${A.max}` : A.nom, A.couleur);
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * Math.PI * 2;
    particule(m, { x: o.x, y: o.y - 10, vx: Math.cos(a) * 80, vy: Math.sin(a) * 80 - 20, vie: 0.5, couleur: k % 2 ? A.couleur : '#ffffff', frein: 3 });
  }
  m.secousse = Math.max(m.secousse, 2);
  return 'achat';
}

// Stats d'arme : gâchette (cadence), gros calibre (dégâts), chargeur XL
export function statsAtouts(m, S) {
  const g = niveauAtout(m, 'gachette');
  const c = niveauAtout(m, 'calibre');
  const x = niveauAtout(m, 'chargeur');
  if (!g && !c && !x) return S;
  const R = { ...S };
  if (g) {
    R.cadence /= 1 + 0.2 * g;
    R.maintenu /= 1 + 0.2 * g;
  }
  if (c) R.degats *= 1 + 0.2 * c;
  if (x) R.chargeur = Math.ceil(R.chargeur * (1 + 0.35 * x));
  return R;
}

// Ce que les atouts font à un tir : { degats (×), crit (chance), rebonds, perce, froid }
// `derniere` : c'est la dernière balle du chargeur
export function modsTir(m, derniere) {
  return {
    degats: derniere && niveauAtout(m, 'derniere') ? 3 : 1,
    crit: 0.15 * niveauAtout(m, 'critique'),
    rebonds: niveauAtout(m, 'ricochet'),
    perce: niveauAtout(m, 'perforant'),
    froid: niveauAtout(m, 'glace') > 0,
  };
}

// Balles froides : l'ennemi touché ralentit un moment
export function glacer(m, e) {
  e.froid = 1.6;
}

// Un ennemi vient de mourir
export function apresMort(m, e) {
  const n0 = m.etage?.numero ?? 1;
  const ex = niveauAtout(m, 'explosif');
  if (ex && e.sorte !== 'boss') exploser(m, e.x, e.y - 6, 30 + 8 * ex, 8 + 3 * n0, false);
  const fr = niveauAtout(m, 'eclats');
  if (fr) {
    const a0 = Math.random() * Math.PI * 2;
    const n = 3 * fr;
    for (let k = 0; k < n; k++) {
      const a = a0 + (k / n) * Math.PI * 2;
      const v = 240;
      m.balles.push({ id: nouvelId(), x: e.x, y: e.y - 10, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vitesse: v, portee: 90, parcouru: 0, degats: 5 + 2 * n0, angle: a, teinte: null, tireur: m.P?.id, touches: [e.id] });
    }
  }
  const sa = niveauAtout(m, 'sangsue');
  if (sa) {
    m.tues = (m.tues ?? 0) + 1;
    if (m.tues % m.cfg.atouts.liste.sangsue.tous[Math.min(sa, 2) - 1] === 0) {
      const S = m.salle;
      const d = S.descr;
      d.objets.push({ sorte: 'coeur', ref: null, x: e.x, y: e.y, dx: e.x - S.W / 2, dy: e.y - S.H / 2, t: 0 });
      m.objets = d.objets;
      for (let k = 0; k < 10; k++) particule(m, { x: e.x, y: e.y - 8, vx: (Math.random() - 0.5) * 60, vy: -30 - Math.random() * 40, vie: 0.5, couleur: '#ff7aa2', frein: 2 });
    }
  }
}

// Avidité : l'argent lâché, multiplié (arrondi au hasard)
export function avecAvidite(m, montant) {
  const k = 1 + 0.4 * niveauAtout(m, 'avidite');
  return k === 1 ? montant : Math.floor(montant * k + Math.random());
}
