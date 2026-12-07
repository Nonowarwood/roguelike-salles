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
// Nouveaux venus (décembre 2026, voir CONFIG.ennemis) : rat (en bande), garde
// (bouclier de face), golem (frappe le sol), tireur (laser puis balle
// rapide), soigneur (soigne les autres), bombe (explose près du héros),
// bandit manchot (tourelle). Affixes d'élite : CONFIG.ennemis.elite.affixes ;
// les flaques toxiques sont dans m.flaques ({ x, y, r, t, duree }).

import { particule, nombre, nouvelId, impact } from './particules.js';
import { glisser, chemin, voit, murEn, libre } from './forme.js';
import { contexte, plusProche, mettreATerre } from './joueurs.js';
import { lacherArgent, valeurEnnemi } from './argent.js';
import { apresMort, glacer, niveauAtout } from './atouts.js';
import { couvertureEn } from './couverture.js';
import { toucherCarton } from './carton.js';

export function creerEnnemi(cfg, sorte, x, y, mult = {}) {
  const E = cfg.ennemis[sorte];
  const El = mult.elite ? cfg.ennemis.elite : null;
  const pv = Math.round(E.pv * (mult.pv ?? 1) * (El?.pv ?? 1));
  const affixe = El && mult.affixe ? mult.affixe : null;
  const bulle = affixe === 'bouclier' ? Math.round(pv * El.affixes.bouclier.part) : 0;
  return {
    id: nouvelId(),
    sorte,
    variante: E.variantes ? Math.floor(Math.random() * E.variantes.length) : undefined, // (le soldat : jeu/rendu)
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
    affixe, // (élite : CONFIG.ennemis.elite.affixes)
    bulle, // bouclier d'élite : PV de la bulle
    bulleMax: bulle,
    flaque: 0, // (toxique : prochaine flaque)
    froid: 0, // ralenti (atout « balles froides »)
    garde: E.bouclier ? Math.random() * Math.PI * 2 : null, // angle du bouclier du garde
    frappe: E.frappe ? { phase: 'marche', t: E.frappe.recharge * 0.5 } : null, // golem
    laser: E.laser ? { phase: 'marche', t: E.laser.recharge * (0.4 + Math.random() * 0.6), angle: 0 } : null, // tireur
    soin: E.soutien ? E.soutien.cadence * (0.5 + Math.random() * 0.5) : 0, // soigneur : prochain soin
    lien: null, // soigneur : { id (soigné), t } (trait vert)
    meche: null, // bombe : secondes avant d'exploser
    salves: E.salves ? { phase: 'attend', t: E.salves.cadence * (0.4 + Math.random() * 0.6), motif: null, n: 0, emis: 0, angle: 0 } : null, // bandit
    fini: false,
  };
}

// Explosion en (x, y) : les ennemis dans `rayon` prennent `degats`, et les
// héros un cœur si `heros` (bombe, atout « mort explosive »)
export function exploser(m, x, y, rayon, degats, heros = true) {
  m.secousse = Math.max(m.secousse, 6);
  m.ondes.push({ x, y, t: 0, r: rayon, couleur: '#ffb347' });
  m.evenements.push({ type: 'explosion' });
  for (let i = 0; i < 34; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 30 + Math.random() * rayon * 2.6;
    const c = ['#fff3b0', '#ffb347', '#ff6b3a', '#ff4d5e', '#6b5d52'][i % 5];
    particule(m, { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 - 20, vie: 0.3 + Math.random() * 0.4, couleur: c, taille: Math.random() < 0.5 ? 2 : 1, frein: 4 });
  }
  for (const e of [...m.ennemis]) {
    if (!ennemiTouchable(e)) continue;
    if (Math.hypot(e.x - x, (e.y - y) * 1.3) < rayon + gabarit(m.cfg, e).rayon) toucherEnnemi(m, e, degats, e.x - x, e.y - y);
  }
  if (!heros) return;
  const avant = m.P;
  for (const P of m.joueurs) {
    if (P.aTerre || Math.hypot(P.joueur.x - x, (P.joueur.y - y) * 1.3) >= rayon + 4) continue;
    contexte(m, P);
    blesserJoueur(m, 1, x, y);
  }
  if (avant) contexte(m, avant);
}

