// La mise (CONFIG.mise) : au début du combat d'une salle (une fois le dé de
// destin tombé), il arrive qu'on propose à l'équipe de miser une partie de
// son argent sur un défi (ne pas être touché, finir vite, ne pas rouler). On
// a `fenetre` secondes pour accepter, avec la touche de la mallette (main.js,
// accepterMise). La salle vidée sans avoir raté le défi : la mise revient
// multipliée par `gain`, en billets. Raté : elle est perdue.
//
// m.salle.mise = { etat ('offerte' | 'engagee' | 'perdue' | 'gagnee' |
//   'refusee'), t, montant, defi, limite (s, pour le chrono), pv (cœurs de
//   l'équipe au dernier coup d'œil), debut (S.t à l'acceptation) }

import { nombre, particule } from './particules.js';
import { lacherArgent } from './argent.js';
import { pourChaque } from './joueurs.js';

const pvEquipe = (m) => m.joueurs.reduce((a, P) => a + Math.max(0, P.joueur.pv), 0);

// Une mise proposée (ou pas) au début d'un combat de `n` ennemis
export function proposerMise(m, n) {
  const C = m.cfg.mise;
  const S = m.salle;
  S.mise = null;
  if (!C || m.etage.planque || Math.random() >= C.chance) return;
  const montant = Math.min(m.argent ?? 0, C.base + (m.etage.numero - 1) * C.parEtage);
  if (montant < C.minimum) return;
  const noms = Object.keys(C.defis);
  const defi = noms[Math.floor(Math.random() * noms.length)];
  const D = C.defis[defi];
  const limite = D.base != null ? Math.round(D.base + n * D.parEnnemi) : null;
  S.mise = { etat: 'offerte', t: 0, montant: Math.max(C.minimum, Math.floor(montant / 5) * 5), defi, limite, pv: 0, debut: 0 };
}

// Le texte du défi : « NE PAS ÊTRE TOUCHÉ », « FINIR EN 20 S »…
export const texteDefi = (cfg, M) => cfg.mise.defis[M.defi].nom.replace('{s}', M.limite ?? '');

// Un joueur accepte (touche de la mallette) ; rend '' (le son part avec
// l'événement 'mise'), ou null si ce n'est pas possible
export function accepterMise(m) {
  const M = m.salle.mise;
  if (!M || M.etat !== 'offerte' || (m.argent ?? 0) < M.montant) return null;
  m.argent -= M.montant;
  M.etat = 'engagee';
  M.t = 0;
  M.pv = pvEquipe(m);
  M.debut = m.salle.t;
  pourChaque(m, (P) => nombre(m, P.joueur.x, P.joueur.y - 34, `-${M.montant} $`, '#f4d58d'));
  m.evenements.push({ type: 'mise' }); // (le son, chez tout le monde)
  return '';
}

function perdre(m, M) {
  M.etat = 'perdue';
  M.t = 0;
  m.annonce = { titre: 'MISE PERDUE', sous: texteDefi(m.cfg, M), couleur: '#e0566c', t: 0 };
  m.evenements.push({ type: 'vide' });
}

// À chaque image du combat : l'offre qui expire, le défi qui casse
export function majMise(m, dt) {
  const M = m.salle.mise;
  if (!M) return;
  M.t += dt;
  if (M.etat === 'offerte' && M.t > m.cfg.mise.fenetre) M.etat = 'refusee';
  if (M.etat !== 'engagee') return;
  const pv = pvEquipe(m);
  if (M.defi === 'intouchable' && pv < M.pv) return perdre(m, M);
  M.pv = pv; // (un cœur ramassé ne compte pas comme un coup)
  if (M.defi === 'sansRoulade' && m.joueurs.some((P) => P.joueur.roulade)) return perdre(m, M);
  if (M.defi === 'chrono' && m.salle.t - M.debut > M.limite) return perdre(m, M);
}

// La salle est vidée : une mise tenue paie (une pluie de billets sur l'équipe)
export function reglerMise(m) {
  const M = m.salle.mise;
  if (!M) return;
  if (M.etat === 'offerte') M.etat = 'refusee';
  if (M.etat !== 'engagee') return;
  const gain = Math.round(M.montant * m.cfg.mise.gain);
  M.etat = 'gagnee';
  M.t = 0;
  const j = m.joueur;
  lacherArgent(m, j.x, j.y - 6, gain, null, 1.6);
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    particule(m, { x: j.x, y: j.y - 12, vx: Math.cos(a) * 90, vy: Math.sin(a) * 70 - 20, vie: 0.6, couleur: k % 2 ? '#f4d58d' : '#ffffff', frein: 3 });
  }
  m.annonce = { titre: 'MISE GAGNÉE', sous: `+${gain} $`, couleur: '#f4d58d', t: 0 };
  m.secousse = Math.max(m.secousse, 3);
  m.evenements.push({ type: 'mise' });
}
