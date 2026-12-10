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
//
// Les mains de poker (CONFIG.atouts.mains) : chaque atout est une carte ;
// les cartes de l'équipe (une par atout, quel que soit son niveau) forment
// une main, la meilleure seule compte (paire, deux paires, brelan, quinte,
// couleur, full, carré, quinte flush ; le joker remplace n'importe quelle
// carte), et donne ses bonus de dégâts et de cadence (statsAtouts).

import { particule, nombre, nouvelId, impact } from './particules.js';
import { exploser } from './ennemis.js';
import { synergie } from './synergies.js';

export const niveauAtout = (m, ref) => m.atouts?.[ref] ?? 0;

// Les atouts qu'on peut encore prendre (pas au max), `n` au hasard ;
// `nouveaux` : seulement ceux que l'équipe n'a pas ; `sauf` : pas ceux-là
// (la table du croupier, jeu/croupier.js)
export function tirerAtouts(m, n, { nouveaux = false, sauf = [] } = {}) {
  const L = Object.entries(m.cfg.atouts.liste)
    .filter(([ref, A]) => niveauAtout(m, ref) < A.max && !(nouveaux && niveauAtout(m, ref) > 0) && !sauf.includes(ref))
    .map(([ref]) => ref);
  for (let i = L.length - 1; i > 0; i--) {
    const k = Math.floor(Math.random() * (i + 1));
    [L[i], L[k]] = [L[k], L[i]];
  }
  return L.slice(0, n);
}

// Pose un choix d'atouts en rangée autour de (x, y) (salle actuelle) ;
// opts : { n (combien), nouveaux, sauf (voir tirerAtouts), muet (sans le
// son de la salle vidée) }. Rend le numéro du groupe (null : plus rien à tirer)
export function poserChoix(m, x, y, opts = {}) {
  const S = m.salle;
  const d = S.descr;
  const refs = tirerAtouts(m, opts.n ?? m.cfg.atouts.choix, opts);
  if (!refs.length) return null;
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
  if (!opts.muet) m.evenements.push({ type: 'salleVidee' });
  return groupe;
}