// Un ennemi vient de mourir (sa planche de mort démarre) : ce qu'il laisse
function mourir(m, e) {
  const E = m.cfg.ennemis[e.sorte];
  const Af = m.cfg.ennemis.elite.affixes;
  // Bombe abattue : elle explose aussitôt, sans laisser de cadavre
  if (E.explosion && !e.explose) {
    e.explose = true;
    e.fini = true;
    exploser(m, e.x, e.y - 6, E.explosion.rayon, E.explosion.degats);
  }
  // Scission : de petites copies jaillissent
  if (e.affixe === 'scission') {
    const S = Af.scission;
    for (let k = 0; k < S.nombre; k++) {
      const c = creerEnnemi(m.cfg, e.sorte, e.x, e.y, { etage: e.etage });
      c.pv = c.pvMax = Math.max(1, Math.round(e.pvMax * S.pv));
      c.taille = (e.taille ?? 1) * S.taille;
      c.etat = 'actif';
      c.t = 0;
      const a = (k / S.nombre) * Math.PI * 2 + Math.random();
      c.kx = Math.cos(a) * 160;
      c.ky = Math.sin(a) * 120;
      m.ennemis.push(c);
    }
  }
  // Martyre : un anneau de bulles
  if (e.affixe === 'martyre') {
    const M = Af.martyre;
    const a0 = Math.random() * Math.PI * 2;
    for (let k = 0; k < M.bulles; k++) bulle(m, e.x, e.y - 10, a0 + (k / M.bulles) * Math.PI * 2, M.vitesse, 5);
    m.evenements.push({ type: 'tirEnnemi' });
  }
  apresMort(m, e);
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

// Arme tenue (variantes : le soldat) : le point où il la tient (ses mains,
// à la taille, un peu du côté où il vise) et le bout du canon quand il vise
// `angle` (l'arme est retournée quand il vise à gauche). Le chef tient une
// arme du héros (armeChef), à l'échelle 1.
export function armeTenue(cfg, e) {
  const E = cfg.ennemis[e.sorte];
  if (e.chef && E.armeChef) return { ...E.armeChef, echelle: 1 };
  const V = E.variantes?.[e.variante ?? 0];
  return V ? { ...V, echelle: e.taille ?? 1 } : null;
}
export function prise(cfg, e, angle = 0) {
  const E = cfg.ennemis[e.sorte];
  const k = e.taille ?? 1;
  return [e.x + Math.cos(angle) * 3 * k, e.y + E.corps[1] * 0.33 * k];
}
export function canon(cfg, e, angle) {
  const E = cfg.ennemis[e.sorte];
  const V = armeTenue(cfg, e);
  if (!V) return [e.x, e.y + E.corps[1] * 0.6 * (e.taille ?? 1)];
  const [x, y] = prise(cfg, e, angle);
  const k = V.echelle;
  const dx = (V.bouche[0] - V.prise[0]) * k;
  const dy = (V.bouche[1] - V.prise[1]) * k * (Math.cos(angle) < 0 ? -1 : 1);
  return [x + Math.cos(angle) * dx - Math.sin(angle) * dy, y + Math.sin(angle) * dx + Math.cos(angle) * dy];
}

export const ennemiTouchable = (e) => e.etat === 'actif' && !e.cache;
export const ennemisVivants = (m) => m.ennemis.some((e) => e.etat !== 'meurt');

// Le héros prend un coup venant de (ox, oy)
export function blesserJoueur(m, degats, ox, oy) {
  const j = m.joueur;
  const V = m.cfg.vie;
  if (j.invincible || m.dieu || j.blesse > 0 || j.pv <= 0 || m.perdu) return false; // (m.dieu : menu de debug)
  // Gilet pare-balles (atout) : le 1er coup de la salle ne compte pas
  if (niveauAtout(m, 'gilet') && !j.gilet) {
    j.gilet = true;
    j.blesse = V.invincible;
    m.secousse = Math.max(m.secousse, 3);
    nombre(m, j.x, j.y - 34, 'GILET', '#8fa3b0');
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      particule(m, { x: j.x, y: j.y - 10, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60, vie: 0.3, couleur: i % 2 ? '#8fa3b0' : '#ffffff', frein: 4 });
    }
    m.evenements.push({ type: 'mur' });
    return true;
  }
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

// Rend false si le coup est arrêté (boss qui rugit, bouclier du garde).
// o : { couleur (du chiffre : coup critique…), froid (atout) }
export function toucherEnnemi(m, e, degats, vx, vy, o = {}) {
  const E = gabarit(m.cfg, e);
  const Ep = m.cfg.ennemis[e.sorte];
  if (e.b?.colere > 0) {
    // Boss qui rugit : les balles ricochent
    for (let i = 0; i < 3; i++) particule(m, { x: e.x - Math.sign(vx) * 10, y: e.y + E.corps[1] / 2, vx: -vx * 0.2 + (Math.random() - 0.5) * 60, vy: -vy * 0.2 + (Math.random() - 0.5) * 60, vie: 0.2, couleur: '#ffffff', frein: 5 });
    return false;
  }
  // Garde : son bouclier arrête ce qui arrive de face
  const v = Math.hypot(vx, vy) || 1;
  if (Ep.bouclier && e.garde != null && (vx || vy) && (vx / v) * Math.cos(e.garde) + (vy / v) * Math.sin(e.garde) < -Math.cos(Ep.bouclier.arc)) {
    const bx = e.x + Math.cos(e.garde) * 9;
    const by = e.y + E.corps[1] / 2;
    for (let i = 0; i < 5; i++) particule(m, { x: bx, y: by, vx: Math.cos(e.garde) * 60 + (Math.random() - 0.5) * 70, vy: (Math.random() - 0.5) * 70, vie: 0.15 + Math.random() * 0.1, couleur: i % 2 ? '#ffe08a' : '#ffffff', frein: 6 });
    e.garde += (Math.random() - 0.5) * 0.08; // (il encaisse)
    e.pare = m.temps; // (le bouclier flashe : rendu/dessin.js)
    m.evenements.push({ type: 'mur' });
    return false;
  }
  m.charge = Math.min(m.cfg.de.charge, m.charge + Math.min(degats, e.pv + e.bulle));
  // Bouclier d'élite : la bulle encaisse d'abord
  if (e.bulle > 0) {
    const pris = Math.min(e.bulle, degats);
    e.bulle -= pris;
    degats -= pris;
    for (let i = 0; i < 3; i++) particule(m, { x: e.x + (Math.random() - 0.5) * 16, y: e.y + E.corps[1] / 2 + (Math.random() - 0.5) * 16, vx: (Math.random() - 0.5) * 50, vy: (Math.random() - 0.5) * 50, vie: 0.25, couleur: m.cfg.ennemis.elite.affixes.bouclier.couleur, frein: 4 });
    if (e.bulle <= 0) {
      m.evenements.push({ type: 'cartonCasse' });
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        particule(m, { x: e.x + Math.cos(a) * 12, y: e.y + E.corps[1] / 2 + Math.sin(a) * 12, vx: Math.cos(a) * 70, vy: Math.sin(a) * 70, vie: 0.35, couleur: i % 2 ? '#ffffff' : m.cfg.ennemis.elite.affixes.bouclier.couleur, frein: 4 });
      }
    }
    if (degats <= 0) {
      e.flash = 0.04;
      m.evenements.push({ type: 'chair' });
      return true;
    }
  }
  e.pv = Math.max(0, e.pv - degats);
  e.flash = 0.07;
  if (o.froid) glacer(m, e);
  const recul = e.sorte === 'boss' || Ep.fixe ? 0 : Ep.lourd ? 12 : e.chef ? 25 : 70;
  e.kx += (vx / v) * recul;
  e.ky += (vy / v) * recul;
  nombre(m, e.x, e.y + E.corps[1] - 4, String(degats), o.couleur);
  for (let i = 0; i < 4; i++) {
    const a = Math.atan2(vy, vx) + (Math.random() - 0.5) * 1.6;
    const s = 40 + Math.random() * 50;
    particule(m, { x: e.x, y: e.y + E.corps[1] / 2, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, vie: 0.3 + Math.random() * 0.2, couleur: Ep.eclats[i % Ep.eclats.length], taille: Math.random() < 0.3 ? 2 : 1, gravite: 240, frein: 2 });
  }
  if (e.pv <= 0) {
    e.etat = 'meurt';
    e.t = 0;
    m.evenements.push({ type: e.sorte === 'boss' ? 'bossMeurt' : 'ennemiMeurt' });
    // (× l'argent de la règle de la salle : le dé de destin)
    lacherArgent(m, e.x, e.y - 4, Math.round(valeurEnnemi(m.cfg, e, m.etage?.numero ?? 1) * (e.chef ? m.cfg.salles.chef.argent : 1) * (m.salle?.difficulte?.argent ?? 1)));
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
    mourir(m, e);
  } else m.evenements.push({ type: 'chair' });
  return true;
}

