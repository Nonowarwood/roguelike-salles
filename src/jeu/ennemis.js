// Les ennemis (CONFIG.ennemis) et leurs tirs, et les coups que prend le héros.
// Chaque ennemi apparaît (inoffensif pendant CONFIG.apparition), puis :
// - jeton : fonce sur le héros ;
// - bouteille : garde ses distances en tournant autour, et lance une bulle
//   (elle clignote juste avant) ;
// - boss : enchaîne des attaques (spirale, éventails, ruées, anneaux,
//   jetons appelés), avec trois phases selon ses PV (voir majBoss).
// Toucher le héros lui fait perdre `contact` cœurs (pas pendant la roulade ni
// juste après un coup).
// Élites (CONFIG.ennemis.elite) : plus de PV, plus vifs, tirent plus ; liseré rouge.
// Mini-boss (CONFIG.salles.chef, e.chef) : une élite plus grande (e.taille)
// qui lâche de temps en temps une salve en anneau.
// Les murs des salles (jeu/forme.js) arrêtent ennemis et bulles : un ennemi
// qui ne voit pas le héros le contourne, une bouteille ne tire qu'à vue.

import { particule, nombre, nouvelId } from './particules.js';
import { glisser, chemin, voit, murEn, libre } from './forme.js';
import { contexte, plusProche, mettreATerre } from './joueurs.js';
import { lacherArgent, valeurEnnemi } from './argent.js';

export function creerEnnemi(cfg, sorte, x, y, mult = {}) {
  const E = cfg.ennemis[sorte];
  const El = mult.elite ? cfg.ennemis.elite : null;
  const pv = Math.round(E.pv * (mult.pv ?? 1) * (El?.pv ?? 1));
  return {
    id: nouvelId(),
    sorte,
    x,
    y,
    vx: 0,
    vy: 0,
    kx: 0, // recul (balles)
    ky: 0,
    pv,
    pvMax: pv,
    vitesse: E.vitesse * (mult.vitesse ?? 1) * (El?.vitesse ?? 1),
    tirMult: (mult.tir ?? 1) * (El?.tir ?? 1), // < 1 : tire plus souvent
    elite: !!El,
    etage: mult.etage ?? 1,
    etat: 'apparait', // apparait | actif | meurt
    t: 0,
    tAnim: Math.random(),
    flash: 0,
    tir: E.tir ? E.tir.cadence * (0.6 + Math.random() * 0.6) : 0,
    tourne: Math.random() < 0.5 ? 1 : -1, // sens où la bouteille tourne autour du héros
    ch: E.charge ? { phase: 'marche', t: E.charge.recharge * (0.5 + Math.random() * 0.5), dir: [1, 0] } : null, // ruée du squelette
    cache: false, // fantôme effacé
    face: 1, // 1 : vers la droite
    anim: null, // planche imposée (visée, ruée, crachat)
    b: sorte === 'boss' ? { phase: 0, attaque: null, t: 1.2, n: 0, emis: 0, angle: 0, dir: [0, 1], sous: null, derniere: null, colere: 0 } : null,
    fini: false,
  };
}

// Le mini-boss d'une salle « chef » (CONFIG.salles.chef) : une élite de la
// sorte `sorte`, plus grande et bien plus solide
export function creerChef(cfg, sorte, x, y, mult = {}) {
  const C = cfg.salles.chef;
  const e = creerEnnemi(cfg, sorte, x, y, { ...mult, elite: true });
  e.chef = true;
  e.taille = C.taille[sorte] ?? 1.5;
  e.pv = e.pvMax = Math.round(cfg.ennemis[sorte].pv * (mult.pv ?? 1) * C.pv);
  e.salve = C.salve.cadence;
  return e;
}

// Taille d'un ennemi (le mini-boss est plus grand) : { rayon, corps }
export function gabarit(cfg, e) {
  const E = cfg.ennemis[e.sorte];
  const k = e.taille ?? 1;
  return k === 1 ? E : { rayon: E.rayon * k, corps: E.corps.map((v) => v * k) };
}

export const ennemiTouchable = (e) => e.etat === 'actif' && !e.cache;
export const ennemisVivants = (m) => m.ennemis.some((e) => e.etat !== 'meurt');

