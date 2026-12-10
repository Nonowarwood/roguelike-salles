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

import { particule, nombre, nouvelId, impact, effet } from './particules.js';
import { parer } from './couteau.js';
import { glisser, chemin, voit, murEn, libre } from './forme.js';
import { contexte, plusProche, mettreATerre } from './joueurs.js';
import { lacherArgent, valeurEnnemi } from './argent.js';
import { apresMort, glacer, niveauAtout } from './atouts.js';
import { couvertureEn } from './couverture.js';
import { toucherCarton } from './carton.js';
import { compter } from './bilan.js';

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
    b: E.boss ? { phase: 0, attaque: null, t: 1.2, n: 0, emis: 0, angle: 0, dir: [0, 1], sous: null, derniere: null, colere: 0, file: [], anim: null, langue: null, symboles: null } : null, // boss (majBoss)
    taille: E.taille, // (un boss plus grand que son image : CONFIG.ennemis[sorte].taille)
    z: 0, // hauteur (le crapaud qui saute)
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
// héros un cœur si `heros` (bombe, atout « mort explosive ») ; o.petit : une
// petite explosion (balles explosives : moins de secousse et d'éclats) ;
// o.sprite : l'explosion dessinée du pack (CONFIG.effets), qui remplace la
// plupart des éclats
export function exploser(m, x, y, rayon, degats, heros = true, o = {}) {
  m.secousse = Math.max(m.secousse, o.petit ? 2.5 : 6);
  m.ondes.push({ x, y, t: 0, r: rayon, couleur: '#ffb347' });
  m.evenements.push({ type: 'explosion', petit: !!o.petit });
  if (o.sprite) effet(m, o.sprite, x, y + (m.cfg.effets[o.sprite]?.sol ?? 0));
  for (let i = 0; i < (o.petit ? 12 : 34) * (o.sprite ? 0.35 : 1); i++) {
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

export const ennemiTouchable = (e) => e.etat === 'actif' && !e.cache && !e.enLair;
export const ennemisVivants = (m) => m.ennemis.some((e) => e.etat !== 'meurt');

// Le héros prend un coup venant de (ox, oy)
export function blesserJoueur(m, degats, ox, oy) {
  const j = m.joueur;
  const V = m.cfg.vie;
  if (j.invincible || m.dieu || j.blesse > 0 || j.pv <= 0 || m.perdu) return false; // (m.dieu : menu de debug)
  if (parer(m, ox, oy)) return false; // (coup au contact paré au couteau : jeu/couteau.js)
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
  compter(m, 'coups');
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
// o : { couleur (du chiffre : coup critique…), froid (atout), muet (sans chiffre) }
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
  // Marqué (trait « marque ») : il prend plus
  if (e.marque?.t > 0) degats = Math.max(1, Math.round(degats * (1 + e.marque.bonus)));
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
  const recul = e.b || Ep.fixe ? 0 : Ep.lourd ? 12 : e.chef ? 25 : 70;
  e.kx += (vx / v) * recul;
  e.ky += (vy / v) * recul;
  if (!o.muet) nombre(m, e.x, e.y + E.corps[1] - 4, String(degats), o.couleur); // (muet : la brûlure, sans chiffres)
  for (let i = 0; i < 4; i++) {
    const a = Math.atan2(vy, vx) + (Math.random() - 0.5) * 1.6;
    const s = 40 + Math.random() * 50;
    particule(m, { x: e.x, y: e.y + E.corps[1] / 2, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, vie: 0.3 + Math.random() * 0.2, couleur: Ep.eclats[i % Ep.eclats.length], taille: Math.random() < 0.3 ? 2 : 1, gravite: 240, frein: 2 });
  }
  if (e.pv <= 0) {
    e.etat = 'meurt';
    e.t = 0;
    m.evenements.push({ type: e.b ? 'bossMeurt' : 'ennemiMeurt' });
    // (× l'argent de la règle de la salle : le dé de destin)
    lacherArgent(m, e.x, e.y - 4, Math.round(valeurEnnemi(m.cfg, e, m.etage?.numero ?? 1) * (e.chef ? m.cfg.salles.chef.argent : 1) * (m.salle?.difficulte?.argent ?? 1)));
    m.secousse = Math.max(m.secousse, e.b ? 8 : e.chef ? 6 : 3.5);
    // Coup fatal : hitstop (CONFIG.gel) et onde de choc
    if (m.cfg.gel.actif) m.gel = Math.max(m.gel, e.b ? m.cfg.gel.boss : m.cfg.gel.ennemi);
    m.ondes.push({ x: e.x, y: e.y + E.corps[1] / 2, t: 0, r: e.b ? 70 : e.chef ? 50 : 26, couleur: Ep.eclats[0] });
    const n = e.b ? 40 : e.chef ? 28 : 12;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 30 + Math.random() * (e.b ? 160 : 80);
      particule(m, { x: e.x, y: e.y + E.corps[1] / 2, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, vie: 0.4 + Math.random() * 0.4, couleur: Ep.eclats[i % Ep.eclats.length], taille: Math.random() < 0.5 ? 2 : 1, gravite: 260, frein: 1.5 });
    }
    mourir(m, e);
    // Boss abattu : ses bulles, ce qui tombe encore et ses sbires disparaissent
    if (e.b) {
      for (const p of m.projectiles) impact(m, 'bulle', p.x, p.y, 0, { r: p.r });
      m.projectiles = [];
      m.alertes = [];
      for (const o of m.ennemis)
        if (o !== e && o.etat !== 'meurt') {
          o.etat = 'meurt';
          o.t = 0;
        }
      (m.stats ??= {}).boss = [...(m.stats.boss ?? []), e.sorte];
    }
    if (m.stats) m.stats.abattus = (m.stats.abattus ?? 0) + 1;
  } else m.evenements.push({ type: 'chair' });
  return true;
}

// Durée de la mort (planche « mort », ou un clignotement pour le boss)
const dureeMort = (E) => (E.planches?.mort ? E.planches.mort.images / E.planches.mort.fps + 0.25 : 0.9);

// L'ennemi en train d'agir (majEnnemis) : ses bulles sont à lui (src),
// pour l'atout « payé comptant » (jeu/atouts.js apresMort)
let tireurCourant = null;
function bulle(m, x, y, angle, vitesse, r) {
  m.projectiles.push({ id: nouvelId(), x, y, vx: Math.cos(angle) * vitesse, vy: Math.sin(angle) * vitesse, r, t: 0, src: tireurCourant });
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
        .filter((o) => o !== e && !o.b && ennemiTouchable(o) && o.pv < o.pvMax && Math.hypot(o.x - e.x, o.y - e.y) < So.portee)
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

// Boss (CONFIG.ennemis[sorte].boss : e.b) : renvoie la vitesse voulue.
// Entre deux attaques il marche vers le héros ; chaque attaque commence par
// un préavis (il clignote : bossPrevient) ; à chaque seuil de PV il rugit
// (invulnérable, bulles effacées, héros repoussé) et passe à la phase
// suivante, plus rapide et plus fournie. Ses attaques : sa fiche (voir
// CONFIG.ennemis.boss) ; e.b.file : celles qui suivent (les rouleaux du
// Jackpot), lancées l'une après l'autre.
export const estBoss = (e) => !!e.b;

// Un nombre de la fiche, pour la phase `ph` ([phase 1, 2, 3] ou un seul)
const parPhase = (v, ph) => (Array.isArray(v) ? v[Math.min(ph, v.length - 1)] : v);

// Une place libre au hasard dans la salle (rayon r), ou null
function placeAuHasard(m, r) {
  const { W, H } = m.salle;
  for (let i = 0; i < 16; i++) {
    const x = 24 + Math.random() * (W - 48);
    const y = 30 + Math.random() * (H - 46);
    if (libre(m, x, y, r)) return [x, y];
  }
  return null;
}

// L'attaque que le boss tire (pas deux fois la même de suite)
function tirerAttaque(m, e, B) {
  const A = B.attaques;
  const ph = e.b.phase;
  const sbires = m.ennemis.filter((o) => !o.b && o.etat !== 'meurt').length;
  const choix = (B.tirage ?? Object.keys(A)).filter((a) => {
    if (a === 'invocation') return parPhase(A.invocation.n, ph) > 0 && sbires < A.invocation.max;
    if (a === 'ruee' || a === 'bond' || a === 'frappe') return !B.fixe;
    return !!A[a];
  });
  const possibles = choix.length > 1 ? choix.filter((a) => a !== e.b.derniere) : choix;
  return possibles[Math.floor(Math.random() * possibles.length)] ?? Object.keys(A)[0];
}

// Lance l'attaque `nom` ; `enFile` : elle suit une autre (préavis plus court)
function lancerAttaque(m, e, B, nom, enFile = false) {
  const b = e.b;
  Object.assign(b, { attaque: nom, derniere: nom, t: enFile ? B.preavis * 0.5 : 0, n: 0, emis: 0, sous: 'vise', angle: Math.random() * Math.PI * 2, anim: null, langue: null });
}

// Préavis en cours (il clignote) : d'après son état seul (vrai aussi chez
// les autres joueurs, qui ne reçoivent que l'état)
export function bossPrevient(m, e) {
  const b = e.b;
  if (!b?.attaque) return false;
  const B = m.cfg.ennemis[e.sorte];
  switch (b.attaque) {
    case 'ruee':
    case 'bond':
    case 'langue':
    case 'rouleaux':
      return b.sous === 'vise';
    case 'frappe':
      return e.frappe?.phase === 'prepare';
    default:
      return b.t < B.preavis;
  }
}

function majBoss(m, e, dt, ux, uy) {
  const B = m.cfg.ennemis[e.sorte];
  const A = B.attaques;
  const b = e.b;
  const j = m.joueur;
  const G = gabarit(m.cfg, e);
  const k = e.taille ?? 1;
  const y0 = e.y + G.corps[1] * 0.55;
  const vise = (x = e.x, y = y0) => Math.atan2(j.y - 10 - y, j.x - x);
  const r = B.rayonBulle;
  // (les bulles des boss vont plus vite à chaque étage : CONFIG.partie)
  const vb = 1 + (e.etage - 1) * (m.cfg.partie?.vitesseBulles ?? 0);
  const tire = (x, y, a, v, rr = r) => bulle(m, x, y, a, v * vb, rr);
  // Seuil de PV franchi : il rugit (pas en plein saut)
  if (b.phase < B.phases.length && e.pv / e.pvMax <= B.phases[b.phase] && !e.enLair) {
    b.phase++;
    b.colere = 1.4;
    b.attaque = null;
    b.file = [];
    b.langue = null;
    b.anim = null;
    if (e.frappe) e.frappe.phase = 'marche';
    m.projectiles = [];
    m.alertes = (m.alertes ?? []).filter((a) => a.src !== e.id);
    m.secousse = Math.max(m.secousse, 7);
    m.evenements.push({ type: 'bossRugit' });
    const dx = j.x - e.x;
    const dy = j.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 140 * k) {
      j.vx += (dx / d) * 320;
      j.vy += (dy / d) * 320;
    }
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      particule(m, { x: e.x, y: e.y - 8, vx: Math.cos(a) * 160, vy: Math.sin(a) * 110, vie: 0.5, couleur: i % 2 ? B.eclats[1 % B.eclats.length] : '#ffffff', frein: 3 });
    }
  }
  if (b.colere > 0) {
    b.colere -= dt;
    return [0, 0];
  }
  const ph = b.phase;
  const par = (v) => parPhase(v, ph);
  if (!b.attaque) {
    b.t -= dt;
    if (b.t <= 0) {
      const suite = b.file?.shift();
      lancerAttaque(m, e, B, suite ?? tirerAttaque(m, e, B), !!suite);
    }
    return B.fixe ? [0, 0] : [ux * e.vitesse, uy * e.vitesse];
  }
  b.t += dt;
  const fin = () => {
    b.attaque = null;
    b.anim = null;
    b.langue = null;
    b.t = b.file?.length ? 0.3 : par(B.marche);
  };
  const prete = b.t >= B.preavis;
  switch (b.attaque) {
    case 'spirale': {
      const S = A.spirale;
      if (!prete) return [0, 0];
      b.emis -= dt;
      while (b.emis <= 0) {
        b.emis += par(S.cadence);
        const n = par(S.bras);
        for (let q = 0; q < n; q++) tire(e.x, y0, b.angle + (q * Math.PI * 2) / n, S.vitesse);
        b.angle += S.pas * (ph === 2 ? -1 : 1);
        m.evenements.push({ type: 'tirEnnemi', doux: true });
      }
      if (b.t > B.preavis + S.duree) fin();
      return [0, 0];
    }
    case 'eventail': {
      const S = A.eventail;
      if (prete && b.t >= B.preavis + b.n * S.ecart) {
        const n = par(S.bulles);
        const a0 = vise();
        for (let q = 0; q < n; q++) tire(e.x, y0, a0 + (q / (n - 1) - 0.5) * S.angle, S.vitesse);
        m.evenements.push({ type: 'tirEnnemi' });
        b.n++;
        if (b.n >= par(S.salves)) fin();
      }
      return B.fixe ? [0, 0] : [ux * e.vitesse * 0.4, uy * e.vitesse * 0.4];
    }
    case 'anneaux': {
      const S = A.anneaux;
      if (prete && b.t >= B.preavis + b.n * S.ecart) {
        // Un trou dans l'anneau, à côté de la direction du héros : il faut s'y glisser
        const trou = vise() + (Math.random() - 0.5) * 1.4;
        for (let q = 0; q < S.bulles; q++) {
          const a = trou + (q / S.bulles) * Math.PI * 2;
          const ecart = Math.abs((((q / S.bulles) * Math.PI * 2 + Math.PI) % (Math.PI * 2)) - Math.PI);
          if (ecart < (S.trou / S.bulles) * Math.PI) continue;
          tire(e.x, y0, a, S.vitesse);
        }
        m.evenements.push({ type: 'tirEnnemi' });
        b.n++;
        if (b.n >= par(S.fois)) fin();
      }
      return [0, 0];
    }
    case 'ruee': {
      const S = A.ruee;
      if (b.sous === 'vise') {
        // Il vise (ligne rouge au sol), tremble, puis fonce
        const a = vise(e.x, e.y);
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
          const n = par(S.eclats);
          for (let q = 0; q < n; q++) tire(e.x, y0, (q / n) * Math.PI * 2 + Math.random(), S.vitesse * 0.35);
          m.evenements.push({ type: 'porteFerme' });
        }
        e.mur = false;
        b.n++;
        if (b.n >= par(S.fois)) fin();
        else {
          b.sous = 'vise';
          b.t = S.preavis * 0.4; // ruées suivantes : préavis plus court
        }
        return [0, 0];
      }
      return [b.dir[0] * S.vitesse, b.dir[1] * S.vitesse];
    }
    case 'invocation': {
      const S = A.invocation;
      if (prete) {
        const n = par(S.n);
        const sorte = S.sorte ?? 'jeton';
        const rs = m.cfg.ennemis[sorte].rayon;
        for (let q = 0; q < n; q++) {
          const a = (q / n) * Math.PI * 2 + Math.random();
          const s = creerEnnemi(m.cfg, sorte, e.x + Math.cos(a) * 40 * k, e.y + Math.sin(a) * 26 * k, { etage: e.etage });
          s.x = Math.max(20, Math.min(m.salle.W - 20, s.x));
          s.y = Math.max(24, Math.min(m.salle.H - 16, s.y));
          if (!libre(m, s.x, s.y, rs)) [s.x, s.y] = placeAuHasard(m, rs) ?? [e.x, e.y];
          m.ennemis.push(s);
        }
        m.evenements.push({ type: 'bossRugit', doux: true });
        fin();
      }
      return [0, 0];
    }
    // Le Videur : il marche vers le héros, lève les bras (le cercle grandit
    // au sol), frappe : blesse dans le cercle, un anneau de bulles
    case 'frappe': {
      const S = A.frappe;
      const f = e.frappe;
      if (b.sous === 'vise') {
        const d = Math.hypot(j.x - e.x, j.y - e.y);
        if (d > S.rayon * k * 0.7 && b.t < S.approche) return [ux * e.vitesse * 1.8, uy * e.vitesse * 1.8];
        b.sous = 'prepare';
        f.phase = 'prepare';
        f.t = f.preavis = par(S.preavis);
        f.rayon = S.rayon * k;
        return [0, 0];
      }
      f.t -= dt;
      if (f.t > 0) return [0, 0];
      f.phase = 'marche';
      f.coup = m.temps; // (rendu : il se relève)
      m.secousse = Math.max(m.secousse, 6);
      m.evenements.push({ type: 'atterrit' }, { type: 'porteFerme' });
      blesserAutour(m, e.x, e.y, f.rayon);
      const n = par(S.bulles);
      const a0 = Math.random() * Math.PI * 2;
      for (let q = 0; q < n; q++) tire(e.x, e.y - 6, a0 + (q / n) * Math.PI * 2, S.vitesse, 5);
      poussiere(m, e.x, e.y, 26 * k, ['#6b5d52', '#9a8a78']);
      b.n++;
      if (b.n >= par(S.fois)) fin();
      else {
        b.sous = 'vise';
        b.t = S.approche * 0.5;
      }
      return [0, 0];
    }
    // Éboulement (rochers) ou pluie (pièces) : des cercles au sol, un sous
    // chaque héros, d'autres autour et au hasard ; ce qui tombe : majAlertes
    case 'eboulement':
    case 'pluie': {
      const S = A[b.attaque];
      if (!prete) return [0, 0];
      const n = par(S.n);
      const heros = m.joueurs.filter((P) => !P.aTerre).map((P) => P.joueur);
      b.emis -= dt;
      while (b.emis <= 0 && b.n < n) {
        b.emis += S.ecart;
        let p = null;
        if (b.n < heros.length) p = [heros[b.n].x, heros[b.n].y];
        else if (heros.length && Math.random() < 0.45) {
          const q = heros[Math.floor(Math.random() * heros.length)];
          const x = q.x + (Math.random() - 0.5) * 130;
          const y = q.y + (Math.random() - 0.5) * 90;
          if (libre(m, x, y, 4)) p = [x, y];
        }
        p ??= placeAuHasard(m, 4);
        if (p) (m.alertes ??= []).push({ x: p[0], y: p[1], r: S.rayon, t: 0, duree: S.duree, genre: b.attaque === 'pluie' ? 'piece' : 'rocher', eclats: par(S.eclats), vitesse: S.vitesse * vb, src: e.id });
        b.n++;
      }
      if (b.n >= n && b.t > B.preavis + n * S.ecart + S.duree * 0.6) fin();
      return [0, 0];
    }
    // Le Crapaud doré : il se ramasse, saute sur le héros (intouchable en
    // l'air ; son ombre au sol), retombe : blesse autour, anneau de bulles
    case 'bond': {
      const S = A.bond;
      if (b.sous === 'vise') {
        b.anim = { nom: 'marche', u: Math.min(0.24, (b.t / B.preavis) * 0.24) };
        if (b.t < B.preavis) return [0, 0];
        const dx = j.x - e.x;
        const dy = j.y - e.y;
        const d = Math.hypot(dx, dy) || 1;
        const l = Math.min(d, S.portee);
        let cible = [e.x + (dx / d) * l, e.y + (dy / d) * l];
        if (!libre(m, cible[0], cible[1], G.rayon)) cible = libre(m, e.x + (dx / d) * l * 0.5, e.y + (dy / d) * l * 0.5, G.rayon) ? [e.x + (dx / d) * l * 0.5, e.y + (dy / d) * l * 0.5] : [e.x, e.y];
        b.saut = { x0: e.x, y0: e.y, x1: cible[0], y1: cible[1], t: 0 };
        b.sous = 'saute';
        e.face = dx >= 0 ? 1 : -1;
        (m.alertes ??= []).push({ x: cible[0], y: cible[1], r: S.rayon * k, t: 0, duree: S.duree, genre: 'cible', src: e.id });
        m.evenements.push({ type: 'roulade' });
        return [0, 0];
      }
      if (b.sous === 'saute') {
        const s = b.saut;
        s.t += dt;
        const u = Math.min(1, s.t / S.duree);
        e.x = s.x0 + (s.x1 - s.x0) * u;
        e.y = s.y0 + (s.y1 - s.y0) * u;
        e.z = Math.sin(u * Math.PI) * S.hauteur;
        e.enLair = u < 1;
        e.vx = e.vy = 0;
        b.anim = { nom: 'marche', u: 0.25 + u * 0.5 };
        if (u < 1) return [0, 0];
        e.z = 0;
        m.secousse = Math.max(m.secousse, 5);
        m.evenements.push({ type: 'atterrit' });
        blesserAutour(m, e.x, e.y, S.rayon * k);
        const n = par(S.bulles);
        const a0 = Math.random() * Math.PI * 2;
        for (let q = 0; q < n; q++) tire(e.x, e.y - 6, a0 + (q / n) * Math.PI * 2, S.vitesse, 5);
        poussiere(m, e.x, e.y, 22 * k, ['#9be35a', '#c9b98a']);
        b.n++;
        b.sous = 'atterrit';
        b.t = 0;
        return [0, 0];
      }
      // (il se reçoit, puis saute encore ou s'arrête)
      b.anim = { nom: 'marche', u: 0.75 + Math.min(0.24, b.t * 0.7) };
      if (b.t < 0.35) return [0, 0];
      if (b.n >= par(S.fois)) fin();
      else {
        b.sous = 'vise';
        b.t = B.preavis * 0.45;
      }
      return [0, 0];
    }
    // Langue : une ligne pointillée vers le héros (elle le suit, puis se
    // fige), puis elle claque jusqu'à `portee` et revient
    case 'langue': {
      const S = A.langue;
      const pre = par(S.preavis);
      const bouche = boucheCrapaud(e, k);
      if (b.sous === 'vise') {
        e.face = j.x >= e.x ? 1 : -1;
        if (b.t < pre - 0.22) b.angle = vise(bouche[0], bouche[1]);
        b.langue = { a: b.angle, l: 0, vise: true };
        b.anim = { nom: 'crachat', u: Math.min(0.8, (b.t / pre) * 0.8) };
        if (b.t >= pre) {
          b.sous = 'claque';
          b.t = 0;
          m.evenements.push({ type: 'ruee' });
        }
        return [0, 0];
      }
      const u = b.t / S.duree;
      const l = Math.sin(Math.min(1, u) * Math.PI) * S.portee;
      b.langue = { a: b.angle, l, vise: false };
      b.anim = { nom: 'crachat', u: 0.99 };
      const cx = Math.cos(b.angle);
      const cy = Math.sin(b.angle);
      const avant = m.P;
      for (const P of m.joueurs) {
        const q = P.joueur;
        if (P.aTerre) continue;
        const px = q.x - bouche[0];
        const py = q.y - 9 - bouche[1];
        const le = Math.max(0, Math.min(l, px * cx + py * cy));
        if (Math.hypot(px - cx * le, py - cy * le) < S.largeur + 5) {
          contexte(m, P);
          blesserJoueur(m, 1, bouche[0], bouche[1]);
        }
      }
      if (avant) contexte(m, avant);
      if (u >= 1) {
        b.langue = null;
        b.n++;
        if (b.n >= par(S.fois)) fin();
        else {
          b.sous = 'vise';
          b.t = pre * 0.35;
        }
      }
      return [0, 0];
    }
    // Crachat : de grosses pièces lentes, qui éclatent en bulles (majProjectiles)
    case 'crachat': {
      const S = A.crachat;
      const ouvert = b.crache != null && m.temps - b.crache < 0.18;
      b.anim = { nom: 'crachat', u: ouvert ? 0.99 : Math.min(0.8, (b.t / B.preavis) * 0.8) };
      if (prete && b.t >= B.preavis + b.n * S.ecart) {
        const bouche = boucheCrapaud(e, k);
        e.face = j.x >= e.x ? 1 : -1;
        const a = vise(bouche[0], bouche[1]) + (Math.random() - 0.5) * 0.35;
        m.projectiles.push({ id: nouvelId(), x: bouche[0], y: bouche[1], vx: Math.cos(a) * S.vitesse * vb, vy: Math.sin(a) * S.vitesse * vb, r: S.rayon, t: 0, src: e.id, piece: true, eclate: { t: S.eclate.t, n: par(S.eclate.n), vitesse: S.eclate.vitesse * vb } });
        m.evenements.push({ type: 'tirEnnemi' });
        b.crache = m.temps;
        b.n++;
        if (b.n >= par(S.fois)) fin();
      }
      return [0, 0];
    }
    // Mur : une rangée de bulles part du bord le plus loin du héros, avec un trou
    case 'mur': {
      const S = A.mur;
      if (prete && b.t >= B.preavis + b.n * S.ecart) {
        const { W, H } = m.salle;
        const loin = [['gauche', j.x], ['droite', W - j.x], ['haut', j.y], ['bas', H - j.y]].sort((p, q) => q[1] - p[1]);
        const cote = loin[Math.random() < 0.7 ? 0 : 1][0];
        const debout = cote === 'gauche' || cote === 'droite';
        const long = debout ? H : W;
        const centre = Math.max(S.trou, Math.min(long - S.trou, (debout ? j.y : j.x) + (Math.random() - 0.5) * long * 0.5));
        const angle = { gauche: 0, droite: Math.PI, haut: Math.PI / 2, bas: -Math.PI / 2 }[cote];
        for (let p = S.pas / 2; p < long; p += S.pas) {
          if (Math.abs(p - centre) < S.trou / 2) continue;
          const [x, y] = { gauche: [6, p], droite: [W - 6, p], haut: [p, 4], bas: [p, H - 12] }[cote];
          tire(x, y, angle, S.vitesse);
        }
        m.evenements.push({ type: 'tirEnnemi' });
        b.n++;
        if (b.n >= par(S.fois)) fin();
      }
      return [0, 0];
    }
    // Le Jackpot : ses rouleaux tournent, s'arrêtent un à un ; chaque
    // symbole lance son attaque (trois pareils : JACKPOT, deux fois)
    case 'rouleaux': {
      const S = A.rouleaux;
      const noms = Object.keys(S.symboles);
      if (!b.resultat || b.n === 0) {
        const triple = Math.random() < par(S.triple);
        const s0 = noms[Math.floor(Math.random() * noms.length)];
        let res = triple ? [s0, s0, s0] : [0, 1, 2].map(() => noms[Math.floor(Math.random() * noms.length)]);
        if (!triple && res[0] === res[1] && res[1] === res[2]) res[2] = noms[(noms.indexOf(res[2]) + 1) % noms.length];
        b.resultat = res;
        b.symboles = [null, null, null];
        b.n = 1;
      }
      for (let i = 0; i < 3; i++)
        if (b.symboles[i] == null && b.t >= S.tourne + i * S.arret) {
          b.symboles[i] = b.resultat[i];
          m.evenements.push({ type: 'deChoc' }); // (le rouleau s'arrête : un claquement)
        }
      if (b.t < S.tourne + 3 * S.arret + 0.25) return [0, 0];
      const res = b.resultat;
      const triple = res[0] === res[1] && res[1] === res[2];
      const sbires = m.ennemis.filter((o) => !o.b && o.etat !== 'meurt').length;
      let liste = triple ? [S.symboles[res[0]], S.symboles[res[0]]] : [...new Set(res)].map((s) => S.symboles[s]);
      liste = liste.map((a) => (a === 'invocation' && sbires >= A.invocation.max ? 'eventail' : a)).filter((a) => A[a]);
      b.resultat = null;
      b.n = 0;
      if (triple) {
        m.annonce = { genre: 'boss', titre: 'JACKPOT !', sous: 'RIEN NE VA PLUS', couleur: '#ff4d5e', t: 0 };
        m.secousse = Math.max(m.secousse, 6);
        m.evenements.push({ type: 'bossRugit' });
      }
      b.file = liste.slice(1);
      lancerAttaque(m, e, B, liste[0] ?? 'eventail', true);
      return [0, 0];
    }
  }
  fin();
  return [0, 0];
}

