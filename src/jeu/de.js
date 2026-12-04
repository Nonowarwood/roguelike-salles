// Lancer de dé (CONFIG.de) : un vrai dé en 3D roule à l'écran, par-dessus le
// jeu. Sa course est simulée d'un coup au moment du lancer (gravité, rebonds
// sur les coins, roulement, puis il bascule à plat sur la face la plus haute)
// et rejouée image par image : le résultat est la face qui finit au-dessus,
// rien n'est truqué. On décale juste la course pour qu'il s'arrête où on veut.
//
// On lance quand la jauge (m.charge, remplie par les dégâts infligés) est
// pleine ; le lancer la vide. Le monde ralentit pendant le lancer ; la face donne un effet de quelques
// secondes (m.chance), lu par le héros et l'arme via bonusChance().
// Ici : la logique (pas de dessin) ; rendu/de.js dessine.

// Quaternions [w, x, y, z]
import { statsArme } from './mallette.js';

export function qMul(a, b) {
  return [
    a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
    a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
    a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
    a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
  ];
}
const qNorm = (q) => {
  const n = Math.hypot(q[0], q[1], q[2], q[3]);
  return [q[0] / n, q[1] / n, q[2] / n, q[3] / n];
};
export const qAxe = (ax, angle) => {
  const s = Math.sin(angle / 2);
  return [Math.cos(angle / 2), ax[0] * s, ax[1] * s, ax[2] * s];
};
// Tourne le vecteur v par q
export function qTourner(q, v) {
  const [w, x, y, z] = q;
  const tx = 2 * (y * v[2] - z * v[1]);
  const ty = 2 * (z * v[0] - x * v[2]);
  const tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + (y * tz - z * ty), v[1] + w * ty + (z * tx - x * tz), v[2] + w * tz + (x * ty - y * tx)];
}
function qSlerp(a, b, t) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  if (d < 0) {
    b = b.map((v) => -v);
    d = -d;
  }
  if (d > 0.9995) return qNorm(a.map((v, i) => v + (b[i] - v) * t));
  const th = Math.acos(d);
  const s = Math.sin(th);
  const ka = Math.sin((1 - t) * th) / s;
  const kb = Math.sin(t * th) / s;
  return a.map((v, i) => v * ka + b[i] * kb);
}
const croix = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// Rotation qui amène le vecteur unitaire a sur b
export function qDe(a, b) {
  const c = croix(a, b);
  const s = Math.hypot(...c);
  const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  if (s < 1e-6) return d > 0 ? [1, 0, 0, 0] : qAxe(Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], Math.PI);
  return qAxe([c[0] / s, c[1] / s, c[2] / s], Math.atan2(s, d));
}

// Normale de chaque face (valeur = indice + 1) ; les faces opposées font 7.
export const FACES = [
  [0, 0, 1],
  [1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [-1, 0, 0],
  [0, 0, -1],
];
const COINS = [];
for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) COINS.push([x, y, z]);

// Hauteur du coin le plus bas, par rapport au centre (z vers le haut)
const coinBas = (q, h) => Math.min(...COINS.map((c) => qTourner(q, c)[2])) * h;
// Face la plus tournée vers le haut
export const faceHaut = (q) => FACES.map((n, i) => [qTourner(q, n)[2], i]).sort((a, b) => b[0] - a[0])[0][1];

