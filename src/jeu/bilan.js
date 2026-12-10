// Le bilan de la partie (CONFIG.bilan), affiché sur l'ordinateur de l'écran
// de fin (rendu/bilan.js) : les chiffres de m.stats, un rang (S à D, d'après
// une note sur 100) et un nom de code, comme à la fin d'un Metal Gear ; les
// records sont gardés dans le navigateur.
//
// m.stats (jeu/monde.js) : debut, fin (m.temps), abattus, boss (sortes),
// argent ($ ramassés), tirs et touches (balles des armes, la précision),
// coups (reçus), mises { gagnees, perdues }, main (meilleur rang de main de
// poker atteint, et son nom), cause (ce qui a eu l'équipe).

import { zoneDe } from './zones.js';

// Une stat de plus (n) ; sans m.stats (vieux état reçu en ligne), rien
export function compter(m, cle, n = 1) {
  const St = m.stats;
  if (St) St[cle] = (St[cle] ?? 0) + n;
}

// Ce qui a eu l'équipe, d'après la salle où elle tombe : le boss, le
// mini-boss, le défi ou la difficulté tirée au dé
export function causeDe(m) {
  const S = m.salle;
  const d = S?.descr;
  if (!d) return null;
  if (d.type === 'boss') return m.cfg.ennemis[d.boss ?? 'boss']?.nom ?? 'LE BOSS';
  if (d.type === 'chef') return m.cfg.salles.chef.noms[d.chef] ?? 'UN CHEF';
  if (d.type === 'defi') return 'UN DÉFI';
  return S.difficulte?.nom ?? null;
}

const borne = (v) => Math.max(0, Math.min(1, v));

// Le bilan : { victoire, etage, etages, zone, temps (s), abattus, precision
// (0 à 1, ou null), coups, argent, mises, main, cause, boss, note, rang, nom }
export function bilanPartie(m) {
  const cfg = m.cfg;
  const B = cfg.bilan;
  const St = m.stats ?? {};
  const victoire = !!m.victoire;
  const etages = cfg.partie?.etages ?? 5;
  // (dans la planque d'avant l'étage n, on n'a joué que jusqu'au n − 1)
  const etage = Math.max(1, m.etage.planque ? m.etage.numero - 1 : m.etage.numero);
  const temps = Math.max(0, (St.fin ?? m.temps) - (St.debut ?? m.temps));
  const tirs = St.tirs ?? 0;
  const precision = tirs >= 10 ? (St.touches ?? 0) / tirs : null;
  const coups = St.coups ?? 0;
  const mises = { gagnees: St.mises?.gagnees ?? 0, perdues: St.mises?.perdues ?? 0 };
  const boss = (St.boss ?? []).filter((s) => cfg.ennemis[s]?.boss).length;

  // La note sur 100 (B.note) : surtout jusqu'où on est allé, puis la façon
  const N = B.note;
  let note = N.progression * borne(boss / etages) + (victoire ? N.victoire : 0);
  note += N.precision * (precision == null ? 0.4 : borne((precision - N.precisionMin) / (N.precisionMax - N.precisionMin)));
  note += N.coups * borne(1 - coups / Math.max(1, etage) / N.coupsParEtage);
  note += N.main * borne((St.main ?? 0) / 8);
  const nm = mises.gagnees + mises.perdues;
  note += N.mises * (nm ? mises.gagnees / nm : 0.5);
  if (victoire) note += N.temps * borne(1 - (temps / 60 - N.tempsMin) / (N.tempsMax - N.tempsMin));
  note = Math.round(Math.min(100, note));
  const rang = B.rangs.find((R) => note >= R.min) ?? B.rangs[B.rangs.length - 1];

  const b = {
    victoire,
    etage,
    etages,
    zone: zoneDe(cfg, etage)?.nom ?? null,
    temps,
    abattus: St.abattus ?? 0,
    precision,
    coups,
    argent: St.argent ?? 0,
    mises,
    main: St.mainNom ?? null,
    cause: victoire ? null : St.cause ?? null,
    boss,
    note,
    rang: rang.lettre,
  };
  b.nom = nomDeCode(B, b);
  return b;
}

// Le nom de code (B.noms) : le premier dont la condition tient, sinon celui
// du rang
function nomDeCode(B, b) {
  const C = {
    intouchable: b.victoire && b.coups <= B.seuils.intouchable,
    tireur: b.precision != null && b.precision >= B.seuils.tireur && b.etage >= 2,
    baleine: b.argent >= B.seuils.baleine,
    tricheur: b.mises.gagnees >= B.seuils.tricheur && b.mises.perdues === 0,
    nettoyeur: b.abattus / Math.max(1, b.etage) >= B.seuils.nettoyeur,
    touriste: !b.victoire && b.etage === 1 && b.temps < B.seuils.touriste,
  };
  for (const [cle, nom] of B.noms.styles) if (C[cle]) return nom;
  return B.noms.rangs[b.rang] ?? b.rang;
}

// Les records (localStorage) : relus, mis à jour avec le bilan `b` (une
// fois par partie : rendu/bilan.js). Rend { records (après), nouveaux (Set
// des clés battues) }.
const ORDRE_RANGS = ['D', 'C', 'B', 'A', 'S'];
export function enregistrer(cfg, b) {
  const cle = cfg.bilan.cle;
  let R = {};
  try {
    R = JSON.parse(localStorage.getItem(cle) ?? '{}') ?? {};
  } catch {
    R = {};
  }
  const nouveaux = new Set();
  const mieux = (k, v, plusPetit = false) => {
    if (v == null) return;
    if (R[k] == null || (plusPetit ? v < R[k] : v > R[k])) {
      if (R[k] != null) nouveaux.add(k); // (le premier n'est pas un « record »)
      R[k] = v;
    }
  };
  R.parties = (R.parties ?? 0) + 1;
  if (b.victoire) R.victoires = (R.victoires ?? 0) + 1;
  mieux('etage', b.etage);
  mieux('abattus', b.abattus);
  mieux('argent', b.argent);
  mieux('precision', b.precision);
  if (b.victoire) mieux('temps', Math.round(b.temps), true);
  if (R.rang == null || ORDRE_RANGS.indexOf(b.rang) > ORDRE_RANGS.indexOf(R.rang)) {
    if (R.rang != null) nouveaux.add('rang');
    R.rang = b.rang;
  }
  try {
    localStorage.setItem(cle, JSON.stringify(R));
  } catch {
    // (navigation privée : pas de records)
  }
  return { records: R, nouveaux };
}
