// Chez un invité : rendre la partie fluide et réactive comme en solo, alors
// qu'elle tourne chez l'hôte (reseau/etat.js) et n'arrive que ~30 fois par
// seconde, avec le retard de la connexion.
//
// 1. Son héros est calculé ici, tout de suite (même déplacement, mêmes murs,
//    mêmes meubles que chez l'hôte) : il répond aux touches sans attendre.
//    Chaque commande envoyée a un numéro ; l'hôte renvoie le numéro de la
//    dernière qu'il a jouée (P.ack). On compare sa position à celle qu'on
//    avait calculée après cette commande : l'écart (un coup reçu, une
//    petite différence de calcul) est rattrapé en douceur à l'écran, ou
//    d'un coup s'il est grand (téléporté, trappe…).
// 2. Le reste (l'autre joueur, ennemis, balles, projectiles) est montré un
//    état en arrière, en glissant de l'avant-dernier état reçu au dernier :
//    fluide à chaque image, même si des états arrivent en retard.
// 3. Les petites choses (étincelles, douilles, fumées, chiffres) avancent
//    ici entre deux états.

import { majJoueur } from '../jeu/joueur.js';
import { bloquerMeubles } from '../jeu/planque.js';
import { majParticules } from '../jeu/particules.js';
import { armeEnMain, pointArme } from '../jeu/arme.js';

// L'arme en main suit le héros tel qu'il est montré ici (même calcul que
// majArme chez l'hôte) ; visee : où vise le joueur (sinon : angle reçu)
function placerArme(m, a, j, visee = null) {
  const G = m.cfg.maniement;
  const cote = Math.cos(j.visee) >= 0 ? 1 : -1;
  a.retourne = cote < 0;
  a.pivot = { x: j.x + cote * G.main[0], y: j.y + G.main[1] - j.z };
  if (visee) a.angle = Math.atan2(visee[1] - a.pivot.y, visee[0] - a.pivot.x);
}

// Ce que le héros calculé ici garde à lui (le reste vient de l'hôte : vie…)
const MOUVEMENT = ['x', 'y', 'vx', 'vy', 'visee', 'cote', 'miroir', 'bouge', 'tAnim', 'roulade', 'recup', 'tampon', 'invincible', 'z', 'tour', 'pas', 'pied'];
const SAUT = 40; // écart (px) au-delà duquel le héros est recalé d'un coup
const RATTRAPAGE = 12; // vitesse du rattrapage en douceur (par seconde)

export function creerInvite() {
  return { j: null, actif: false, hist: [], off: { x: 0, y: 0 }, seq: 0, avant: null, brut: null, tRecu: 0, intervalle: 1 / 30 };
}

// Positions reçues de l'hôte (avant tout lissage)
function capturer(m) {
  const pos = new Map();
  for (const P of m.joueurs) pos.set('j' + P.id, [P.joueur.x, P.joueur.y, P.joueur.z]);
  for (const e of m.ennemis) if (e.id) pos.set('e' + e.id, [e.x, e.y]);
  for (const b of m.balles) if (b.id) pos.set('b' + b.id, [b.x, b.y]);
  for (const p of m.projectiles) if (p.id) pos.set('p' + p.id, [p.x, p.y]);
  return pos;
}

const libre = (m, P) => !P.aTerre && !m.descente && !m.chute && !m.perdu;

// Un état vient d'être appliqué au monde m (le monde pointe sur ce joueur).
// nouvelleSalle : on a changé de salle (rien à lisser, le héros est recalé).
export function etatRecu(I, m, nouvelleSalle) {
  const t = performance.now() / 1000;
  if (I.tRecu) I.intervalle += (Math.min(0.25, t - I.tRecu) - I.intervalle) * 0.2;
  I.tRecu = t;
  I.avant = nouvelleSalle ? null : I.brut;
  I.brut = capturer(m);

  const P = m.P;
  const hote = P.joueur;
  if (!I.j || nouvelleSalle || !libre(m, P)) {
    // Pas de calcul ici (à terre, trappe, chute…) : l'hôte décide
    I.j = { ...hote };
    I.hist = [];
    I.off = { x: 0, y: 0 };
    I.actif = libre(m, P) && !nouvelleSalle;
    return;
  }
  // Où on se croyait après la commande n° ack, et où l'hôte nous a mis
  let h = null;
  while (I.hist.length && I.hist[0].seq <= (P.ack ?? 0)) h = I.hist.shift();
  if (h) {
    const ex = hote.x - h.x;
    const ey = hote.y - h.y;
    I.j.x += ex;
    I.j.y += ey;
    for (const k of I.hist) {
      k.x += ex;
      k.y += ey;
    }
    // (à l'écran : rattrapé en douceur, sauf grand écart)
    if (Math.hypot(ex, ey) > SAUT) I.off = { x: 0, y: 0 };
    else {
      I.off.x += ex;
      I.off.y += ey;
    }
  }
  const mvt = {};
  for (const k of MOUVEMENT) mvt[k] = I.j[k];
  I.j = { ...hote, ...mvt };
  I.actif = true;
}

// Chaque image. c : commandes de l'image (avec leur numéro seq) ; lent :
// ralenti du dé (celui de l'hôte et le nôtre).
export function avancerInvite(I, m, dt, c, lent) {
  if (!I.brut) return;
  // Le monde, un état en arrière, glissant d'un état à l'autre
  const t = performance.now() / 1000;
  const a = Math.min(1, (t - I.tRecu) / Math.max(0.016, I.intervalle));
  const poser = (cle, o, z) => {
    const A = I.avant?.get(cle);
    const B = I.brut.get(cle);
    if (!A || !B) return;
    o.x = A[0] + (B[0] - A[0]) * a;
    o.y = A[1] + (B[1] - A[1]) * a;
    if (z) o.z = A[2] + (B[2] - A[2]) * a;
  };
  for (const P of m.joueurs) {
    if (P === m.P && I.actif) continue;
    poser('j' + P.id, P.joueur, true);
    placerArme(m, P.arme, P.joueur);
  }
  for (const e of m.ennemis) poser('e' + e.id, e);
  for (const b of m.balles) poser('b' + b.id, b);
  for (const p of m.projectiles) poser('p' + p.id, p);
  m.temps += dt;
  majParticules(m, dt);

  // Son héros, calculé ici
  if (!I.actif || !I.j) return;
  if (c) {
    // (fumées, sons de sa roulade : ceux de l'hôte font foi, pas de double)
    const brouillon = Object.create(m, { evenements: { value: [] }, effets: { value: [] }, particules: { value: [] } });
    majJoueur(brouillon, I.j, dt * lent, c);
    bloquerMeubles(m, I.j, m.salle.descr?.meubles ?? []);
    I.hist.push({ seq: c.seq, x: I.j.x, y: I.j.y });
    if (I.hist.length > 300) I.hist.shift();
  }
  const k = Math.exp(-RATTRAPAGE * dt);
  I.off.x *= k;
  I.off.y *= k;
  const vu = { ...I.j, x: I.j.x - I.off.x, y: I.j.y - I.off.y };
  m.P.joueur = vu;
  m.joueur = vu;
  // Son arme : sur son héros, tournée vers son viseur, sans attendre l'hôte
  if (c) {
    placerArme(m, m.arme, vu, [c.cx, c.cy]);
    m.arme.bouche = pointArme(armeEnMain(m), m.arme, armeEnMain(m).bouche[0], armeEnMain(m).bouche[1]);
  }
}