// Le héros prend un coup venant de (ox, oy)
export function blesserJoueur(m, degats, ox, oy) {
  const j = m.joueur;
  const V = m.cfg.vie;
  if (j.invincible || m.dieu || j.blesse > 0 || j.pv <= 0 || m.perdu) return false; // (m.dieu : menu de debug)
  j.pv = Math.max(0, j.pv - degats);
  j.blesse = V.invincible;
  const dx = j.x - ox;
  const dy = j.y - oy;
  const d = Math.hypot(dx, dy) || 1;
  j.vx += (dx / d) * V.recul;
  j.vy += (dy / d) * V.recul;
  m.secousse = Math.max(m.secousse, 5);
  if (m.cfg.gel.actif) m.gel = Math.max(m.gel, m.cfg.gel.blessure); // (le coup reçu se sent)
  m.evenements.push({ type: 'blesse' });
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 40 + Math.random() * 60;
    particule(m, { x: j.x, y: j.y - 12, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, vie: 0.4 + Math.random() * 0.2, couleur: i % 3 ? '#e0566c' : '#ffffff', taille: Math.random() < 0.4 ? 2 : 1, gravite: 200, frein: 2 });
  }
  if (j.pv <= 0) {
    mettreATerre(m); // (partie perdue si plus personne n'est debout)
  }
  return true;
}

export function toucherEnnemi(m, e, degats, vx, vy) {
  const E = gabarit(m.cfg, e);
  const Ep = m.cfg.ennemis[e.sorte];
  if (e.b?.colere > 0) {
    // Boss qui rugit : les balles ricochent
    for (let i = 0; i < 3; i++) particule(m, { x: e.x - Math.sign(vx) * 10, y: e.y + E.corps[1] / 2, vx: -vx * 0.2 + (Math.random() - 0.5) * 60, vy: -vy * 0.2 + (Math.random() - 0.5) * 60, vie: 0.2, couleur: '#ffffff', frein: 5 });
    return;
  }
  m.charge = Math.min(m.cfg.de.charge, m.charge + Math.min(degats, e.pv));
  e.pv = Math.max(0, e.pv - degats);
  e.flash = 0.07;
  const v = Math.hypot(vx, vy) || 1;
  const recul = e.sorte === 'boss' ? 15 : e.chef ? 25 : 70;
  e.kx += (vx / v) * recul;
  e.ky += (vy / v) * recul;
  nombre(m, e.x, e.y + E.corps[1] - 4, String(degats));
  for (let i = 0; i < 4; i++) {
    const a = Math.atan2(vy, vx) + (Math.random() - 0.5) * 1.6;
    const s = 40 + Math.random() * 50;
    particule(m, { x: e.x, y: e.y + E.corps[1] / 2, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, vie: 0.3 + Math.random() * 0.2, couleur: Ep.eclats[i % Ep.eclats.length], taille: Math.random() < 0.3 ? 2 : 1, gravite: 240, frein: 2 });
  }
  if (e.pv <= 0) {
    e.etat = 'meurt';
    e.t = 0;
    m.evenements.push({ type: e.sorte === 'boss' ? 'bossMeurt' : 'ennemiMeurt' });
    lacherArgent(m, e.x, e.y - 4, valeurEnnemi(m.cfg, e, m.etage?.numero ?? 1) * (e.chef ? m.cfg.salles.chef.argent : 1));
    m.secousse = Math.max(m.secousse, e.sorte === 'boss' ? 8 : e.chef ? 6 : 3.5);
    // Coup fatal : hitstop (CONFIG.gel) et onde de choc
    if (m.cfg.gel.actif) m.gel = Math.max(m.gel, e.sorte === 'boss' ? m.cfg.gel.boss : m.cfg.gel.ennemi);
    m.ondes.push({ x: e.x, y: e.y + E.corps[1] / 2, t: 0, r: e.sorte === 'boss' ? 70 : e.chef ? 50 : 26, couleur: Ep.eclats[0] });
    const n = e.sorte === 'boss' ? 40 : e.chef ? 28 : 12;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 30 + Math.random() * (e.sorte === 'boss' ? 160 : 80);
      particule(m, { x: e.x, y: e.y + E.corps[1] / 2, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, vie: 0.4 + Math.random() * 0.4, couleur: Ep.eclats[i % Ep.eclats.length], taille: Math.random() < 0.5 ? 2 : 1, gravite: 260, frein: 1.5 });
    }
  } else m.evenements.push({ type: 'chair' });
}

