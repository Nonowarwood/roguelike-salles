// La table du croupier (CONFIG.salles.croupier) : une salle spéciale (1 × 1,
// en cul-de-sac, jeu/etage.js) où l'on refait sa main de poker. Devant la
// table, arme suivante / précédente (E / A en AZERTY) choisissent l'une des
// cartes de l'équipe (ses atouts, jeu/atouts.js) ; la touche d'action la
// défausse en payant (m.argent) : l'atout est perdu (tous ses niveaux) et le
// croupier distribue `cartes` cartes neuves au sol, des atouts que l'équipe
// n'a pas, dont on prend une (comme après un boss). Sans aucune carte, on
// paie pour en tirer. `echanges` fois par table, chaque fois plus cher.
//
// Le meuble : { sorte: 'table', x, y (le pied de la table), bloc, corps, i
// (la carte choisie), echanges (faits), groupe (les cartes distribuées, pas
// encore prises), t, refus, change }

import { poserChoix, mainEquipe, tirerAtouts } from './atouts.js';
import { nombre, particule } from './particules.js';

// (la table du pack de Mr. Dice : 48 × 37 px, ses pieds en bas)
export const nouvelleTable = (x, y) => ({ sorte: 'table', x, y, bloc: [x - 22, y - 16, x + 22, y - 1], corps: [x - 24, y - 37, x + 24, y], i: 0, echanges: 0, groupe: null, t: 0, refus: 0, change: 0 });

// Les cartes de l'équipe (refs d'atouts), dans l'ordre d'une main : par
// couleur (trèfle, cœur, pique, carreau), de l'as au roi, les jokers au bout
export function cartesEquipe(m) {
  const L = m.cfg.atouts.liste;
  const rang = (ref) => (L[ref].carte === 'joker' ? 99 : L[ref].carte);
  return Object.entries(m.atouts ?? {})
    .filter(([ref, n]) => n > 0 && L[ref])
    .map(([ref]) => ref)
    .sort((a, b) => rang(a) - rang(b));
}

// Le nom de la carte d'un atout : « 7 DE TREFLE », « AS DE PIQUE », « JOKER »
const VALEURS = { 1: 'AS', 11: 'VALET', 12: 'DAME', 13: 'ROI' };
const COULEURS = ['TREFLE', 'COEUR', 'PIQUE', 'CARREAU'];
export function nomCarte(cfg, ref) {
  const c = cfg.atouts.liste[ref]?.carte;
  if (c == null) return '';
  if (c === 'joker') return 'JOKER';
  const r = ((c - 1) % 13) + 1;
  return `${VALEURS[r] ?? r} DE ${COULEURS[Math.floor((c - 1) / 13)]}`;
}

// Les cartes distribuées attendent encore au sol
export const donneEnCours = (m, M) => M.groupe != null && (m.salle.descr.objets ?? []).some((o) => o.sorte === 'atout' && o.groupe === M.groupe);

// Ce que coûte le prochain échange (ou tirage, sans carte) ; null : la table est fermée
export function prixTable(m, M) {
  const C = m.cfg.salles.croupier;
  if (M.echanges >= C.echanges) return null;
  const base = C.prix[0] + Math.max(0, (m.etage?.numero ?? 1) - 1) * C.prix[1];
  const k = (1 + C.hausse * M.echanges) * (cartesEquipe(m).length ? 1 : C.tirer);
  return Math.round((base * k) / 5) * 5;
}

// La touche d'action devant la table (rend le son à jouer)
export function echanger(m, M) {
  if (donneEnCours(m, M)) return null; // (d'abord prendre une carte)
  const prix = prixTable(m, M);
  if (prix == null || (m.argent ?? 0) < prix) {
    M.refus = 1;
    nombre(m, M.x, M.corps[1] - 6, prix == null ? 'TABLE FERMEE' : 'PAS ASSEZ', '#ff4d5e');
    return 'vide';
  }
  const cartes = cartesEquipe(m);
  const ref = cartes.length ? cartes[M.i % cartes.length] : null;
  const sauf = ref ? [ref] : [];
  if (!tirerAtouts(m, 1, { nouveaux: true, sauf }).length) {
    // (l'équipe a déjà tous les atouts : rien à distribuer)
    M.refus = 1;
    nombre(m, M.x, M.corps[1] - 6, 'PLUS DE CARTES', '#ff4d5e');
    return 'vide';
  }
  m.argent -= prix;
  nombre(m, M.x, M.corps[1] - 6, `-${prix} $`, '#f4d58d');
  // La carte défaussée : l'atout est perdu ; elle s'envole de la table
  if (ref) {
    const A = m.cfg.atouts.liste[ref];
    delete m.atouts[ref];
    mainEquipe(m); // (la main change : recalculée)
    nombre(m, M.x, M.corps[1] - 18, `DEFAUSSE : ${A.nom}`, A.couleur);
    for (let k = 0; k < 14; k++) particule(m, { x: M.x + (Math.random() - 0.5) * 20, y: M.corps[1] + 6, vx: (Math.random() - 0.5) * 50, vy: -50 - Math.random() * 50, vie: 0.6, couleur: k % 2 ? A.couleur : '#f2f2f2', frein: 2 });
  }
  // Le croupier distribue : des atouts que l'équipe n'a pas (ni celui défaussé)
  const [cx, cy] = M.cartes ?? [M.x, M.bloc[3] + 30]; // (la chambre de la planque : devant le bureau)
  M.groupe = poserChoix(m, cx, cy, { nouveaux: true, sauf, n: m.cfg.salles.croupier.cartes, muet: true });
  M.echanges++;
  M.i = 0;
  M.change = 1;
  m.interactif = null;
  return 'donne';
}