// La bouche du crapaud (d'où partent sa langue et ses crachats ; rendu aussi)
export function boucheCrapaud(e, k = e.taille ?? 1) {
  return [e.x + e.face * 30 * k, e.y - 34 * k - (e.z ?? 0)];
}

// Les héros dans le cercle (rayon r, écrasé comme au sol) prennent un coup
function blesserAutour(m, x, y, r) {
  const avant = m.P;
  for (const P of m.joueurs)
    if (!P.aTerre && Math.hypot(P.joueur.x - x, (P.joueur.y - y) * 1.3) < r) {
      contexte(m, P);
      blesserJoueur(m, 1, x, y);
    }
  if (avant) contexte(m, avant);
}

// Une gerbe de poussière au sol (coups des boss)
function poussiere(m, x, y, r, couleurs) {
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 40 + Math.random() * 90;
    particule(m, { x: x + Math.cos(a) * r * 0.5, y: y + Math.sin(a) * r * 0.25, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.45 - 10, vie: 0.4 + Math.random() * 0.3, couleur: couleurs[i % couleurs.length], taille: Math.random() < 0.4 ? 2 : 1, frein: 3 });
  }
}

// Ce qui tombe du plafond (m.alertes : { x, y, r, t, duree, genre, eclats,
// vitesse, src }) : un cercle au sol qui se remplit, puis un rocher
// (éboulement), une pièce (pluie) ; 'cible' : juste l'ombre du bond du crapaud
export function majAlertes(m, dt) {
  if (!m.alertes?.length) return;
  for (const a of m.alertes) {
    a.t += dt;
    if (a.t < a.duree || a.fini) continue;
    a.fini = true;
    if (a.genre === 'cible') continue;
    blesserAutour(m, a.x, a.y, a.r);
    const avant = tireurCourant;
    tireurCourant = a.src;
    const a0 = Math.random() * Math.PI * 2;
    for (let i = 0; i < (a.eclats ?? 0); i++) bulle(m, a.x, a.y - 6, a0 + (i / a.eclats) * Math.PI * 2, a.vitesse, 5);
    tireurCourant = avant;
    poussiere(m, a.x, a.y, a.r, a.genre === 'piece' ? ['#f4d58d', '#fff1c1', '#b07a2c'] : ['#6b5d52', '#9a8a78', '#4a3f36']);
    m.secousse = Math.max(m.secousse, 2.5);
    m.evenements.push({ type: a.genre === 'piece' ? 'argent' : 'atterrit' });
  }
  m.alertes = m.alertes.filter((a) => !a.fini);
}

