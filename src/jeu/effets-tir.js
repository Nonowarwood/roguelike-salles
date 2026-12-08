// Ce que font les balles du héros en plus de toucher (CONFIG.traits, les
// atouts qui changent les règles, CONFIG.synergies) :
//  - proprietesBalle : au tir, ce que porte chaque balle (trait de l'arme,
//    atouts, synergies) ;
//  - piloter : en vol (guidage, ondulation, ventouse plantée) ;
//  - apresCoup : la balle vient de toucher un ennemi (feu, arc électrique,
//    éclats, explosion, marque, ventouse, rebond vers un autre ennemi) ;
//  - finEffets : elle finit contre un mur ou au bout de sa portée ;
//  - majEffets : à chaque image, les brûlures, les marques, les jetons
//    gardes (atout « orbite »), le tapis de feu (atout « tapis ») et ce que
//    laissent les armes sci-fi (aiguilles, poison et nuages, arcs entre les
//    balles, cible désignée, singularités) ;
//  - detonerAiguilles, novaFeu : à la recharge, à la surchauffe (arme.js).

import { particule, nouvelId, impact, nombre } from './particules.js';
import { toucherEnnemi, exploser, ennemiTouchable, gabarit } from './ennemis.js';
import { niveauAtout } from './atouts.js';
import { synergie } from './synergies.js';
import { pourChaque } from './joueurs.js';

// Le trait de l'arme `ref` (CONFIG.traits, par nom ; {} sans trait)
export const traitArme = (cfg, ref) => cfg.traits?.[cfg.armes[ref]?.nom] ?? {};

// Les effets que la roulette peut tirer, et la couleur de leur traînée
const ROULETTE = [
  ['explose', { explose: { rayon: 20, part: 0.8 } }],
  ['feu', { feu: { duree: 2.5, part: 0.7 } }],
  ['froid', { froid: true }],
  ['chaine', { chaine: { n: 2, part: 0.6, portee: 70 } }],
  ['rebonds', { rebonds: 2 }],
  ['chercheuse', { chercheuse: 5 }],
  ['eclate', { eclate: { n: 3, part: 0.5, portee: 70 } }],
  ['perce', { perce: 2 }],
];
export const COULEURS_EFFETS = {
  explose: ['#ff6b3a', '#ffd45e'],
  feu: ['#ff8a2e', '#ffd45e'],
  froid: ['#a8e4ff', '#ffffff'],
  chaine: ['#8fd3ff', '#ffffff'],
  rebonds: ['#6fd3ff', '#ffffff'],
  chercheuse: ['#ffffff', '#f4d58d'],
  eclate: ['#ffb347', '#ffffff'],
  perce: ['#b48ee0', '#ffffff'],
  colle: ['#3a7bff', '#9cc4ff'],
  fantome: ['#b8aec4', '#ffffff'],
  aiguilles: ['#ff6fb5', '#ffc2e2', '#ffffff'],
  poison: ['#7dff3a', '#3fae2a', '#e4ffc8'],
  boomerang: ['#ffffff', '#c4f0ff'],
  designe: ['#ff3b4f', '#ffffff'],
  singularite: ['#b06bff', '#3a1a5e', '#ffffff'],
  derniere: ['#ffd23f', '#ffffff'],
};

// Ce que porte une balle tirée avec l'arme `ref` (A : ses stats, T : les
// mods des atouts de jeu/atouts.js modsTir). Rend { props, effet } : props
// à mettre sur la balle, effet : le nom de sa traînée colorée (ou null).
export function proprietesBalle(m, ref, A, T, o = {}) {
  const Tr = traitArme(m.cfg, ref);
  const p = {
    rebonds: (T.rebonds ?? 0) + (Tr.rebonds ?? 0),
    perce: (T.perce ?? 0) + (Tr.perce ?? 0),
    froid: !!(T.froid || Tr.froid),
  };
  let effet = null;
  let R = Tr;
  if (Tr.roulette) {
    const [nom, E] = ROULETTE[Math.floor(Math.random() * ROULETTE.length)];
    R = { ...Tr, ...E };
    effet = nom;
    if (E.rebonds) p.rebonds += E.rebonds;
    if (E.perce) p.perce += E.perce;
    if (E.froid) p.froid = true;
  }
  for (const k of ['explose', 'eclate', 'feu', 'chaine', 'repousse', 'distance', 'onde', 'rebondEnnemi', 'colle', 'marque', 'aiguilles', 'poison', 'nuage', 'ions', 'faisceau', 'antiBulles', 'boomerang', 'rebondForce', 'rebondVise', 'designe', 'pilotee', 'frenesie']) if (R[k] != null) p[k] = R[k];
  p.arme = ref; // (frénésie : l'arme qui a tué)
  // Guidage : celui de l'arme, plus l'atout « as dans la manche »
  const ch = niveauAtout(m, 'chercheuse');
  const force = (R.chercheuse ?? 0) + (ch ? m.cfg.atouts.liste.chercheuse.force[Math.min(ch, 2) - 1] : 0);
  if (force) p.chercheuse = force;
  // Balles fantômes : elles passent les murs et les caisses
  if (niveauAtout(m, 'fantome')) {
    p.fantome = true;
    if (synergie(m, 'esprit')) p.chercheuse = Math.max(6, (p.chercheuse ?? 0) * 3);
  }
  // Arc électrique (atout) : un ennemi de plus par niveau
  const arc = niveauAtout(m, 'arc');
  if (arc) {
    const L = m.cfg.atouts.liste.arc;
    const n = (p.chaine?.n ?? 0) + arc + (synergie(m, 'tempete') ? 1 : 0);
    p.chaine = { n, part: Math.max(p.chaine?.part ?? 0, L.part), portee: Math.max(p.chaine?.portee ?? 0, L.portee) };
  }
  // Synergies d'arme
  if (synergie(m, 'surcharge')) p.chaine = { n: Math.max(2, p.chaine?.n ?? 0), part: Math.max(0.5, p.chaine?.part ?? 0), portee: 80 };
  if (synergie(m, 'bille')) p.rebonds += 2;
  if (synergie(m, 'transperce')) p.perce = 99;
  if (o.derniere && synergie(m, 'dernierMot')) p.explose = { rayon: 34, part: 2 };
  if (synergie(m, 'tempete') && p.chaine) p.chaineFroid = true;
  if (!effet) effet = p.explose ? 'explose' : p.feu ? 'feu' : p.poison ? 'poison' : p.aiguilles ? 'aiguilles' : p.chaine ? 'chaine' : p.colle ? 'colle' : p.designe ? 'designe' : p.froid ? 'froid' : p.boomerang ? 'boomerang' : p.chercheuse ? 'chercheuse' : p.fantome ? 'fantome' : null;
  return { props: p, effet };
}

