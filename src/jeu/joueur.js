// Le héros : déplacement en 8 directions très réactif, roulade d'esquive
// (invincible au début, impossible à infléchir une fois lancée), orientation
// d'après le viseur (pas d'après la marche : on peut reculer en tirant).

import { reserve, puiser } from './munitions.js';
import { effet, particule } from './particules.js';
import { bonusChance } from './de.js';
import { glisser } from './forme.js';
import { niveauAtout } from './atouts.js';
import { statsArme } from './mallette.js';

export function creerJoueur(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    visee: 0, // angle du corps vers le viseur
    cote: 'face', // face | profil | dos : la ligne de la planche
    miroir: false, // profil tourné vers la gauche
    bouge: false,
    tAnim: 0,
    roulade: null, // { t, dx, dy } pendant une roulade
    recup: 0,
    tampon: 0,
    invincible: false,
    z: 0, // hauteur du saut de la roulade
    tour: 0, // rotation pendant la roulade (radians)
  };
}

// Côté montré pour un angle (dos, face ou profil) et miroir.
function orienter(j, angle, cones) {
  const versHaut = Math.abs(angle + Math.PI / 2);
  const versBas = Math.abs(angle - Math.PI / 2);
  if (versHaut < cones.dos) j.cote = 'dos';
  else if (versBas < cones.face) j.cote = 'face';
  else j.cote = 'profil';
  j.miroir = Math.cos(angle) < 0;
}

// c : { dx, dy, cx, cy (viseur dans le monde), roulade (appui) }
export function majJoueur(m, j, dt, c) {
  const C = m.cfg.joueur;
  const R = C.roulade;
  j.recup = Math.max(0, j.recup - dt);
  if (j.rouladeArmee > 0) j.rouladeArmee = Math.max(0, j.rouladeArmee - dt);
  j.tampon = Math.max(0, j.tampon - dt);
  // Seringue : la marche accélérée, le temps qu'elle dure
  if (j.piqure && (j.piqure.t -= dt) <= 0) j.piqure = null;
  if (c.roulade) j.tampon = R.tampon;

  let mx = c.dx;
  let my = c.dy;
  const n = Math.hypot(mx, my);
  if (n) {
    mx /= n;
    my /= n;
  }
  // Visée depuis le milieu du corps
  j.visee = Math.atan2(c.cy - (j.y - 11), c.cx - j.x);

  if (!j.roulade && j.tampon > 0 && j.recup <= 0) {
    const dx = n ? mx : Math.cos(j.visee);
    const dy = n ? my : Math.sin(j.visee);
    j.roulade = { t: 0, dx, dy };
    j.tampon = 0;
    m.evenements.push({ type: 'roulade' });
    // Roulade armée (atout) : l'arme en main se recharge d'un coup, au plus
    // une fois toutes les `attente` s (j.rouladeArmee : le temps qui reste)
    const a = m.arme;
    if (niveauAtout(m, 'roulade') && a && m.essai == null && !(j.rouladeArmee > 0)) {
      const A = statsArme(m, a.choix);
      if (a.chargeurs[a.choix] < A.chargeur && reserve(m, a.choix) > 0) {
        a.chargeurs[a.choix] += puiser(m, a.choix, A.chargeur - a.chargeurs[a.choix]); // (la réserve paie : CONFIG.munitions)
        a.recharge = 0;
        a.etat = 'repos';
        j.rouladeArmee = m.cfg.atouts.liste.roulade.attente ?? 0;
        m.evenements.push({ type: 'pret' });
      }
    }
    // Fumée d'élan laissée derrière (petite bouffée pour une roulade verticale)
    const P = m.cfg.poussiere;
    if (Math.abs(dx) > 0.35) effet(m, P.depart, j.x, j.y, -Math.sign(dx));
    else effet(m, P.departVertical, j.x, j.y, 0);
  }

  if (j.roulade) {
    const r = j.roulade;
    r.t += dt;
    const u = Math.min(1, r.t / R.duree);
    // Vitesse presque constante puis freinage à la fin : v ∝ 1 − uⁿ
    // (n = R.freinage ; plus n est grand, plus le freinage est tardif).
    // ∫(1 − uⁿ) = n / (n + 1), d'où le facteur.
    const n = R.freinage ?? 2;
    const v = (((n + 1) / n) * R.distance * (1 - Math.pow(u, n))) / R.duree;
    j.vx = r.dx * v;
    j.vy = r.dy * v;
    j.z = R.hauteur * Math.sin(Math.PI * Math.min(1, u * 1.15));
    j.tour = u * Math.PI * 2 * (r.dx < 0 ? -1 : 1);
    j.invincible = r.t < R.invincible;
    orienter(j, Math.atan2(r.dy, r.dx), C.cones);
    if (u >= 1) {
      j.roulade = null;
      j.recup = R.recuperation;
      j.z = 0;
      j.tour = 0;
      j.invincible = false;
      j.vx *= 0.3;
      j.vy *= 0.3;
      m.evenements.push({ type: 'atterrit' });
      // Poussière soulevée en freinant, projetée vers l'avant
      effet(m, m.cfg.poussiere.atterrissage, j.x, j.y, Math.abs(r.dx) > 0.2 ? Math.sign(r.dx) : Math.random() < 0.5 ? -1 : 1);
    }
  } else {
    const k = 1 - Math.exp(-C.reactivite * dt);
    const v = C.vitesse * bonusChance(m).vitesse * (j.piqure ? j.piqure.fois : 1);
    j.vx += (mx * v - j.vx) * k;
    j.vy += (my * v - j.vy) * k;
    if (!n && Math.hypot(j.vx, j.vy) < 2) j.vx = j.vy = 0;
    orienter(j, j.visee, C.cones);
  }

  deplacer(m, j, j.vx * dt, j.vy * dt);
  const avant = j.bouge;
  j.bouge = !j.roulade && n > 0;
  if (j.bouge !== avant) j.tAnim = 0;
  j.tAnim += dt;
  // Petites bouffées sous les pieds en marchant
  const Pp = m.cfg.poussiere;
  if (j.bouge && Pp.pas) {
    j.pas = (j.pas ?? Pp.pas * 0.5) - dt;
    if (j.pas <= 0) {
      j.pas += Pp.pas;
      j.pied = -(j.pied || 1);
      effet(m, 'pas', j.x + j.pied * 3 - mx * 4, j.y, -Math.sign(mx), Pp.opacitePas);
    }
  } else j.pas = Pp.pas * 0.5;
  // Sous seringue : une traînée verte derrière lui quand il marche
  if (j.piqure && j.bouge && Math.random() < dt * 22)
    particule(m, { x: j.x + (Math.random() - 0.5) * 8, y: j.y - 2 - Math.random() * 14, vx: -j.vx * 0.25, vy: -j.vy * 0.25 - 6, vie: 0.35, couleur: Math.random() < 0.5 ? '#7cf29a' : '#d8ffe0', frein: 3 });
}

// Avance d'un pas en glissant le long des murs et autour des obstacles ronds.
function deplacer(m, j, dx, dy) {
  const r = m.cfg.joueur.rayon;
  // Pixel par pixel, en glissant le long des murs (et par les portes ouvertes)
  glisser(m, j, dx, dy, r, 2);
  for (const o of m.mannequins) {
    const ex = j.x - o.x;
    const ey = j.y - o.y;
    const d = Math.hypot(ex, ey);
    const min = r + m.cfg.mannequin.rayon;
    if (d >= min) continue;
    const nx = d ? ex / d : 0;
    const ny = d ? ey / d : 1;
    j.x = o.x + nx * min;
    j.y = o.y + ny * min;
  }
}