// Durée de la mort (planche « mort », ou un clignotement pour le boss)
const dureeMort = (E) => (E.planches.mort ? E.planches.mort.images / E.planches.mort.fps + 0.25 : 0.9);

function bulle(m, x, y, angle, vitesse, r) {
  m.projectiles.push({ id: nouvelId(), x, y, vx: Math.cos(angle) * vitesse, vy: Math.sin(angle) * vitesse, r, t: 0 });
}

// Boss : renvoie la vitesse voulue. Entre deux attaques il marche vers le
// héros ; chaque attaque commence par un préavis (il clignote) ; à chaque
// seuil de PV il rugit (invulnérable, bulles effacées, héros repoussé) et
// passe à la phase suivante, plus rapide et plus fournie.
function majBoss(m, e, dt, ux, uy) {
  const B = m.cfg.ennemis.boss;
  const A = B.attaques;
  const b = e.b;
  const j = m.joueur;
  const y0 = e.y + B.corps[1] * 0.55;
  const vise = () => Math.atan2(j.y - 10 - y0, j.x - e.x);
  const r = B.rayonBulle;
  if (b.phase < B.phases.length && e.pv / e.pvMax <= B.phases[b.phase]) {
    b.phase++;
    b.colere = 1.4;
    b.attaque = null;
    m.projectiles = [];
    m.secousse = Math.max(m.secousse, 7);
    m.evenements.push({ type: 'bossRugit' });
    const dx = j.x - e.x;
    const dy = j.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 140) {
      j.vx += (dx / d) * 320;
      j.vy += (dy / d) * 320;
    }
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      particule(m, { x: e.x, y: e.y - 8, vx: Math.cos(a) * 160, vy: Math.sin(a) * 110, vie: 0.5, couleur: i % 2 ? '#d9c8ef' : '#ffffff', frein: 3 });
    }
  }
  if (b.colere > 0) {
    b.colere -= dt;
    return [0, 0];
  }
  const ph = b.phase;
  if (!b.attaque) {
    b.t -= dt;
    if (b.t <= 0) {
      const sbires = m.ennemis.filter((o) => o.sorte !== 'boss' && o.etat !== 'meurt').length;
      const choix = ['spirale', 'eventail', 'ruee', 'anneaux'];
      if (A.invocation.jetons[ph] && sbires < A.invocation.max) choix.push('invocation', 'invocation');
      const possibles = choix.filter((a) => a !== b.derniere);
      b.attaque = possibles[Math.floor(Math.random() * possibles.length)];
      b.derniere = b.attaque;
      b.t = 0;
      b.n = 0;
      b.emis = 0;
      b.sous = 'vise';
      b.angle = Math.random() * Math.PI * 2;
    }
    return [ux * e.vitesse, uy * e.vitesse];
  }
  b.t += dt;
  const fin = () => {
    b.attaque = null;
    b.t = B.marche[ph];
  };
  const prete = b.t >= B.preavis;
  switch (b.attaque) {
    case 'spirale': {
      const S = A.spirale;
      if (!prete) return [0, 0];
      b.emis -= dt;
      while (b.emis <= 0) {
        b.emis += S.cadence[ph];
        for (let k = 0; k < S.bras[ph]; k++) bulle(m, e.x, y0, b.angle + (k * Math.PI * 2) / S.bras[ph], S.vitesse, r);
        b.angle += S.pas * (ph === 2 ? -1 : 1);
        m.evenements.push({ type: 'tirEnnemi', doux: true });
      }
      if (b.t > B.preavis + S.duree) fin();
      return [0, 0];
    }
    case 'eventail': {
      const S = A.eventail;
      if (prete && b.t >= B.preavis + b.n * S.ecart) {
        const n = S.bulles[ph];
        const a0 = vise();
        for (let k = 0; k < n; k++) bulle(m, e.x, y0, a0 + (k / (n - 1) - 0.5) * S.angle, S.vitesse, r);
        m.evenements.push({ type: 'tirEnnemi' });
        b.n++;
        if (b.n >= S.salves[ph]) fin();
      }
      return [ux * e.vitesse * 0.4, uy * e.vitesse * 0.4];
    }
    case 'anneaux': {
      const S = A.anneaux;
      if (prete && b.t >= B.preavis + b.n * S.ecart) {
        // Un trou dans l'anneau, à côté de la direction du héros : il faut s'y glisser
        const trou = vise() + (Math.random() - 0.5) * 1.4;
        for (let k = 0; k < S.bulles; k++) {
          const a = trou + (k / S.bulles) * Math.PI * 2;
          const ecart = Math.abs(((k / S.bulles) * Math.PI * 2 + Math.PI) % (Math.PI * 2) - Math.PI);
          if (ecart < (S.trou / S.bulles) * Math.PI) continue;
          bulle(m, e.x, y0, a, S.vitesse, r);
        }
        m.evenements.push({ type: 'tirEnnemi' });
        b.n++;
        if (b.n >= S.fois[ph]) fin();
      }
      return [0, 0];
    }
    case 'ruee': {
      const S = A.ruee;
      if (b.sous === 'vise') {
        // Il vise (ligne rouge au sol), tremble, puis fonce
        const a = vise();
        b.dir = [Math.cos(a), Math.sin(a)];
        if (b.t >= S.preavis) {
          b.sous = 'fonce';
          b.t = 0;
          m.evenements.push({ type: 'ruee' });
        }
        return [0, 0];
      }
      if (b.t >= S.duree || e.mur) {
        if (e.mur) {
          m.secousse = Math.max(m.secousse, 4);
          for (let k = 0; k < S.eclats[ph]; k++) bulle(m, e.x, y0, (k / S.eclats[ph]) * Math.PI * 2 + Math.random(), S.vitesse * 0.35, r);
          m.evenements.push({ type: 'porteFerme' });
        }
        e.mur = false;
        b.n++;
        if (b.n >= S.fois[ph]) fin();
        else {
          b.sous = 'vise';
          b.t = B.preavis * 0.4; // ruées suivantes : préavis plus court
        }
        return [0, 0];
      }
      return [b.dir[0] * S.vitesse, b.dir[1] * S.vitesse];
    }
    case 'invocation': {
      if (prete) {
        for (let k = 0; k < A.invocation.jetons[ph]; k++) {
          const a = (k / A.invocation.jetons[ph]) * Math.PI * 2 + Math.random();
          const s = creerEnnemi(m.cfg, 'jeton', e.x + Math.cos(a) * 40, e.y + Math.sin(a) * 26, { etage: e.etage });
          s.x = Math.max(20, Math.min(m.salle.W - 20, s.x));
          s.y = Math.max(20, Math.min(m.salle.H - 20, s.y));
          if (!libre(m, s.x, s.y, 7)) [s.x, s.y] = [e.x, e.y];
          m.ennemis.push(s);
        }
        m.evenements.push({ type: 'bossRugit', doux: true });
        fin();
      }
      return [0, 0];
    }
  }
  fin();
  return [0, 0];
}