// Ennemi touchable le plus proche de (x, y), à moins de `portee`, hors `sauf` (ids)
function ennemiProche(m, x, y, portee, sauf = [], devant = null) {
  let best = null;
  let bd = portee;
  for (const e of m.ennemis) {
    if (!ennemiTouchable(e) || sauf.includes(e.id)) continue;
    const C = gabarit(m.cfg, e).corps;
    const ex = e.x;
    const ey = e.y + C[1] / 2;
    const d = Math.hypot(ex - x, ey - y);
    if (d >= bd) continue;
    if (devant && ((ex - x) * devant[0] + (ey - y) * devant[1]) / (d || 1) < 0.15) continue;
    bd = d;
    best = e;
  }
  return best;
}
const milieu = (m, e) => [e.x, e.y + gabarit(m.cfg, e).corps[1] / 2];

// La balle tourne vers (x, y), d'au plus `force` rad/s
function virer(b, x, y, force, dt) {
  let d = Math.atan2(y - b.y, x - b.x) - b.angle;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  b.angle += Math.max(-force * dt, Math.min(force * dt, d));
  b.vx = Math.cos(b.angle) * b.vitesse;
  b.vy = Math.sin(b.angle) * b.vitesse;
  if (b.dir) b.dir = [Math.cos(b.angle), Math.sin(b.angle)];
}

// En vol : rend true si la balle ne bouge pas d'elle-même à ce pas (ventouse plantée)
export function piloter(m, b, dt) {
  if (b.plantee) {
    const P = b.plantee;
    const e = P.id != null ? m.ennemis.find((x) => x.id === P.id) : null;
    if (e && e.etat !== 'meurt') {
      b.x = e.x + P.ox;
      b.y = e.y + P.oy;
    }
    P.t -= dt;
    if (Math.random() < dt * 12) particule(m, { x: b.x, y: b.y - 2, vx: (Math.random() - 0.5) * 20, vy: -20, vie: 0.25, couleur: Math.floor(m.temps * 10) % 2 ? '#ff4d5e' : '#ffffff', frein: 2 });
    if (P.t <= 0) {
      const C = b.colle;
      exploser(m, b.x, b.y, C.rayon, Math.max(1, Math.round(b.base * C.part)), false, { petit: C.rayon < 30 });
      b.fini = true;
    }
    return true;
  }
  // Désignée (Designateur) : elle suit la cible du tireur, où qu'elle soit
  const cible = b.designe ? m.ennemis.find((e) => e.designe === b.tireur && ennemiTouchable(e) && !b.touches.includes(e.id)) : null;
  if (cible) virer(b, ...milieu(m, cible), b.designe.force, dt);
  else if (b.chercheuse) {
    const n = Math.hypot(b.vx, b.vy) || 1;
    const e = ennemiProche(m, b.x, b.y, 240, b.touches, [b.vx / n, b.vy / n]);
    if (e) virer(b, ...milieu(m, e), b.chercheuse, dt);
  }
  // Pilotée (roquette) : elle tourne vers le viseur de son tireur, et
  // explose en y arrivant (pas tout contre le canon : `parcouru`)
  if (b.pilotee) {
    const c = (m.joueurs.find((P) => P.id === b.tireur) ?? m.joueurs[0])?.dernieres;
    if (c && b.parcouru > 30 && Math.hypot(c.cx - b.x, c.cy - b.y) < 8) {
      finEffets(m, b);
      b.fini = true;
      return true;
    }
    if (c) virer(b, c.cx, c.cy, b.pilotee, dt);
    if (Math.random() < dt * 40) particule(m, { x: b.x - Math.cos(b.angle) * 5, y: b.y - Math.sin(b.angle) * 5, vx: -b.vx * 0.15 + (Math.random() - 0.5) * 14, vy: -b.vy * 0.15 + (Math.random() - 0.5) * 14 - 6, vie: 0.35 + Math.random() * 0.2, couleur: Math.random() < 0.3 ? '#ffb347' : '#a49aa8', frein: 3 });
  }
  // Anti-bulles (Arroseuse) : elle crève le tir ennemi qu'elle croise, et s'arrête
  if (b.antiBulles) {
    for (const p of m.projectiles) {
      if (p.fini || Math.hypot(p.x - b.x, p.y - b.y) > (p.r ?? 4) + 2) continue;
      p.fini = true;
      b.fini = true;
      impact(m, 'bulle', p.x, p.y, 0, { r: p.r });
      for (let i = 0; i < 5; i++) particule(m, { x: p.x, y: p.y, vx: (Math.random() - 0.5) * 80, vy: (Math.random() - 0.5) * 80, vie: 0.2, couleur: i % 2 ? '#ffffff' : '#ffd45e', frein: 5 });
      m.evenements.push({ type: 'mur' });
      return true;
    }
  }
  if (b.onde) {
    b.dir ??= [Math.cos(b.angle), Math.sin(b.angle)];
    const t0 = b.tv ?? 0;
    b.tv = t0 + dt;
    const dec = b.onde.amp * (Math.sin(b.onde.freq * b.tv) - Math.sin(b.onde.freq * t0));
    b.x += -b.dir[1] * dec;
    b.y += b.dir[0] * dec;
  }
  // Traînée colorée des balles à effet
  if (b.effet && Math.random() < dt * 30) {
    const C = COULEURS_EFFETS[b.effet] ?? ['#ffffff'];
    particule(m, { x: b.x + (Math.random() - 0.5) * 2, y: b.y + (Math.random() - 0.5) * 2, vx: -b.vx * 0.05 + (Math.random() - 0.5) * 12, vy: -b.vy * 0.05 + (Math.random() - 0.5) * 12, vie: 0.18 + Math.random() * 0.12, couleur: C[Math.floor(Math.random() * C.length)], frein: 6 });
  }
  return false;
}