// Chaque ennemi vise le joueur debout le plus proche (le monde pointe sur lui
// le temps de le mettre à jour : jeu/joueurs.js)
export function majEnnemis(m, dt) {
  majFlaques(m, dt);
  majAlertes(m, dt);
  const avant = m.P;
  let j = m.joueur;
  for (const e of m.ennemis) {
    tireurCourant = e.id;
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
    // Sonné (paré au couteau : jeu/couteau.js) : il ne fait rien, recule
    // sur sa lancée, des étoiles au-dessus de la tête
    if (e.sonne > 0) {
      e.sonne -= dt;
      const f = Math.exp(-6 * dt);
      e.kx *= f;
      e.ky *= f;
      e.vx = e.vy = 0;
      glisser(m, e, e.kx * dt, e.ky * dt, G.rayon, 6);
      if (Math.random() < dt * 10) particule(m, { x: e.x + (Math.random() - 0.5) * 12, y: e.y + G.corps[1] - 2, vx: (Math.random() - 0.5) * 20, vy: -15, vie: 0.35, couleur: Math.random() < 0.5 ? '#fff3b0' : '#ffffff', frein: 2 });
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
    if (!e.cache && !e.enLair && E.contact && d < G.rayon + m.cfg.joueur.rayon + 3) blesserJoueur(m, E.contact, e.x, e.y);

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
  tireurCourant = null;
  m.ennemis = m.ennemis.filter((e) => !e.fini);
}

// Préavis de tir ou d'attaque en cours (l'ennemi clignote)
export function ennemiPrevient(m, e) {
  const E = m.cfg.ennemis[e.sorte];
  if (e.etat !== 'actif') return false;
  if (e.b) return e.b.colere > 0 || bossPrevient(m, e);
  if (e.chef && e.salve < m.cfg.salles.chef.salve.preavis) return true;
  if (e.frappe?.phase === 'prepare' || e.laser?.phase === 'fige' || e.meche != null) return true;
  if (e.salves?.phase === 'attend' && e.salves.t < E.salves.preavis) return true;
  return (!!E.tir && e.tir < E.tir.preavis) || e.ch?.phase === 'vise';
}

export function majProjectiles(m, dt) {
  const avant = m.P;
  const { W, H } = m.salle;
  for (const p of m.projectiles) {
    if (p.fini) continue; // (déjà arrêtée : jeton garde, recharge choc, payé comptant)
    p.t += dt;
    // Pièce crachée (le crapaud) : elle éclate en bulles au bout de son temps
    if (p.eclate && p.t >= p.eclate.t) {
      eclaterPiece(m, p);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    // Les bulles volent à hauteur de corps : leur ombre (8 px plus bas) touche les murs
    const dedans = p.x >= 0 && p.x < W && p.y + 8 >= 0 && p.y + 8 < H;
    if (p.x < -4 || p.x > W + 4 || p.y < -8 || p.y > H + 4 || (dedans && murEn(m, p.x, p.y + 8))) {
      if (p.eclate) {
        // (contre un mur : elle éclate un peu en retrait)
        p.x -= p.vx * dt * 2;
        p.y -= p.vy * dt * 2;
        eclaterPiece(m, p);
        continue;
      }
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

// Une pièce crachée éclate : un anneau de bulles (à son tireur : src)
function eclaterPiece(m, p) {
  p.fini = true;
  const E = p.eclate;
  const avant = tireurCourant;
  tireurCourant = p.src;
  const a0 = Math.random() * Math.PI * 2;
  for (let i = 0; i < E.n; i++) bulle(m, p.x, p.y, a0 + (i / E.n) * Math.PI * 2, E.vitesse, 5);
  tireurCourant = avant;
  impact(m, 'bulle', p.x, p.y, 0, { r: p.r });
  for (let i = 0; i < 8; i++) particule(m, { x: p.x, y: p.y, vx: (Math.random() - 0.5) * 90, vy: (Math.random() - 0.5) * 90, vie: 0.3, couleur: i % 2 ? '#f4d58d' : '#fff1c1', frein: 4 });
  m.evenements.push({ type: 'tirEnnemi', doux: true });
}