// Chaque ennemi vise le joueur debout le plus proche (le monde pointe sur lui
// le temps de le mettre à jour : jeu/joueurs.js)
export function majEnnemis(m, dt) {
  const avant = m.P;
  let j = m.joueur;
  for (const e of m.ennemis) {
    const cible = plusProche(m, e.x, e.y);
    if (cible) contexte(m, cible);
    j = m.joueur;
    const E = m.cfg.ennemis[e.sorte];
    const G = gabarit(m.cfg, e);
    e.t += dt;
    e.tAnim += dt;
    e.flash = Math.max(0, e.flash - dt);
    if (e.etat === 'apparait') {
      if (e.t >= m.cfg.apparition) {
        e.etat = 'actif';
        e.t = 0;
      }
      continue;
    }
    if (e.etat === 'meurt') {
      if (e.t >= dureeMort(E)) e.fini = true;
      continue;
    }
    const dx = j.x - e.x;
    const dy = j.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    let ux = dx / d;
    let uy = dy / d;
    let vitesse = e.vitesse;
    if (m.perdu) vitesse *= 0.3;
    // Braises des élites
    if (e.elite && Math.random() < dt * 7) particule(m, { x: e.x + (Math.random() - 0.5) * 14, y: e.y - Math.random() * 20, vx: (Math.random() - 0.5) * 10, vy: -20 - Math.random() * 15, vie: 0.5, couleur: Math.random() < 0.6 ? m.cfg.ennemis.elite.couleur : '#ffb0a0', frein: 1 });
    // Héros hors de vue (derrière un mur) : on le contourne
    const detour = e.b || E.spectre ? null : chemin(m, e, G.rayon);

    // Bouteille : s'éloigne si le héros est trop près, approche s'il est loin, tourne sinon
    if (E.distance) {
      const ecart = d - E.distance;
      const tx = -uy * e.tourne;
      const ty = ux * e.tourne;
      const k = Math.max(-1, Math.min(1, ecart / 25));
      ux = ux * k + tx * (1 - Math.abs(k)) * 0.8;
      uy = uy * k + ty * (1 - Math.abs(k)) * 0.8;
      const n = Math.hypot(ux, uy) || 1;
      ux /= n;
      uy /= n;
    }
    if (detour) [ux, uy] = detour;

    let voulu = null;
    if (e.b) voulu = majBoss(m, e, dt, ux, uy);
    e.anim = null;
    // Squelette : il marche, s'arrête pour viser, puis fonce droit
    const Ch = E.charge;
    if (Ch && !m.perdu) {
      const c = e.ch;
      c.t -= dt;
      if (c.phase === 'marche' && c.t <= 0 && d < Ch.portee && voit(m, e.x, e.y - 6, j.x, j.y - 6)) {
        c.phase = 'vise';
        c.t = Ch.preparation;
        c.dir = [dx / d, dy / d];
      } else if (c.phase === 'vise') {
        voulu = [0, 0];
        e.anim = 'prepare';
        if (c.t <= 0) {
          c.phase = 'fonce';
          c.t = Ch.duree;
          m.evenements.push({ type: 'tirEnnemi' });
        }
      } else if (c.phase === 'fonce') {
        voulu = [c.dir[0] * Ch.vitesse, c.dir[1] * Ch.vitesse];
        e.anim = 'charge';
        if (Math.random() < dt * 40) particule(m, { x: e.x, y: e.y, vx: -c.dir[0] * 30, vy: -10, vie: 0.3, couleur: '#a89f8c', frein: 4 });
        if (c.t <= 0 || e.mur) {
          c.phase = 'marche';
          c.t = Ch.recharge * (0.8 + Math.random() * 0.4);
          e.mur = false;
        }
      }
    }
    // Fantôme : il ondule, et s'efface par moments (il file alors)
    const Sp = E.spectre;
    if (Sp) {
      const cycle = (e.t + e.tAnim * 3) % (Sp.visible + Sp.cache);
      e.cache = cycle > Sp.visible;
      const o = Math.sin(e.t * Sp.frequence * Math.PI * 2 * 0.25 + e.tAnim * 9) * Sp.ondule;
      const ox = ux - uy * o;
      const oy = uy + ux * o;
      const n = Math.hypot(ox, oy) || 1;
      ux = ox / n;
      uy = oy / n;
      if (e.cache) vitesse *= Sp.elan;
    }

    // Écartement entre ennemis
    for (const o of m.ennemis) {
      if (o === e || o.etat === 'meurt') continue;
      const ox = e.x - o.x;
      const oy = e.y - o.y;
      const od = Math.hypot(ox, oy);
      const min = G.rayon + gabarit(m.cfg, o).rayon + 4;
      if (od > 0 && od < min) {
        ux += (ox / od) * (1 - od / min) * 1.5;
        uy += (oy / od) * (1 - od / min) * 1.5;
      }
    }
    const fonce = (e.b?.attaque === 'ruee' && e.b.sous === 'fonce') || e.ch?.phase === 'fonce';
    const k = 1 - Math.exp(-(fonce ? 25 : 8) * dt);
    e.vx += ((voulu ? voulu[0] : ux * vitesse) - e.vx) * k;
    e.vy += ((voulu ? voulu[1] : uy * vitesse) - e.vy) * k;
    const f = Math.exp(-10 * dt);
    e.kx *= f;
    e.ky *= f;
    // Il regarde où il va ; le cracheur (qui recule et tourne autour) et le
    // squelette qui vise regardent le héros
    if (E.distance || e.ch?.phase === 'vise') e.face = dx >= 0 ? 1 : -1;
    else if (Math.abs(e.vx) > 8) e.face = Math.sign(e.vx);
    if (Sp) {
      // (à travers les murs, mais pas hors de la salle)
      e.x = Math.max(12, Math.min(m.salle.W - 12, e.x + (e.vx + e.kx) * dt));
      e.y = Math.max(16, Math.min(m.salle.H - 8, e.y + (e.vy + e.ky) * dt));
    } else {
      const bloque = glisser(m, e, (e.vx + e.kx) * dt, (e.vy + e.ky) * dt, G.rayon, 6);
      if (fonce && (bloque.bx || bloque.by)) e.mur = true; // ruée finie contre un mur
    }

    // Contact
    if (!e.cache && d < G.rayon + m.cfg.joueur.rayon + 3) blesserJoueur(m, E.contact, e.x, e.y);

    // Mini-boss : une salve en anneau de temps en temps (il clignote avant),
    // avec un trou de deux bulles tourné au hasard (on peut s'y glisser)
    if (e.chef && !m.perdu) {
      const S = m.cfg.salles.chef.salve;
      e.salve -= dt;
      if (e.salve <= 0) {
        const n = S.bulles + (e.etage - 1) * S.parEtage;
        const a0 = Math.random() * Math.PI * 2;
        const y0 = e.y + G.corps[1] * 0.5;
        for (let k = 2; k < n; k++) bulle(m, e.x, y0, a0 + (k / n) * Math.PI * 2, S.vitesse, S.rayon);
        m.evenements.push({ type: 'tirEnnemi' });
        m.secousse = Math.max(m.secousse, 1.5);
        e.salve = S.cadence * (0.85 + Math.random() * 0.3);
      }
    }

    // Tir (après un préavis où il clignote) ; étage 2 et plus : en éventail
    const T = E.tir;
    if (T && !e.b && !m.perdu) {
      e.tir -= dt;
      // Pas de tir sans voir le héros : il attend, prêt
      // (juste avant son préavis : elle ne le commence qu'une fois le héros en vue)
      if (e.tir <= T.preavis && !voit(m, e.x, e.y - 6, j.x, j.y - 6)) e.tir = T.preavis + 0.15;
      if (e.tir <= 0) {
        const y0 = e.y + G.corps[1] * 0.55;
        const a = Math.atan2(j.y - 10 - y0, j.x - e.x);
        const n = e.elite ? (e.etage >= 2 ? 5 : 3) : e.etage >= 2 && T.eventail ? 3 : 1;
        for (let k = 0; k < n; k++) bulle(m, e.x, y0, a + (k - (n - 1) / 2) * (T.eventail ?? 0), T.vitesse, T.rayon);
        m.evenements.push({ type: 'tirEnnemi' });
        e.tir = T.cadence * e.tirMult * (0.8 + Math.random() * 0.4);
      }
    }
  }
  if (avant) contexte(m, avant);
  m.ennemis = m.ennemis.filter((e) => !e.fini);
}