// Dégâts de la balle contre un ennemi, au moment du coup (distance parcourue)
export function degatsBalle(b) {
  if (!b.distance) return b.degats;
  const k = 1 + (b.distance.max - 1) * Math.min(1, b.parcouru / b.distance.a);
  return Math.max(1, Math.round(b.degats * k));
}

// Un éclair entre deux points, en étincelles qui zigzaguent
export function eclairEntre(m, x0, y0, x1, y1, couleurs = ['#8fd3ff', '#ffffff']) {
  const d = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.max(3, Math.round(d / 4));
  const nx = -(y1 - y0) / (d || 1);
  const ny = (x1 - x0) / (d || 1);
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const z = i === 0 || i === n ? 0 : (Math.random() - 0.5) * 6;
    particule(m, { x: x0 + (x1 - x0) * u + nx * z, y: y0 + (y1 - y0) * u + ny * z, vx: 0, vy: 0, vie: 0.12 + Math.random() * 0.06, couleur: couleurs[i % couleurs.length], frein: 0 });
  }
}

// Arc électrique depuis l'ennemi `e` : saute sur `n` autres (un par un)
function arc(m, e, C, degats, froid) {
  const sauf = [e.id];
  let [x, y] = milieu(m, e);
  for (let k = 0; k < C.n; k++) {
    const c = ennemiProche(m, x, y, C.portee, sauf);
    if (!c) break;
    const [cx, cy] = milieu(m, c);
    eclairEntre(m, x, y, cx, cy, froid ? ['#a8e4ff', '#ffffff'] : undefined);
    toucherEnnemi(m, c, Math.max(1, Math.round(degats * C.part)), cx - x, cy - y, { couleur: '#8fd3ff', froid });
    sauf.push(c.id);
    [x, y] = [cx, cy];
  }
  if (sauf.length > 1) m.evenements.push({ type: 'arc' });
}

// Allume l'ennemi `e` : `dps` dégâts par seconde pendant `duree` s (le plus fort l'emporte)
export function enflammer(e, dps, duree) {
  if (e.b) duree *= 0.6; // (un boss)
  if (!e.feu || e.feu.dps * e.feu.t < dps * duree) e.feu = { dps, t: duree, tic: e.feu?.tic ?? 0.25 };
}

