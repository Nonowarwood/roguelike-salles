// La machine à sous de la planque (CONFIG.machine) : la touche d'action y
// mise de la cagnotte (m.argent), les trois rouleaux tournent et s'arrêtent
// l'un après l'autre (dessinés au-dessus d'elle : rendu/planque.js, avec les
// symboles du Jackpot, rendu/rouleaux.js). L'issue est tirée d'abord (au
// poids, comme une vraie machine), les rouleaux ne font que la montrer :
//  - trois pareils : la mise × `gain` en billets qui jaillissent ;
//  - trois 7 (le jackpot) : en plus, un choix de cartes d'atout au sol ;
//  - trois jetons : un soin tombe ;
//  - trois crânes : la maison se venge — la prochaine salle de combat aura
//    des élites en plus (m.maudit, jeu/etage.js) ;
//  - une paire de cerises : la mise revient ;
//  - sinon, rien (parfois deux 7 et un autre, pour le frisson).
// Les gains ne passent pas par l'avidité (atout) : la machine resterait
// perdante en moyenne.
//
// Le meuble : { …decor (machineASous), sorte: 'machine', tirage: { t,
// symboles, issue, regle } pendant un tour, dernier (les symboles du tour
// d'avant, affichés), refus (pas de quoi miser), t }

import { nouveauDecor } from './planque.js';
import { lacherArgent } from './argent.js';
import { poserChoix } from './atouts.js';
import { nombre, particule } from './particules.js';
import { livrer } from './ordi.js';

export const nouvelleMachine = (x, y, lacet = 0) => ({ ...nouveauDecor('machineASous', x, y, lacet), sorte: 'machine', t: 0, refus: 0, tirage: null, dernier: null });

// La mise de la planque d'avant l'étage `numero`
export const miseMachine = (m) => {
  const C = m.cfg.machine;
  return C.mise[0] + Math.max(0, (m.etage?.numero ?? 1) - 1) * C.mise[1];
};

const auHasard = (l) => l[Math.floor(Math.random() * l.length)];

// Les trois symboles qui montrent l'issue I
function symbolesDe(C, I) {
  if (I.symbole) return [I.symbole, I.symbole, I.symbole];
  const autres = (sauf) => C.symboles.filter((s) => s !== sauf);
  if (I.paire) {
    const S = [I.paire, I.paire, I.paire];
    S[Math.floor(Math.random() * 3)] = auHasard(autres(I.paire));
    return S;
  }
  // Rien : jamais trois pareils, jamais deux cerises ; parfois deux 7
  if (Math.random() < C.frisson) return ['sept', 'sept', auHasard(autres('sept').filter((s) => s !== 'cerise'))];
  for (;;) {
    const S = [auHasard(C.symboles), auHasard(C.symboles), auHasard(C.symboles)];
    if (S[0] === S[1] && S[1] === S[2]) continue;
    if (S.filter((s) => s === 'cerise').length >= 2) continue;
    return S;
  }
}

// La touche d'action devant la machine : on mise (rend le son à jouer)
export function jouerMachine(m, M) {
  const C = m.cfg.machine;
  if (M.tirage) return null; // (elle tourne encore)
  const mise = miseMachine(m);
  if ((m.argent ?? 0) < mise) {
    M.refus = 1;
    nombre(m, M.x, M.corps[1] - 6, 'PAS ASSEZ', '#ff4d5e');
    return 'vide';
  }
  m.argent -= mise;
  nombre(m, M.x, M.corps[1] - 6, `-${mise} $`, '#f4d58d');
  // L'issue, au poids
  const total = C.issues.reduce((a, I) => a + I.poids, 0);
  let r = Math.random() * total;
  let i = 0;
  while (i < C.issues.length - 1 && (r -= C.issues[i].poids) >= 0) i++;
  M.tirage = { t: 0, symboles: symbolesDe(C, C.issues[i]), issue: i, mise, regle: false, arrets: 0 };
  return 'levier';
}

// Chaque image (chez l'hôte) : les rouleaux s'arrêtent, puis l'issue paie
export function majMachine(m, M, dt) {
  const T = M.tirage;
  if (!T) return;
  const C = m.cfg.machine;
  T.t += dt;
  while (T.arrets < 3 && T.t >= C.arrets[T.arrets]) {
    T.arrets++;
    m.evenements.push({ type: 'rouleau' });
  }
  if (!T.regle && T.t >= C.arrets[2]) {
    T.regle = true;
    regler(m, M, C.issues[T.issue], T.mise);
  }
  if (T.t >= C.arrets[2] + C.affiche) {
    M.dernier = T.symboles;
    M.tirage = null;
  }
}

// Ce que rapporte l'issue I
function regler(m, M, I, mise) {
  const x = M.x;
  const [dx, y] = M.depot ?? [M.x, M.bloc[3] + 8]; // (ce qui tombe ; la chambre de la planque : à côté du bureau)
  const haut = M.corps[1] - 6;
  // (l'ordinateur de la planque montre l'issue du tour : rendu/ordi-os.js)
  M.issue = I.nom ? { nom: I.nom, gain: I.gain ? Math.round(mise * I.gain) : 0, maudit: !!I.maudit, atout: !!I.atout, soin: !!I.soin, t: 0 } : null;
  if (!I.nom) return; // (rien)
  const couleur = I.maudit ? '#b48ee0' : '#f4d58d';
  nombre(m, x, haut - 10, I.nom, couleur);
  // (`virement` : la machine de l'ordinateur paie sur le compte, et livre le soin par carton)
  if (I.gain && M.virement) m.argent += Math.round(mise * I.gain);
  else if (I.gain) lacherArgent(m, dx, y, Math.round(mise * I.gain), null, I.gain >= 4 ? 1.5 : 1.1, true);
  if (I.soin && M.virement) livrer(m, [{ sorte: 'soin', ref: auHasard(Object.keys(m.cfg.boutique.prix.soin)) }]);
  else if (I.soin) {
    const soins = Object.keys(m.cfg.boutique.prix.soin);
    const o = { sorte: 'soin', ref: auHasard(soins), x: dx + (Math.random() - 0.5) * 16, y: y + 8, t: Math.random() * 3 };
    o.dx = o.x - m.salle.W / 2;
    o.dy = o.y - m.salle.H / 2;
    m.salle.descr.objets.push(o);
    m.objets = m.salle.descr.objets;
  }
  if (I.atout) M.groupe = poserChoix(m, ...(M.cartes ?? [x, y + 18]));
  if (I.maudit) {
    m.maudit = (m.maudit ?? 0) + I.maudit;
    nombre(m, x, haut - 22, `+${m.cfg.machine.malediction.elites} ELITES A LA PROCHAINE SALLE`, couleur);
  }
  // Des étincelles (dorées, ou violettes pour la malédiction)
  const n = I.atout ? 40 : 18;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const v = I.atout ? 110 : 70;
    particule(m, { x, y: haut, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 - 30, vie: 0.6, couleur: k % 2 ? couleur : '#ffffff', frein: 3 });
  }
  m.secousse = Math.max(m.secousse, I.atout ? 5 : 2);
  m.evenements.push({ type: I.atout ? 'jackpot' : I.maudit ? 'maudit' : 'mise' });
}