// Durée de la mort (planche « mort », ou un clignotement pour le boss)
const dureeMort = (E) => (E.planches?.mort ? E.planches.mort.images / E.planches.mort.fps + 0.25 : 0.9);

function bulle(m, x, y, angle, vitesse, r) {
  m.projectiles.push({ id: nouvelId(), x, y, vx: Math.cos(angle) * vitesse, vy: Math.sin(angle) * vitesse, r, t: 0 });
}

// Nouveaux venus : ce qu'ils font de spécial à chaque image. Rend la vitesse
// voulue [vx, vy] quand ils s'arrêtent ou foncent (sinon null : ils marchent
// selon (ux, uy)). j : le héros visé, d : sa distance.
function majSpecial(m, e, E, dt, j, d, ux, uy) {
  const dx = j.x - e.x;
  const dy = j.y - e.y;
  // Garde : son bouclier tourne vers le héros, lentement
  if (E.bouclier) {
    const cible = Math.atan2(dy, dx);
    let ecart = cible - e.garde;
    ecart = Math.atan2(Math.sin(ecart), Math.cos(ecart));
    e.garde += Math.sign(ecart) * Math.min(Math.abs(ecart), E.bouclier.tourne * dt);
  }
  // Golem : il s'arrête, le cercle grandit au sol, il frappe
  const F = E.frappe;
  if (F && !m.perdu) {
    const f = e.frappe;
    f.t -= dt;
    if (f.phase === 'marche' && f.t <= 0 && d < F.portee) {
      f.phase = 'prepare';
      f.t = F.preavis;
    } else if (f.phase === 'prepare') {
      if (f.t <= 0) {
        f.phase = 'marche';
        f.coup = m.temps; // (rendu : il se relève)
        f.t = F.recharge * e.tirMult * (0.8 + Math.random() * 0.4);
        m.secousse = Math.max(m.secousse, 6);
        m.evenements.push({ type: 'atterrit' }, { type: 'porteFerme' });
        const avant = m.P;
        for (const P of m.joueurs) if (!P.aTerre && Math.hypot(P.joueur.x - e.x, (P.joueur.y - e.y) * 1.3) < F.rayon * (e.taille ?? 1)) {
          contexte(m, P);
          blesserJoueur(m, 1, e.x, e.y);
        }
        if (avant) contexte(m, avant);
        const n = F.bulles + (e.elite ? 6 : 0);
        const a0 = Math.random() * Math.PI * 2;
        for (let k = 0; k < n; k++) bulle(m, e.x, e.y - 6, a0 + (k / n) * Math.PI * 2, F.vitesse, 5);
        for (let i = 0; i < 26; i++) {
          const a = Math.random() * Math.PI * 2;
          const v = 40 + Math.random() * 90;
          particule(m, { x: e.x + Math.cos(a) * 14, y: e.y + Math.sin(a) * 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.45 - 10, vie: 0.4 + Math.random() * 0.3, couleur: Math.random() < 0.5 ? '#6b5d52' : '#9a8a78', taille: Math.random() < 0.4 ? 2 : 1, frein: 3 });
        }
      } else return [0, 0];
    }
  }
  // Tireur : il vise (le laser suit le héros), se fige, tire
  const L = E.laser;
  if (L && !m.perdu) {
    const l = e.laser;
    l.t -= dt;
    const y0 = E.variantes ? prise(m.cfg, e)[1] : e.y + gabarit(m.cfg, e).corps[1] * 0.6;
    if (l.phase === 'marche') {
      if (l.t <= 0 && voit(m, e.x, e.y - 6, j.x, j.y - 6)) {
        l.phase = 'vise';
        l.t = L.vise;
      } else if (l.t <= 0) l.t = 0.2;
    } else if (l.phase === 'vise') {
      l.angle = Math.atan2(j.y - 10 - y0, j.x - e.x);
      if (l.t <= 0) {
        l.phase = 'fige';
        l.t = L.fige;
      }
      return [0, 0];
    } else if (l.phase === 'fige') {
      if (l.t <= 0) {
        const [bx, by] = canon(m.cfg, e, l.angle);
        bulle(m, bx, by, l.angle, L.vitesse, L.rayon);
        if (e.elite) for (const s of [-0.12, 0.12]) bulle(m, bx, by, l.angle + s, L.vitesse, L.rayon);
        particule(m, { x: bx, y: by, vx: Math.cos(l.angle) * 60, vy: Math.sin(l.angle) * 60, vie: 0.12, couleur: '#ffe08a', taille: 2, frein: 8 });
        m.evenements.push({ type: 'tirEnnemi' });
        m.secousse = Math.max(m.secousse, 1.5);
        l.phase = 'marche';
        l.coup = m.temps; // (rendu : la bouche ouverte, un instant)
        l.t = L.recharge * e.tirMult * (0.8 + Math.random() * 0.4);
      }
      return [0, 0];
    }
  }
  // Soigneur : il soigne celui qui en a le plus besoin
  const So = E.soutien;
  if (So) {
    if (e.lien) e.lien.t -= dt;
    e.soin -= dt;
    if (e.soin <= 0) {
      const cible = m.ennemis
        .filter((o) => o !== e && o.sorte !== 'boss' && ennemiTouchable(o) && o.pv < o.pvMax && Math.hypot(o.x - e.x, o.y - e.y) < So.portee)
        .sort((a, b) => a.pv / a.pvMax - b.pv / b.pvMax)[0];
      if (cible) {
        const gain = Math.min(cible.pvMax - cible.pv, Math.ceil(cible.pvMax * So.soin));
        cible.pv += gain;
        nombre(m, cible.x, cible.y + gabarit(m.cfg, cible).corps[1] - 4, `+${gain}`, '#3dff7f');
        e.lien = { id: cible.id, t: 0.4 };
        for (let i = 0; i < 8; i++) particule(m, { x: cible.x + (Math.random() - 0.5) * 14, y: cible.y - Math.random() * 20, vx: 0, vy: -30 - Math.random() * 20, vie: 0.5, couleur: i % 2 ? '#3dff7f' : '#ffffff', frein: 1 });
        m.evenements.push({ type: 'ramasse', doux: true });
        e.soin = So.cadence * e.tirMult;
      } else e.soin = 0.5;
    }
  }
  // Bombe : près d'un héros, la mèche brûle, puis elle explose
  const X = E.explosion;
  if (X && !m.perdu) {
    if (e.meche == null && d < X.portee) {
      e.meche = X.meche;
      m.evenements.push({ type: 'vide' });
    }
    if (e.meche != null) {
      e.meche -= dt;
      if (Math.random() < dt * 30) particule(m, { x: e.x + 3, y: e.y - 20, vx: (Math.random() - 0.5) * 30, vy: -30, vie: 0.25, couleur: Math.random() < 0.5 ? '#fff3b0' : '#ff6b3a', frein: 2 });
      if (e.meche <= 0) {
        e.explose = true;
        e.etat = 'meurt';
        e.t = 0;
        e.fini = true;
        exploser(m, e.x, e.y - 6, X.rayon, X.degats);
      }
      return [0, 0];
    }
  }
  // Bandit manchot : ses rouleaux tournent, puis il tire un motif
  const B = E.salves;
  if (B && !m.perdu) {
    const S = e.salves;
    const y0 = e.y - 20;
    const vise = () => Math.atan2(j.y - 10 - y0, j.x - e.x);
    if (S.phase === 'attend') {
      S.t -= dt;
      if (S.t <= 0 && voit(m, e.x, e.y - 6, j.x, j.y - 6)) {
        S.phase = 'tire';
        S.motif = ['anneau', 'spirale', 'eventail'][Math.floor(Math.random() * 3)];
        S.n = 0;
        S.t = 0;
        S.emis = 0;
        S.angle = Math.random() * Math.PI * 2;
      } else if (S.t <= 0) S.t = 0.3;
    } else {
      S.t += dt; // (S.t compte alors le temps depuis le début du motif)
      let fini = false;
      if (S.motif === 'anneau') {
        const n = B.anneau + (e.elite ? 6 : 0);
        for (let k = 0; k < n; k++) bulle(m, e.x, y0, S.angle + (k / n) * Math.PI * 2, B.vitesse, B.rayon);
        m.evenements.push({ type: 'tirEnnemi' });
        fini = true;
      } else if (S.motif === 'spirale') {
        const P = B.spirale;
        S.emis -= dt;
        while (S.emis <= 0) {
          S.emis += P.cadence;
          for (let k = 0; k < P.bras; k++) bulle(m, e.x, y0, S.angle + (k * Math.PI * 2) / P.bras, B.vitesse * 0.85, B.rayon);
          S.angle += P.pas;
          m.evenements.push({ type: 'tirEnnemi', doux: true });
        }
        fini = S.t >= P.duree;
      } else {
        const P = B.eventail;
        if (S.t >= S.n * P.ecart) {
          const a0 = vise();
          for (let k = 0; k < P.bulles; k++) bulle(m, e.x, y0, a0 + (k / (P.bulles - 1) - 0.5) * P.angle, B.vitesse * 1.15, B.rayon);
          m.evenements.push({ type: 'tirEnnemi' });
          S.n++;
        }
        fini = S.n >= P.fois;
      }
      if (fini) {
        S.phase = 'attend';
        S.t = B.cadence * e.tirMult * (0.85 + Math.random() * 0.3);
      }
    }
    return [0, 0];
  }
  return null;
}