// La balle `b` vient de toucher l'ennemi `e` (degats : ce qu'elle a fait ;
// passe : le coup a porté). Rend true si la balle continue sa route.
export function apresCoup(m, b, e, degats, passe) {
  if (!passe) return false;
  const [ex, ey] = milieu(m, e);
  if (b.repousse && !e.b && !m.cfg.ennemis[e.sorte].fixe) {
    const n = Math.hypot(b.vx, b.vy) || 1;
    const k = 70 * (b.repousse - 1) * (m.cfg.ennemis[e.sorte].lourd ? 0.2 : 1);
    e.kx += (b.vx / n) * k;
    e.ky += (b.vy / n) * k;
  }
  if (b.marque) e.marque = { t: b.marque.duree, bonus: b.marque.bonus };
  if (b.feu && e.pv > 0) enflammer(e, Math.max(1, degats * b.feu.part), b.feu.duree);
  if (b.poison && e.pv > 0) empoisonner(e, Math.max(1, degats * b.poison.part), b.poison.duree, b.nuage);
  if (b.nuage && e.pv <= 0) nuageToxique(m, e.x, e.y, b.nuage); // (tué d'un coup : le nuage tout de suite)
  // Aiguilles (Oursin) : elle reste plantée, jusqu'à la recharge du tireur
  if (b.aiguilles && e.pv > 0) {
    const n = (e.aiguilles?.tireur === b.tireur ? e.aiguilles.n : 0) + 1;
    e.aiguilles = { n, tireur: b.tireur, base: b.base0, A: b.aiguilles, boom: null };
  }
  // Salve (Patrouille) : toute la rafale dans le même ennemi, la dernière balle frappe fort
  if (b.salve) {
    const S = e.salve?.id === b.salve.id ? e.salve : (e.salve = { id: b.salve.id, n: 0 });
    if (++S.n === b.salve.n && e.pv > 0) {
      toucherEnnemi(m, e, Math.max(1, Math.round(b.base0 * (b.salve.fois - 1))), b.vx, b.vy, { couleur: '#ffd23f' });
      nombre(m, ex, ey - 14, 'PARFAIT', '#ffd23f');
      impact(m, 'chair', ex, ey, b.angle + Math.PI, { crit: true, gros: true });
      m.secousse = Math.max(m.secousse, 3);
    }
  }
  // Désignation : l'ennemi touché devient la cible du tireur
  if (b.designe && e.pv > 0 && e.designe !== b.tireur) {
    for (const c of m.ennemis) if (c.designe === b.tireur) c.designe = null;
    e.designe = b.tireur;
  }
  // Frénésie (Rageur) : un ennemi abattu, un cran de plus
  if (b.frenesie && e.pv <= 0 && !e.frenesieVue) {
    e.frenesieVue = true;
    pourChaque(m, (P) => {
      if ((P.id !== b.tireur && m.joueurs.length > 1) || !m.arme) return;
      const F = b.frenesie;
      const n = Math.min(F.max, (m.arme.frenesie?.n ?? 0) + 1);
      m.arme.frenesie = { n, t: F.duree };
      nombre(m, m.joueur.x, m.joueur.y - 32, `FRENESIE ${n}`, '#ff5a3a');
    });
  }
  if (b.singularite) singularite(m, b, ex, ey);
  if (b.chaine) arc(m, e, b.chaine, degats, !!b.chaineFroid);
  if (b.eclate) eclats(m, b, ex, ey, b.eclate, [e.id]);
  if (b.colle) {
    // Ventouse : elle se plante et explose un peu plus tard
    b.plantee = { id: e.id, ox: b.x - e.x, oy: b.y - e.y, t: b.colle.delai };
    b.base = b.degats;
    b.vx = b.vy = 0;
    return true;
  }
  if (b.explose) exploser(m, b.x, b.y, b.explose.rayon, Math.max(1, Math.round(b.base0 * b.explose.part)), false, { petit: b.explose.rayon < 25, sauf: e.id, sprite: b.explose.sprite });
  // Rebond vers un autre ennemi
  if (b.rebondEnnemi > 0) {
    const c = ennemiProche(m, ex, ey, 170, [...b.touches, e.id]);
    if (c) {
      const [cx, cy] = milieu(m, c);
      b.angle = Math.atan2(cy - b.y, cx - b.x);
      b.vx = Math.cos(b.angle) * b.vitesse;
      b.vy = Math.sin(b.angle) * b.vitesse;
      b.rebondEnnemi--;
      b.touches.push(e.id);
      b.parcouru = Math.min(b.parcouru, b.portee * 0.5);
      if (b.dir) b.dir = [Math.cos(b.angle), Math.sin(b.angle)];
      return true;
    }
  }
  return false;
}

// Empoisonne l'ennemi `e` (comme enflammer ; `nuage` : il en laisse un en mourant)
export function empoisonner(e, dps, duree, nuage = null) {
  if (e.b) duree *= 0.6; // (un boss)
  if (!e.poison || e.poison.dps * e.poison.t < dps * duree) e.poison = { dps, t: duree, tic: e.poison?.tic ?? 0.3, nuage: nuage ?? e.poison?.nuage ?? null };
}

// Nuage toxique au sol (Carabine toxique) ; au plus 6 à la fois
const NUAGES_MAX = 6;
function nuageToxique(m, x, y, N) {
  m.nuages ??= [];
  if (m.nuages.length >= NUAGES_MAX) m.nuages.shift();
  m.nuages.push({ x: Math.round(x), y: Math.round(y), r: N.rayon, t: 0, duree: N.duree, dps: N.dps, N });
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * Math.PI * 2;
    particule(m, { x, y: y - 4, vx: Math.cos(a) * 50, vy: Math.sin(a) * 30 - 10, vie: 0.4 + Math.random() * 0.3, couleur: COULEURS_EFFETS.poison[i % 3], taille: 2, frein: 4 });
  }
}

// Recharge (Oursin) : chaque ennemi piqué par `tireur` explose, l'un après l'autre
export function detonerAiguilles(m, tireur) {
  let k = 0;
  for (const e of m.ennemis) if (e.aiguilles?.tireur === tireur && e.aiguilles.boom == null && ennemiTouchable(e)) e.aiguilles.boom = 0.05 * k++;
}