// Générateur au hasard reproductible (deux simulations pareilles, voir preparerLancer)
function hasard(graine) {
  let s = graine >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PAS = 1 / 240;
const retour = (u, s = 2.4) => 1 + (s + 1) * Math.pow(u - 1, 3) + s * Math.pow(u - 1, 2); // easeOutBack

// Course complète du dé : une image tous les 1/240 s ({ x, y, z, q, choc }).
// Plateau : x vers la droite, y vers le bas de l'écran, z vers le haut.
function simuler(D, vitesse, graine) {
  const r = hasard(graine);
  const h = D.arete / 2;
  const p = [0, 0, D.hauteurDepart];
  const v = [...vitesse, D.elan];
  let q = qNorm([r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5]);
  const axe = qNorm([0, r() - 0.5, r() - 0.5, r() - 0.5]).slice(1);
  let w = axe.map((c) => c * D.tours * (0.8 + r() * 0.4));
  const images = [];
  let t = 0;
  let dernierChoc = 0;
  let pose = null; // { t, q0, q1, v } une fois qu'il bascule à plat
  for (;;) {
    t += PAS;
    let choc = 0;
    if (!pose) {
      v[2] -= D.gravite * PAS;
      for (let k = 0; k < 3; k++) p[k] += v[k] * PAS;
      const dq = qMul([0, w[0], w[1], w[2]], q);
      q = qNorm(q.map((c, i) => c + 0.5 * PAS * dq[i]));
      const sol = p[2] + coinBas(q, h);
      if (sol < 0) {
        p[2] -= sol;
        const roule = croix([0, 0, 1], v).map((c) => c / h);
        if (v[2] < -60) {
          // Rebond sur un coin : il repart moins haut, freine, et sa rotation
          // se met à suivre sa course (il roule), avec un peu de hasard.
          choc = Math.min(1, -v[2] / 420);
          v[2] = -v[2] * D.rebond;
          v[0] *= D.frottement;
          v[1] *= D.frottement;
          w = w.map((c, i) => c * 0.4 + roule[i] * 0.75 + (r() - 0.5) * 16 * choc);
          dernierChoc = t;
        } else {
          // Il roule au sol : la rotation colle à l'avancée, qui freine.
          if (v[2] < 0) v[2] = 0;
          const f = Math.exp(-D.glisse * PAS);
          v[0] *= f;
          v[1] *= f;
          const k = 1 - Math.exp(-12 * PAS);
          w = w.map((c, i) => c + (roule[i] * 0.9 - c) * k);
        }
      }
      const auSol = p[2] + coinBas(q, h) < 0.6;
      if ((auSol && Math.hypot(v[0], v[1]) < D.arret && t - dernierChoc > 0.08 && t > 0.5) || t > 2.8) {
        const n = qTourner(q, FACES[faceHaut(q)]);
        pose = { t: 0, q0: q, q1: qMul(qDe(n, [0, 0, 1]), q), v: [v[0], v[1]] };
      }
    } else {
      // Il bascule sur la face la plus haute, la dépasse un peu et revient
      // (le coin opposé touche le sol : il se balance).
      pose.t += PAS;
      const u = Math.min(1, pose.t / D.bascule);
      q = qSlerp(pose.q0, pose.q1, retour(u));
      p[0] += pose.v[0] * PAS * (1 - u);
      p[1] += pose.v[1] * PAS * (1 - u);
      p[2] = -coinBas(q, h);
      if (u >= 1) {
        images.push({ x: p[0], y: p[1], z: p[2], q: pose.q1, choc: 0.25 });
        return { images, face: faceHaut(pose.q1) + 1 };
      }
    }
    images.push({ x: p[0], y: p[1], z: p[2], q, choc });
  }
}

// Course qui entre par un bord de l'écran (L × H) et s'arrête sur `arrivee`.
export function preparerLancer(D, L, H) {
  const sens = Math.random() < 0.5 ? 1 : -1;
  const cible = [L * (D.arrivee[0] + (Math.random() - 0.5) * 0.12), H * (D.arrivee[1] + (Math.random() - 0.5) * 0.05)];
  const depart = [sens > 0 ? -D.arete : L + D.arete, cible[1] + 18 + Math.random() * 20];
  const voulu = [cible[0] - depart[0], cible[1] - depart[1]];
  const dist = Math.hypot(...voulu);
  const dir = voulu.map((c) => c / dist);
  const graine = Math.floor(Math.random() * 2 ** 31);
  // Un essai pour mesurer la distance parcourue, puis la bonne vitesse
  const essai = simuler(D, dir.map((c) => c * D.lance), graine).images.at(-1);
  const k = dist / Math.max(1, Math.hypot(essai.x, essai.y));
  return rejouerLancer(D, L, H, { graine, vitesse: dir.map((c) => c * D.lance * k), cible: [cible[0] / L, cible[1] / H] });
}

// La course d'un lancer d'après ses réglages `tir` (graine, vitesse, cible
// en fraction de l'écran) : en ligne, les invités rejouent ainsi le dé de
// destin de l'hôte, sur leur écran (même course, même face).
export function rejouerLancer(D, L, H, tir) {
  const course = simuler(D, tir.vitesse, tir.graine);
  const fin = course.images.at(-1);
  const cible = [tir.cible[0] * L, tir.cible[1] * H];
  for (const im of course.images) {
    im.x += cible[0] - fin.x;
    im.y += cible[1] - fin.y;
  }
  return { ...course, duree: course.images.length * PAS, tir };
}

// Image de la course à l'instant t (secondes)
export const imageA = (l, t) => l.images[Math.max(0, Math.min(l.images.length - 1, Math.floor(t / PAS)))];

// destin : le dé de destin (jeu/etage.js) ; sinon le dé de chance du héros.
export const creerDe = (destin = false) => ({ destin, lancer: null, ralenti: 0, derniere: 6, plein: false, refus: 0 });

// Dé de destin : `faces` (ce que veut dire chaque face) et `genre` (portes,
// difficulte) ; le résultat est renvoyé par l'événement destinResultat.
// tir : rejouer ce lancer-là (en ligne, celui de l'hôte) plutôt qu'un neuf
export function lancerDestin(de, D, L, H, faces, genre, tir = null) {
  if (de.lancer) return false;
  de.lancer = { ...(tir ? rejouerLancer(D, L, H, tir) : preparerLancer(D, L, H)), t: 0, chocs: [], tr: -1, faces, genre };
  return true;
}

// Lance le dé si la jauge est pleine ; sinon la jauge tremble (refus).
export function lancerDe(de, m, D, L, H) {
  if (de.lancer) return false;
  if (m.charge < D.charge) {
    de.refus = 0.35;
    return false;
  }
  de.lancer = { ...preparerLancer(D, L, H), t: 0, chocs: [], tr: -1 };
  m.charge = 0;
  de.plein = false;
  return true;
}

// dt : temps réel (le dé ne ralentit pas, le monde si : renvoie le facteur)
export function majDe(m, de, D, dt) {
  de.refus = Math.max(0, de.refus - dt);
  if (!de.destin && !de.plein && m.charge >= D.charge) {
    de.plein = true;
    m.evenements.push({ type: 'dePret' });
  }
  const l = de.lancer;
  if (l) {
    const avant = l.t;
    l.t += dt;
    if (l.tr < 0) {
      // Les rebonds passés pendant cette image
      const i0 = Math.floor(avant / PAS);
      const i1 = Math.min(l.images.length - 1, Math.floor(l.t / PAS));
      for (let i = i0 + 1; i <= i1; i++) {
        const im = l.images[i];
        if (im.choc > 0.12) {
          l.chocs.push(im);
          m.evenements.push({ type: 'deChoc', force: im.choc });
          m.secousse = Math.max(m.secousse, im.choc * 1.5);
        }
      }
      if (l.t >= l.duree) {
        l.tr = 0;
        de.derniere = l.face;
        if (de.destin) m.evenements.push({ type: 'destinResultat', face: l.face, genre: l.genre });
        else if (m.distant) m.distant(l.face); // (en ligne, chez un invité : c'est l'hôte qui l'applique)
        else appliquer(m, D.faces[l.face - 1], l.face);
        m.evenements.push({ type: 'deResultat', face: l.face });
        m.secousse = Math.max(m.secousse, 2);
      }
    } else {
      l.tr += dt;
      if (l.tr >= D.fin) de.lancer = null;
    }
  }
  // Ralenti : tout le temps du roulement, et un peu après le résultat
  const veut = l && (l.tr < 0 || l.tr < D.finRalenti) ? 1 : 0;
  de.ralenti += (veut - de.ralenti) * (1 - Math.exp(-(veut ? 14 : 6) * dt));
  return 1 - de.ralenti * (1 - D.ralenti);
}

// Le résultat `face` du dé de chance d'un joueur (en ligne : celui d'un invité, chez l'hôte)
export const appliquerFace = (m, D, face) => appliquer(m, D.faces[face - 1], face);

function appliquer(m, F, face) {
  const a = m.arme;
  const A = statsArme(m, a.choix);
  if (F.vider) {
    // Chargeur jeté : la recharge démarre tout de suite
    a.chargeurs[a.choix] = 0;
    a.recharge = a.rechargeTotale = A.recharge;
    a.etat = 'recharge';
    a.tEtat = 0;
    m.evenements.push({ type: 'recharge' });
  }
  if (F.remplir) {
    a.chargeurs[a.choix] = A.chargeur;
    a.recharge = 0;
    a.etat = 'repos';
  }
  m.chance = F.duree ? { ...F, face, t: F.duree } : null;
}

// Multiplicateurs de l'effet en cours (1 sans effet)
export function bonusChance(m) {
  const c = m.chance;
  return { vitesse: c?.vitesse ?? 1, cadence: c?.cadence ?? 1, degats: c?.degats ?? 1, recharge: c?.recharge ?? 1, infini: !!c?.infini };
}