// Flaques des élites toxiques : elles s'effacent ; un héros dedans est blessé
function majFlaques(m, dt) {
  if (!m.flaques?.length) return;
  for (const f of m.flaques) f.t += dt;
  m.flaques = m.flaques.filter((f) => f.t < f.duree);
  const avant = m.P;
  for (const P of m.joueurs) {
    if (P.aTerre || P.joueur.roulade || P.joueur.z > 2) continue;
    if (!m.flaques.some((f) => f.t > 0.3 && Math.hypot(P.joueur.x - f.x, (P.joueur.y - f.y) * 1.6) < f.r)) continue;
    contexte(m, P);
    blesserJoueur(m, 1, P.joueur.x, P.joueur.y - 1);
  }
  if (avant) contexte(m, avant);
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
  majFlaques(m, dt);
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
    // Affixes et effets
    const Af = m.cfg.ennemis.elite.affixes;
    const rage = e.affixe === 'rage' && e.pv < e.pvMax * Af.rage.seuil;
    if (rage) {
      vitesse *= Af.rage.vitesse;
      if (Math.random() < dt * 14) particule(m, { x: e.x + (Math.random() - 0.5) * 14, y: e.y - Math.random() * 24, vx: 0, vy: -40, vie: 0.3, couleur: '#ff2e4c', frein: 1 });
    }
    if (e.froid > 0) {
      e.froid -= dt;
      vitesse *= 0.5;
      if (Math.random() < dt * 8) particule(m, { x: e.x + (Math.random() - 0.5) * 12, y: e.y - Math.random() * 20, vx: 0, vy: -12, vie: 0.4, couleur: '#a8e4ff', frein: 1 });
    }
    if (e.affixe === 'toxique') {
      e.flaque -= dt;
      if (e.flaque <= 0) {
        const T = Af.toxique;
        e.flaque = T.cadence;
        (m.flaques ??= []).push({ x: e.x, y: e.y, r: T.rayon * (0.8 + Math.random() * 0.4), t: 0, duree: T.duree });
      }
    }
    // Braises des élites
    if (e.elite && Math.random() < dt * 7) particule(m, { x: e.x + (Math.random() - 0.5) * 14, y: e.y - Math.random() * 20, vx: (Math.random() - 0.5) * 10, vy: -20 - Math.random() * 15, vie: 0.5, couleur: Math.random() < 0.6 ? m.cfg.ennemis.elite.couleur : '#ffb0a0', frein: 1 });
    // Héros hors de vue (derrière un mur) : on le contourne
    const detour = e.b || E.spectre || E.fixe ? null : chemin(m, e, G.rayon);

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

    // Rat : il zigzague
    if (E.zigzag) {
      const o = Math.sin(e.t * 9 + e.tAnim * 20) * E.zigzag;
      [ux, uy] = [ux - uy * o, uy + ux * o];
      const n = Math.hypot(ux, uy) || 1;
      ux /= n;
      uy /= n;
    }

    let voulu = null;
    if (e.b) voulu = majBoss(m, e, dt, ux, uy);
    else voulu = majSpecial(m, e, E, dt, j, d, ux, uy);
    if (e.fini) continue; // (bombe qui vient d'exploser)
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
      if (o === e || o.etat === 'meurt' || E.fixe) continue;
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
    if (e.garde != null) e.face = Math.cos(e.garde) >= 0 ? 1 : -1;
    else if (E.distance || e.ch?.phase === 'vise' || e.laser?.phase === 'vise' || e.laser?.phase === 'fige') e.face = dx >= 0 ? 1 : -1;
    else if (Math.abs(e.vx) > 8) e.face = Math.sign(e.vx);
    if (E.fixe) {
      e.vx = e.vy = 0;
    } else if (Sp) {
      // (à travers les murs, mais pas hors de la salle)
      e.x = Math.max(12, Math.min(m.salle.W - 12, e.x + (e.vx + e.kx) * dt));
      e.y = Math.max(16, Math.min(m.salle.H - 8, e.y + (e.vy + e.ky) * dt));
    } else {
      const bloque = glisser(m, e, (e.vx + e.kx) * dt, (e.vy + e.ky) * dt, G.rayon, 6);
      if (fonce && (bloque.bx || bloque.by)) e.mur = true; // ruée finie contre un mur
    }

    // Contact
    if (!e.cache && E.contact && d < G.rayon + m.cfg.joueur.rayon + 3) blesserJoueur(m, E.contact, e.x, e.y);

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
      e.tir -= dt * (rage ? 1 / Af.rage.tir : 1);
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
  if (e.frappe?.phase === 'prepare' || e.laser?.phase === 'fige' || e.meche != null) return true;
  if (e.salves?.phase === 'attend' && e.salves.t < E.salves.preavis) return true;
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
      // (une couverture prend le coup à la place du héros)
      const K = dedans && couvertureEn(m, p.x, p.y + 8);
      if (K && K.etat === 'ferme') toucherCarton(m, K, m.cfg.etage.couverture.bulle, p.vx);
      for (let i = 0; i < 3; i++) particule(m, { x: p.x, y: p.y, vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60, vie: 0.2, couleur: m.cfg.bulles.couleur, frein: 4 });
      impact(m, 'bulle', p.x, p.y, 0, { r: p.r });
      continue;
    }
    // Un héros est touché au milieu du corps
    for (const P of m.joueurs) {
      const q = P.joueur;
      if (P.aTerre || Math.hypot(p.x - q.x, p.y - (q.y - 9 - q.z)) >= p.r * 0.6 + 5) continue; // (touche moins grand que la bulle : plus juste)
      contexte(m, P);
      if (blesserJoueur(m, 1, p.x - p.vx, p.y - p.vy)) {
        p.fini = true;
        impact(m, 'bulle', p.x, p.y, 0, { r: p.r });
        break;
      }
    }
  }
  if (avant) contexte(m, avant);
  m.projectiles = m.projectiles.filter((p) => !p.fini);
}