// Singularité (Aimant) : un trou qui attire les ennemis, puis claque
function singularite(m, b, x, y) {
  const S = b.singularite;
  b.singularite = null;
  (m.singularites ??= []).push({ x: Math.round(x), y: Math.round(y), r: S.rayon, t: 0, duree: S.duree, force: S.force, degats: Math.max(1, Math.round(b.base0 * S.part)) });
  m.ondes.push({ x, y, t: 0, r: S.rayon * 0.6, couleur: COULEURS_EFFETS.singularite[0] });
  m.evenements.push({ type: 'arc' });
}

// Onde de feu (Bruleur, à la surchauffe) : brûle, repousse, efface les bulles
export function novaFeu(m, x, y, N, degats) {
  m.ondes.push({ x, y, t: 0, r: N.rayon, couleur: '#ff8a2e' });
  m.secousse = Math.max(m.secousse, 4);
  m.evenements.push({ type: 'explosion' });
  for (const p of m.projectiles) if (!p.fini && Math.hypot(p.x - x, p.y - y) < N.rayon) {
    p.fini = true;
    impact(m, 'bulle', p.x, p.y, 0, { r: p.r });
  }
  for (const e of m.ennemis) {
    if (!ennemiTouchable(e) || Math.hypot(e.x - x, (e.y - y) * 1.3) > N.rayon + gabarit(m.cfg, e).rayon) continue;
    toucherEnnemi(m, e, degats, e.x - x, e.y - y, { couleur: '#ff8a2e' });
    if (e.pv > 0) enflammer(e, Math.max(1, degats * N.feu.part), N.feu.duree);
    if (!e.b && !m.cfg.ennemis[e.sorte].fixe) {
      const d = Math.hypot(e.x - x, e.y - y) || 1;
      e.kx += ((e.x - x) / d) * 150;
      e.ky += ((e.y - y) / d) * 150;
    }
  }
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const v = N.rayon * (2.2 + Math.random() * 0.8);
    particule(m, { x: x + Math.cos(a) * 6, y: y + Math.sin(a) * 4, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, vie: 0.3 + Math.random() * 0.15, couleur: ['#fff3b0', '#ffd45e', '#ff8a2e', '#d2401e'][i % 4], taille: i % 3 ? 1 : 2, frein: 5 });
  }
}

// Éclats en étoile depuis (x, y)
function eclats(m, b, x, y, E, sauf) {
  const a0 = Math.random() * Math.PI * 2;
  for (let k = 0; k < E.n; k++) {
    const a = a0 + (k / E.n) * Math.PI * 2;
    const v = 260;
    m.balles.push({ id: nouvelId(), x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vitesse: v, portee: E.portee, parcouru: 0, degats: Math.max(1, Math.round(b.degats * E.part)), base0: Math.max(1, Math.round(b.degats * E.part)), angle: a, tireur: b.tireur, touches: [...sauf], genre: 'plomb', rebonds: 0, perce: 0 });
  }
}

// La balle finit contre un mur ou au bout de sa portée. Rend true si elle
// reste (une ventouse se plante dans le mur).
export function finEffets(m, b) {
  // Boomerang : elle revient une fois, et peut retoucher les mêmes ennemis
  if (b.boomerang && !b.revenu) {
    b.revenu = true;
    b.x -= Math.cos(b.angle) * 6;
    b.y -= Math.sin(b.angle) * 6;
    b.vx = -b.vx;
    b.vy = -b.vy;
    b.angle = Math.atan2(b.vy, b.vx);
    if (b.dir) b.dir = [Math.cos(b.angle), Math.sin(b.angle)];
    b.parcouru = 0;
    b.touches = [];
    b.fini = false;
    b.degats = Math.round(b.base0 * (b.boomerang.retour ?? 1)); // (au retour, plus fort)
    b.crit = true;
    for (let i = 0; i < 6; i++) particule(m, { x: b.x, y: b.y, vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60, vie: 0.25, couleur: COULEURS_EFFETS.boomerang[i % 2], frein: 5 });
    return true;
  }
  if (b.colle && !b.plantee) {
    b.plantee = { id: null, ox: 0, oy: 0, t: b.colle.delai };
    b.base = b.degats;
    b.vx = b.vy = 0;
    b.fini = false;
    return true;
  }
  if (b.singularite) singularite(m, b, b.x, b.y);
  if (b.explose) exploser(m, b.x, b.y, b.explose.rayon, Math.max(1, Math.round(b.base0 * b.explose.part)), false, { petit: b.explose.rayon < 25, sprite: b.explose.sprite });
  return false;
}

// Billard (synergie) : après un rebond, la balle traverse et frappe plus fort
export function apresRebond(m, b) {
  if (b.rebondForce) b.degats = Math.round(b.degats * b.rebondForce); // (trait « rebondForce »)
  // Rebond visé (Carambole) : elle repart droit sur l'ennemi le plus proche
  if (b.rebondVise) {
    const e = ennemiProche(m, b.x, b.y, 300);
    if (e) {
      const [ex, ey] = milieu(m, e);
      b.angle = Math.atan2(ey - b.y, ex - b.x);
      b.vx = Math.cos(b.angle) * b.vitesse;
      b.vy = Math.sin(b.angle) * b.vitesse;
      if (b.dir) b.dir = [Math.cos(b.angle), Math.sin(b.angle)];
      b.parcouru = Math.min(b.parcouru, b.portee * 0.5);
    }
  }
  if (!synergie(m, 'billard')) return;
  b.perce = Math.max(b.perce ?? 0, 1);
  b.degats = Math.round(b.degats * 1.25);
}