// Préavis de tir ou d'attaque en cours (l'ennemi clignote)
export function ennemiPrevient(m, e) {
  const E = m.cfg.ennemis[e.sorte];
  if (e.etat !== 'actif') return false;
  if (e.b) return e.b.colere > 0 || (e.b.attaque && (e.b.attaque === 'ruee' ? e.b.sous === 'vise' : e.b.t < E.preavis));
  if (e.chef && e.salve < m.cfg.salles.chef.salve.preavis) return true;
  return (!!E.tir && e.tir < E.tir.preavis) || e.ch?.phase === 'vise';
}

export function majProjectiles(m, dt) {
  const avant = m.P;
  const { W, H } = m.salle;
  for (const p of m.projectiles) {
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    // Les bulles volent à hauteur de corps : leur ombre (8 px plus bas) touche les murs
    const dedans = p.x >= 0 && p.x < W && p.y + 8 >= 0 && p.y + 8 < H;
    if (p.x < -4 || p.x > W + 4 || p.y < -8 || p.y > H + 4 || (dedans && murEn(m, p.x, p.y + 8))) {
      p.fini = true;
      for (let i = 0; i < 3; i++) particule(m, { x: p.x, y: p.y, vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60, vie: 0.2, couleur: m.cfg.bulles.couleur, frein: 4 });
      continue;
    }
    // Un héros est touché au milieu du corps
    for (const P of m.joueurs) {
      const q = P.joueur;
      if (P.aTerre || Math.hypot(p.x - q.x, p.y - (q.y - 9 - q.z)) >= p.r * 0.6 + 5) continue; // (touche moins grand que la bulle : plus juste)
      contexte(m, P);
      if (blesserJoueur(m, 1, p.x - p.vx, p.y - p.vy)) {
        p.fini = true;
        break;
      }
    }
  }
  if (avant) contexte(m, avant);
  m.projectiles = m.projectiles.filter((p) => !p.fini);
}