// Le héros prend la carte `o` : l'équipe gagne l'atout, les autres s'envolent
export function prendreAtout(m, o) {
  const d = m.salle.descr;
  if (!d.objets.includes(o)) return null; // (déjà prise : en ligne, par un autre)
  const A = m.cfg.atouts.liste[o.ref];
  const avant = mainEquipe(m);
  (m.atouts ??= {})[o.ref] = niveauAtout(m, o.ref) + 1;
  // Une meilleure main : on l'annonce en grand
  const apres = mainEquipe(m);
  // (la meilleure main de la partie : jeu/bilan.js)
  if (m.stats && apres && apres.rang > (m.stats.main ?? 0)) {
    m.stats.main = apres.rang;
    m.stats.mainNom = apres.nom;
  }
  if (apres && (apres.rang > (avant?.rang ?? 0) || apres.nom !== avant?.nom)) {
    m.annonce = { genre: 'main', titre: apres.nom, sous: bonusMain(apres), refs: [...apres.refs], couleur: '#f4d58d', t: 0 };
    m.evenements.push({ type: 'main' });
  }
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

// Les cartes de l'équipe : [{ ref, carte }] (carte : 1 à 52 ou 'joker')
function cartesDe(cfg, atouts) {
  return Object.entries(atouts ?? {})
    .filter(([ref, n]) => n > 0 && cfg.atouts.liste[ref])
    .map(([ref]) => ({ ref, carte: cfg.atouts.liste[ref].carte }));
}
const VALEURS = { 1: 'AS', 11: 'VALETS', 12: 'DAMES', 13: 'ROIS' };
const deValeur = (r) => (r === 1 ? "D'AS" : `DE ${VALEURS[r] ?? r}`);

// La meilleure main des atouts `atouts` ({ ref: niveau }) : { cle, nom, rang
// (0 : rien), refs (les cartes qui la font), degats, cadence } — ou null
export function mainPoker(cfg, atouts) {
  const Mn = cfg.atouts.mains;
  if (!Mn) return null;
  const cartes = cartesDe(cfg, atouts);
  const jokers = cartes.filter((c) => c.carte === 'joker').map((c) => c.ref);
  const J = jokers.length;
  const normales = cartes.filter((c) => c.carte !== 'joker').map((c) => ({ ref: c.ref, r: ((c.carte - 1) % 13) + 1, s: Math.floor((c.carte - 1) / 13) }));
  // par valeur, de la plus fournie à la moins fournie (à égalité : la plus forte, l'as en haut)
  const parValeur = new Map();
  for (const c of normales) parValeur.set(c.r, [...(parValeur.get(c.r) ?? []), c.ref]);
  const groupes = [...parValeur.entries()].sort((a, b) => b[1].length - a[1].length || (b[0] === 1 ? 14 : b[0]) - (a[0] === 1 ? 14 : a[0]));
  const [g1, g2] = [groupes[0] ?? [0, []], groupes[1] ?? [0, []]];
  const n1 = g1[1].length;
  const n2 = g2[1].length;
  // une suite de 5 valeurs (l'as en bas ou en haut), dans `liste`, avec les jokers
  const suite = (liste) => {
    const vals = new Map();
    for (const c of liste) {
      vals.set(c.r, c.ref);
      if (c.r === 1) vals.set(14, c.ref);
    }
    for (let d = 10; d >= 1; d--) {
      const manque = [0, 1, 2, 3, 4].filter((k) => !vals.has(d + k)).length;
      if (manque <= J) return [...[0, 1, 2, 3, 4].map((k) => vals.get(d + k)).filter(Boolean), ...jokers];
    }
    return null;
  };
  const couleurs = [0, 1, 2, 3].map((s) => normales.filter((c) => c.s === s));
  const R = (cle, refs, nom = Mn.liste[cle].nom) => ({ ...Mn.liste[cle], cle, nom, rang: Object.keys(Mn.liste).indexOf(cle) + 1, refs, couleur: dominante(refs) });
  // La couleur qui domine les cartes de la main (trèfle, cœur, pique, carreau ; null : rien que des jokers)
  const SUITES = ['trefle', 'coeur', 'pique', 'carreau'];
  const dominante = (refs) => {
    const n = [0, 0, 0, 0];
    for (const c of normales) if (refs.includes(c.ref)) n[c.s]++;
    const best = Math.max(...n);
    return best ? SUITES[n.indexOf(best)] : null;
  };
  for (const L of couleurs) {
    if (L.length + J < 5) continue;
    const s = suite(L);
    if (s) return R('quinteFlush', s);
  }
  if (n1 + J >= 4) return R('carre', [...g1[1], ...jokers], `CARRÉ ${deValeur(g1[0])}`);
  if (Math.max(0, 3 - n1) + Math.max(0, 2 - n2) <= J && n2 > 0) return R('full', [...g1[1], ...g2[1], ...jokers]);
  const q = normales.length + J >= 5 ? suite(normales) : null;
  if (q) return R('quinte', q);
  for (const L of couleurs) if (L.length + J >= Mn.couleur) return R('couleur', [...L.map((c) => c.ref), ...jokers]);
  if (n1 + J >= 3) return R('brelan', [...g1[1], ...jokers], `BRELAN ${deValeur(g1[0])}`);
  if (Math.max(0, 2 - n1) + Math.max(0, 2 - n2) <= J && n2 > 0) return R('deuxPaires', [...g1[1], ...g2[1], ...jokers]);
  if (n1 + J >= 2) return R('paire', [...g1[1], ...jokers], n1 >= 1 ? `PAIRE ${deValeur(g1[0])}` : 'PAIRE');
  return null;
}

// Le texte de ses bonus : « +25 % DÉGÂTS · +10 % CADENCE »
export function bonusMain(main) {
  if (!main) return '';
  const p = (k) => Math.round((k - 1) * 100);
  return [main.degats > 1 ? `+${p(main.degats)} % DÉGÂTS` : '', main.cadence > 1 ? `+${p(main.cadence)} % CADENCE` : '', texteCouleur(main)].filter(Boolean).join(' · ');
}

// Le bonus de la couleur dominante d'une main (CONFIG.atouts.mains.couleurs),
// × son rang : { chargeur, recharge, soin, crit, argent } (0 sans)
let cfgMains = null;
export function bonusCouleur(main, cfg = cfgMains) {
  const C = main?.couleur && cfg?.atouts.mains.couleurs?.[main.couleur];
  const r = main?.rang ?? 0;
  return { chargeur: (C?.chargeur ?? 0) * r, recharge: (C?.recharge ?? 0) * r, soin: (C?.soin ?? 0) * r, crit: (C?.crit ?? 0) * r, argent: (C?.argent ?? 0) * r };
}
function texteCouleur(main) {
  const C = main.couleur && cfgMains?.atouts.mains.couleurs?.[main.couleur];
  if (!C) return '';
  const b = bonusCouleur(main);
  const p = (k) => Math.round(k * 100);
  const quoi = b.chargeur ? `+${p(b.chargeur)} % CHARGEUR` : b.soin ? `${p(b.soin)} % COEUR/SALLE` : b.crit ? `+${p(b.crit)} % CRITIQUE` : `+${p(b.argent)} % ARGENT`;
  return `${C.nom} ${quoi}`;
}

// La main de l'équipe, gardée tant que ses atouts ne changent pas
let memoMain = { cle: null, main: null };
export function mainEquipe(m) {
  cfgMains = m.cfg;
  const cle = JSON.stringify(m.atouts ?? {});
  if (memoMain.cle !== cle) memoMain = { cle, main: mainPoker(m.cfg, m.atouts) };
  return memoMain.main;
}

// Stats d'arme : gâchette (cadence), gros calibre (dégâts), chargeur XL,
// et la main de poker de l'équipe
export function statsAtouts(m, S) {
  const g = niveauAtout(m, 'gachette');
  const c = niveauAtout(m, 'calibre');
  const x = niveauAtout(m, 'chargeur');
  const main = mainEquipe(m);
  if (!g && !c && !x && !main) return S;
  const R = { ...S };
  if (main) {
    R.degats *= main.degats;
    R.cadence /= main.cadence;
    R.maintenu /= main.cadence;
    // Trèfle : chargeur plus grand, recharge plus vive
    const bc = bonusCouleur(main, m.cfg);
    if (bc.chargeur) R.chargeur = Math.ceil(R.chargeur * (1 + bc.chargeur));
    if (bc.recharge) R.recharge /= 1 + bc.recharge;
  }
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
    crit: 0.15 * niveauAtout(m, 'critique') + bonusCouleur(mainEquipe(m), m.cfg).crit, // (pique : la main)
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
  // Payé comptant : ses bulles éclatent avec lui
  if (niveauAtout(m, 'comptant') && e.id != null) {
    for (const p of m.projectiles) {
      if (p.src !== e.id || p.fini) continue;
      p.fini = true;
      impact(m, 'bulle', p.x, p.y, 0, { r: p.r });
      particule(m, { x: p.x, y: p.y, vx: 0, vy: -20, vie: 0.3, couleur: '#f4d58d', frein: 2 });
    }
  }
  const ex = niveauAtout(m, 'explosif');
  if (ex && !e.b) exploser(m, e.x, e.y - 6, 30 + 8 * ex, 8 + 3 * n0, false);
  const fr = niveauAtout(m, 'eclats');
  if (fr) {
    const a0 = Math.random() * Math.PI * 2;
    const n = 3 * fr;
    for (let k = 0; k < n; k++) {
      const a = a0 + (k / n) * Math.PI * 2;
      const v = 240;
      const artifice = synergie(m, 'artifice'); // (synergie : les éclats explosent)
      m.balles.push({ id: nouvelId(), x: e.x, y: e.y - 10, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vitesse: v, portee: 90, parcouru: 0, degats: 5 + 2 * n0, base0: 5 + 2 * n0, angle: a, teinte: null, tireur: m.P?.id, touches: [e.id], explose: artifice ? { rayon: 18, part: 1 } : undefined, effet: artifice ? 'explose' : undefined });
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
  const k = 1 + 0.4 * niveauAtout(m, 'avidite') + bonusCouleur(mainEquipe(m), m.cfg).argent; // (carreau : la main)
  return k === 1 ? montant : Math.floor(montant * k + Math.random());
}