// À chaque image : brûlures et marques des ennemis, jetons gardes, tapis de feu
export function majEffets(m, dt) {
  for (const e of m.ennemis) {
    if (e.marque && (e.marque.t -= dt) <= 0) e.marque = null;
    if (!e.feu) continue;
    if (e.etat === 'meurt') {
      // Brasier (synergie) : le feu passe aux voisins
      if (!e.feuPasse && synergie(m, 'brasier')) {
        e.feuPasse = true;
        for (const c of m.ennemis) if (c !== e && ennemiTouchable(c) && Math.hypot(c.x - e.x, c.y - e.y) < 50) enflammer(c, e.feu.dps, 2.5);
      }
      continue;
    }
    if (!ennemiTouchable(e)) continue;
    e.feu.t -= dt;
    e.feu.tic -= dt;
    if (Math.random() < dt * 16) {
      const C = gabarit(m.cfg, e).corps;
      particule(m, { x: e.x + (Math.random() - 0.5) * C[2] * 0.8, y: e.y + C[1] * Math.random() * 0.8, vx: (Math.random() - 0.5) * 10, vy: -30 - Math.random() * 25, vie: 0.3 + Math.random() * 0.2, couleur: ['#ffd45e', '#ff8a2e', '#d2401e'][Math.floor(Math.random() * 3)], frein: 1 });
    }
    if (e.feu.tic <= 0) {
      e.feu.tic += 0.25;
      toucherEnnemi(m, e, Math.max(1, Math.round(e.feu.dps * 0.25)), 0, 0, { couleur: '#ff8a2e', muet: true });
    }
    if (e.feu.t <= 0) e.feu = null;
  }
  majPoison(m, dt);
  majAiguilles(m, dt);
  majNuages(m, dt);
  majIons(m);
  majDesigne(m);
  majSingularites(m, dt);
  majJetons(m, dt);
  majTapis(m, dt);
}

// Poison : il ronge ; l'ennemi empoisonné qui meurt laisse son nuage
function majPoison(m, dt) {
  for (const e of m.ennemis) {
    const P = e.poison;
    if (!P) continue;
    if (e.etat === 'meurt') {
      if (P.nuage && !e.nuageLaisse) {
        e.nuageLaisse = true;
        nuageToxique(m, e.x, e.y, P.nuage);
      }
      continue;
    }
    if (!ennemiTouchable(e)) continue;
    P.t -= dt;
    P.tic -= dt;
    if (Math.random() < dt * 10) {
      const C = gabarit(m.cfg, e).corps;
      particule(m, { x: e.x + (Math.random() - 0.5) * C[2] * 0.8, y: e.y + C[1] * Math.random() * 0.8, vx: (Math.random() - 0.5) * 8, vy: -15 - Math.random() * 15, vie: 0.4, couleur: COULEURS_EFFETS.poison[Math.floor(Math.random() * 3)], frein: 1 });
    }
    if (P.tic <= 0) {
      P.tic += 0.3;
      toucherEnnemi(m, e, Math.max(1, Math.round(P.dps * 0.3)), 0, 0, { couleur: '#7dff3a', muet: true });
    }
    if (P.t <= 0) e.poison = null;
  }
}

// Aiguilles plantées : elles scintillent (plus il y en a, plus fort), puis
// explosent une à une après la recharge (detonerAiguilles)
function majAiguilles(m, dt) {
  for (const e of m.ennemis) {
    const G = e.aiguilles;
    if (!G) continue;
    if (e.etat === 'meurt' || !ennemiTouchable(e)) {
      if (e.etat === 'meurt') e.aiguilles = null;
      continue;
    }
    const [x, y] = milieu(m, e);
    if (G.boom != null && (G.boom -= dt) <= 0) {
      e.aiguilles = null;
      const A = G.A;
      exploser(m, x, y, Math.min(40, A.rayon + A.plus * G.n), Math.max(1, Math.round(G.n * G.base * A.part)), false, { petit: true, sprite: 'petiteExplosion' });
      nombre(m, x, y - 16, `${G.n}`, COULEURS_EFFETS.aiguilles[0]);
      continue;
    }
    if (Math.random() < dt * (3 + 2 * Math.min(G.n, 15))) {
      const C = gabarit(m.cfg, e).corps;
      particule(m, { x: e.x + (Math.random() - 0.5) * C[2] * 0.7, y: e.y + C[1] * (0.2 + Math.random() * 0.6), vx: 0, vy: -12, vie: 0.2, couleur: COULEURS_EFFETS.aiguilles[Math.floor(Math.random() * 3)], frein: 1 });
    }
  }
}

// Nuages toxiques : ils empoisonnent qui y passe, et fument
function majNuages(m, dt) {
  if (!m.nuages?.length) return;
  for (const n of m.nuages) {
    n.t += dt;
    if (Math.random() < dt * 14) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * n.r;
      particule(m, { x: n.x + Math.cos(a) * r, y: n.y + Math.sin(a) * r * 0.6, vx: (Math.random() - 0.5) * 6, vy: -8 - Math.random() * 10, vie: 0.6 + Math.random() * 0.4, couleur: COULEURS_EFFETS.poison[Math.floor(Math.random() * 3)], taille: Math.random() < 0.4 ? 2 : 1, frein: 1 });
    }
    for (const e of m.ennemis) if (ennemiTouchable(e) && Math.hypot(e.x - n.x, (e.y - n.y) * 1.6) < n.r + gabarit(m.cfg, e).rayon) empoisonner(e, n.dps, 1.2, n.N);
  }
  m.nuages = m.nuages.filter((n) => n.t < n.duree);
}

// Arcs entre les balles (Ioniseur) : chaque balle reliée à la précédente
// blesse ce que le trait traverse (une fois par `tic` s et par ennemi)
function majIons(m) {
  if (!m.balles.some((b) => b.lien)) return;
  const parId = new Map(m.balles.map((b) => [b.id, b]));
  for (const b of m.balles) {
    const o = b.lien && parId.get(b.lien);
    if (!o || o.fini || b.fini) continue;
    const dx = o.x - b.x;
    const dy = o.y - b.y;
    const L2 = dx * dx + dy * dy;
    if (L2 > b.ions.portee ** 2) continue;
    for (const e of m.ennemis) {
      if (!ennemiTouchable(e) || (e.ionT ?? 0) > m.temps) continue;
      const [ex, ey] = milieu(m, e);
      const u = Math.max(0, Math.min(1, ((ex - b.x) * dx + (ey - b.y) * dy) / (L2 || 1)));
      if (Math.hypot(b.x + dx * u - ex, b.y + dy * u - ey) > gabarit(m.cfg, e).rayon + 5) continue;
      e.ionT = m.temps + b.ions.tic;
      toucherEnnemi(m, e, Math.max(1, Math.round(b.base0 * b.ions.part)), 0, 0, { couleur: '#5ad1ff', muet: true });
      eclairEntre(m, b.x + dx * u, b.y + dy * u, ex, ey, ['#5ad1ff', '#ffffff']);
    }
  }
}

// Cible désignée morte : la désignation passe à l'ennemi le plus proche
function majDesigne(m) {
  for (const e of m.ennemis) {
    if (e.designe == null || e.etat !== 'meurt') continue;
    const c = ennemiProche(m, e.x, e.y, 260, [e.id]);
    if (c && c.designe == null) {
      c.designe = e.designe;
      eclairEntre(m, ...milieu(m, e), ...milieu(m, c), COULEURS_EFFETS.designe);
    }
    e.designe = null;
  }
}

// Singularités : elles attirent les ennemis, puis claquent
function majSingularites(m, dt) {
  if (!m.singularites?.length) return;
  for (const S of m.singularites) {
    S.t += dt;
    for (const e of m.ennemis) {
      if (!ennemiTouchable(e) || e.b || m.cfg.ennemis[e.sorte].fixe) continue;
      const dx = S.x - e.x;
      const dy = S.y - e.y;
      const d = Math.hypot(dx, dy);
      if (d > S.r || d < 3) continue;
      const k = S.force * dt * (m.cfg.ennemis[e.sorte].lourd ? 0.3 : 1);
      e.kx += (dx / d) * k;
      e.ky += (dy / d) * k;
    }
    // Des grains tombent en spirale vers le cœur
    for (let i = 0; i < 2; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = S.r * (0.5 + Math.random() * 0.5);
      const v = r * 2.2;
      particule(m, { x: S.x + Math.cos(a) * r, y: S.y + Math.sin(a) * r * 0.6, vx: -Math.cos(a) * v - Math.sin(a) * v * 0.6, vy: (-Math.sin(a) * v + Math.cos(a) * v * 0.6) * 0.6, vie: 0.3, couleur: COULEURS_EFFETS.singularite[i % 3], frein: 1 });
    }
    if (S.t >= S.duree) {
      for (const e of m.ennemis) if (ennemiTouchable(e) && Math.hypot(e.x - S.x, (e.y - S.y) * 1.3) < 26 + gabarit(m.cfg, e).rayon) toucherEnnemi(m, e, S.degats, e.x - S.x, e.y - S.y, { couleur: COULEURS_EFFETS.singularite[0] });
      m.ondes.push({ x: S.x, y: S.y, t: 0, r: 30, couleur: COULEURS_EFFETS.singularite[0] });
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        particule(m, { x: S.x, y: S.y, vx: Math.cos(a) * 110, vy: Math.sin(a) * 80, vie: 0.3, couleur: COULEURS_EFFETS.singularite[i % 3], frein: 5 });
      }
      m.secousse = Math.max(m.secousse, 3);
      m.evenements.push({ type: 'explosion', petit: true });
    }
  }
  m.singularites = m.singularites.filter((S) => S.t < S.duree);
}

// Jetons gardes (atout « orbite ») : ils tournent autour de chaque héros,
// arrêtent les bulles ennemies (puis disparaissent `recharge` s) et blessent
// les ennemis qu'ils frôlent
function majJetons(m, dt) {
  const n0 = niveauAtout(m, 'orbite');
  pourChaque(m, (P) => {
    const j = P.joueur;
    if (!n0 || P.aTerre) {
      j.jetons = null;
      return;
    }
    const O = m.cfg.atouts.liste.orbite;
    const n = O.jetons[Math.min(n0, O.jetons.length) - 1] + (synergie(m, 'coffre') ? 2 : 0);
    if (!j.jetons || j.jetons.length !== n) j.jetons = Array.from({ length: n }, () => ({ x: j.x, y: j.y, repos: 0 }));
    j.tourJetons = ((j.tourJetons ?? 0) + dt * O.vitesse) % (Math.PI * 2);
    j.jetons.forEach((J, k) => {
      const a = j.tourJetons + (k / n) * Math.PI * 2;
      J.x = j.x + Math.cos(a) * O.rayon;
      J.y = j.y - 9 - j.z + Math.sin(a) * O.rayon * 0.75;
      if (J.repos > 0) {
        J.repos -= dt;
        return;
      }
      for (const p of m.projectiles) {
        if (p.fini || Math.hypot(p.x - J.x, p.y - J.y) > p.r * 0.6 + 4) continue;
        p.fini = true;
        J.repos = O.recharge;
        impact(m, 'bulle', p.x, p.y, 0, { r: p.r });
        for (let i = 0; i < 6; i++) particule(m, { x: J.x, y: J.y, vx: (Math.random() - 0.5) * 70, vy: (Math.random() - 0.5) * 70, vie: 0.25, couleur: i % 2 ? O.couleur : '#ffffff', frein: 4 });
        m.evenements.push({ type: 'mur' });
        break;
      }
      if (J.repos > 0) return;
      for (const e of m.ennemis) {
        if (!ennemiTouchable(e) || (e.jetonT ?? 0) > m.temps) continue;
        const C = gabarit(m.cfg, e).corps;
        if (J.x >= e.x + C[0] && J.x < e.x + C[0] + C[2] && J.y >= e.y + C[1] && J.y < e.y + C[1] + C[3]) {
          e.jetonT = m.temps + 0.4;
          toucherEnnemi(m, e, O.degats + 2 * ((m.etage?.numero ?? 1) - 1), e.x - j.x, e.y - j.y, { couleur: O.couleur });
        }
      }
    });
  });
}

// Tapis de feu (atout) : une roulade sème des flammes qui brûlent les ennemis
function majTapis(m, dt) {
  const T = m.cfg.atouts.liste.tapis;
  if (niveauAtout(m, 'tapis'))
    pourChaque(m, (P) => {
      const j = P.joueur;
      if (!j.roulade) return;
      j.semis = (j.semis ?? 0) - dt;
      if (j.semis > 0) return;
      j.semis = 0.045;
      (m.flammes ??= []).push({ x: j.x + (Math.random() - 0.5) * 4, y: j.y + (Math.random() - 0.5) * 3, t: 0, duree: T.duree * (synergie(m, 'brasier') ? 1.5 : 1) });
    });
  if (!m.flammes?.length) return;
  const n0 = m.etage?.numero ?? 1;
  for (const f of m.flammes) {
    f.t += dt;
    if (Math.random() < dt * 9) particule(m, { x: f.x + (Math.random() - 0.5) * 6, y: f.y - Math.random() * 3, vx: (Math.random() - 0.5) * 8, vy: -25 - Math.random() * 25, vie: 0.3 + Math.random() * 0.2, couleur: ['#ffd45e', '#ff8a2e', '#d2401e'][Math.floor(Math.random() * 3)], frein: 1 });
    for (const e of m.ennemis) if (ennemiTouchable(e) && Math.hypot(e.x - f.x, (e.y - f.y) * 1.4) < 9 + gabarit(m.cfg, e).rayon) enflammer(e, T.degats + 2 * (n0 - 1), 1.5);
  }
  m.flammes = m.flammes.filter((f) => f.t < f.duree);
}

// Recharge choc (atout) : la recharge finie repousse et blesse les ennemis
// proches, et efface les bulles autour du héros
export function rechargeChoc(m) {
  if (!niveauAtout(m, 'onde')) return;
  const O = m.cfg.atouts.liste.onde;
  const j = m.joueur;
  const cy = j.y - 9;
  m.ondes.push({ x: j.x, y: cy, t: 0, r: O.rayon, couleur: O.couleur });
  for (const p of m.projectiles) if (Math.hypot(p.x - j.x, p.y - cy) < O.rayon) {
    p.fini = true;
    impact(m, 'bulle', p.x, p.y, 0, { r: p.r });
  }
  for (const e of m.ennemis) {
    if (!ennemiTouchable(e) || Math.hypot(e.x - j.x, e.y - j.y) > O.rayon + gabarit(m.cfg, e).rayon) continue;
    toucherEnnemi(m, e, O.degats + 3 * ((m.etage?.numero ?? 1) - 1), e.x - j.x, e.y - j.y, { couleur: O.couleur });
    if (!e.b && !m.cfg.ennemis[e.sorte].fixe) {
      const d = Math.hypot(e.x - j.x, e.y - j.y) || 1;
      e.kx += ((e.x - j.x) / d) * 180;
      e.ky += ((e.y - j.y) / d) * 180;
    }
  }
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    particule(m, { x: j.x + Math.cos(a) * 8, y: cy + Math.sin(a) * 6, vx: Math.cos(a) * 140, vy: Math.sin(a) * 110, vie: 0.3, couleur: i % 2 ? O.couleur : '#ffffff', frein: 5 });
  }
  m.evenements.push({ type: 'explosion' });
}
