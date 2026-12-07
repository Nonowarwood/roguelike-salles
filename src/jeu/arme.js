// Les armes du héros (CONFIG.armes) : celle en main tourne autour de la main
// pour viser le curseur, tire au clic (plus vite en cliquant qu'en gardant le
// bouton, sauf pour les armes automatiques), se recharge seule quand le
// chargeur est vide (ou avec R). Chaque arme garde son chargeur.
//
// Pendant une roulade l'arme se range (elle rétrécit vite et s'efface), puis
// ressort à l'atterrissage avec un petit rebond ; même chose quand on change
// d'arme. `visible` va de 0 (rangée) à 1 (en main). La recharge continue
// pendant la roulade, mais pas après un changement d'arme.
//
// On ne porte que les armes rangées dans la mallette (jeu/mallette.js) :
// touches 1 à 9 et molette suivent leur ordre dans la mallette.

import { particule, douille, nouvelId, impact } from './particules.js';
import { bonusChance } from './de.js';
import { armesDe, statsArme, accessoiresArme } from './mallette.js';
import { modsTir } from './atouts.js';

export function creerArme(armes) {
  return {
    choix: 0,
    chargeurs: armes.map((A) => A.chargeur),
    attente: 0,
    attenteMaintenu: 0,
    tampon: 0,
    recharge: 0, // secondes restantes de recharge (0 = prêt)
    etat: 'repos', // repos | tir | recharge
    tEtat: 0,
    recul: 0,
    angle: 0,
    retourne: false,
    visible: 1,
    calme: 0, // secondes sans bouger, tirer ni recharger (pour l'idle)
    sortie: 1, // 0 → 1 pendant que l'arme ressort (pour le rebond)
    pivot: { x: 0, y: 0 },
    bouche: { x: 0, y: 0 },
  };
}

// (avec ses accessoires montés : cf. statsArme)
export const armeEnMain = (m) => statsArme(m, m.arme.choix);

// Point (px, py) de la case de l'arme, placé dans le monde.
// (pièces-arme.js : la longueur dont le silencieux dépasse du canon, en px de la planche)
const ALLONGE_SILENCIEUX = 6;

export function pointArme(A, a, px, py) {
  const k = A.taille ?? 1; // l'arme est réduite autour de la poignée
  const lx = (px - A.pivot[0]) * k - a.recul;
  const ly = (py - A.pivot[1]) * k * (a.retourne ? -1 : 1);
  const c = Math.cos(a.angle);
  const s = Math.sin(a.angle);
  return { x: a.pivot.x + lx * c - ly * s, y: a.pivot.y + lx * s + ly * c };
}

function lancerRecharge(m, a) {
  const A = armeEnMain(m);
  if (a.recharge > 0 || a.chargeurs[a.choix] >= A.chargeur) return;
  a.recharge = a.rechargeTotale = A.recharge * bonusChance(m).recharge;
  a.etat = 'recharge';
  a.tEtat = 0;
  m.evenements.push({ type: 'recharge' });
}

// Prend en main l'arme `choix` (numéro dans CONFIG.armes)
export function changerArme(m, a, choix) {
  if (choix == null || choix === a.choix) return;
  a.choix = choix;
  a.recharge = 0;
  a.etat = 'repos';
  a.tEtat = 0;
  a.recul = 0;
  a.visible = 0; // la nouvelle arme sort en douceur
  a.sortie = 0;
  m.evenements.push({ type: 'changeArme' });
}

// c : { cx, cy (viseur), tirAppui, tirMaintenu, recharger, arme (numéro), armeSuivante (+1/−1) }
export function majArme(m, a, j, dt, c) {
  const portees = armesDe(m);
  if (m.essai != null && !portees.includes(m.essai)) portees.push(m.essai); // arme d'un présentoir (planque)
  if (portees.length && !portees.includes(a.choix)) changerArme(m, a, portees[0]); // rangée hors de la mallette
  if (c.arme >= 0 && c.arme < portees.length) changerArme(m, a, portees[c.arme]);
  if (c.armeSuivante && portees.length) {
    const n = portees.length;
    const k = portees.indexOf(a.choix);
    changerArme(m, a, portees[(((k < 0 ? 0 : k + c.armeSuivante) % n) + n) % n]);
  }
  const A = armeEnMain(m);
  // (grand chargeur retiré : les balles en trop s'en vont avec lui)
  if (a.chargeurs[a.choix] > A.chargeur) a.chargeurs[a.choix] = A.chargeur;
  const G = m.cfg.maniement;
  const cote = Math.cos(j.visee) >= 0 ? 1 : -1;
  a.retourne = cote < 0;
  a.pivot.x = j.x + cote * G.main[0];
  a.pivot.y = j.y + G.main[1] - j.z;
  a.angle = Math.atan2(c.cy - a.pivot.y, c.cx - a.pivot.x);
  // (un silencieux prolonge le canon : la balle part de son bout)
  const allonge = G.piecesEnMain && accessoiresArme(m, a.choix).bouche === 'silencieux' ? ALLONGE_SILENCIEUX / (A.taille ?? 1) : 0;
  a.bouche = pointArme(A, a, A.bouche[0] + allonge, A.bouche[1]);

  // Rangée pendant la roulade, en main sinon
  if (j.roulade) {
    a.visible = Math.max(0, a.visible - dt / G.ranger);
    a.sortie = 0;
  } else {
    a.visible = Math.min(1, a.visible + dt / G.sortir);
    a.sortie = a.visible;
  }

  a.attente -= dt;
  a.attenteMaintenu -= dt;
  a.tampon = Math.max(0, a.tampon - dt);
  a.recul = Math.max(0, a.recul - dt * 25);
  a.calme = j.bouge || j.roulade || a.etat !== 'repos' || a.recharge > 0 || a.visible < 1 || c.tirMaintenu ? 0 : a.calme + dt;
  a.tEtat += dt;
  if (a.etat === 'tir' && (!A.images?.tir || a.tEtat * A.images.tir[2] >= A.images.tir[1])) a.etat = 'repos';

  if (a.recharge > 0) {
    a.recharge -= dt;
    if (a.recharge <= 0) {
      a.recharge = 0;
      a.chargeurs[a.choix] = A.chargeur;
      a.etat = 'repos';
      m.evenements.push({ type: 'pret' });
    }
  }
  if (c.recharger) lancerRecharge(m, a);
  if (c.tirAppui) a.tampon = 0.1;
  if (j.roulade || a.visible < 0.6) return; // pas de tir arme rangée

  const veut = (a.tampon > 0 || c.tirMaintenu) && a.attente <= 0 && (a.tampon > 0 || a.attenteMaintenu <= 0);
  if (!veut || a.recharge > 0) return;
  a.tampon = 0;
  if (a.chargeurs[a.choix] <= 0) {
    m.evenements.push({ type: 'vide' });
    lancerRecharge(m, a);
    return;
  }
  tirer(m, a, A, j, c);
}

// Genre de tir d'une arme (rendu/tirs.js : la balle, l'éclair, les impacts) :
// d'après son bruit (plasma, mousse, chevrotine, lourd, sourd), sinon sa famille
const GENRES = { plasma: 'plasma', mousse: 'mousse', chevrotine: 'plomb', lourd: 'lourd', sourd: 'sourd' };
export const genreTir = (A) => GENRES[A.son] ?? (A.famille === 'fusil' ? 'fusil' : 'pistolet');

function tirer(m, a, A, j, c) {
  const genre = genreTir(A);
  const b = a.bouche;
  // La balle part de la bouche vers le viseur (le canon est un peu au-dessus
  // de la main : sans ça, elle passerait à côté) ; viseur trop près : droit devant.
  const loin = Math.hypot(c.cx - a.pivot.x, c.cy - a.pivot.y) > 40;
  const vise = loin ? Math.atan2(c.cy - b.y, c.cx - b.x) : a.angle;
  // Fusil à pompe : `plombs` balles d'un coup, en éventail, vitesses un peu différentes.
  const plombs = A.plombs ?? 1;
  const B = bonusChance(m);
  // Atouts (jeu/atouts.js) : dernière balle, critique ; rebonds, perce, froid
  const T = modsTir(m, !B.infini && a.chargeurs[a.choix] === 1);
  let angle = vise;
  const dispersion = A.dispersion; // (accessoires compris, cf. armeEnMain)
  for (let i = 0; i < plombs; i++) {
    angle = vise + (Math.random() * 2 - 1) * dispersion;
    const v = A.vitesseBalle * (plombs > 1 ? 0.85 + Math.random() * 0.3 : 1);
    const crit = Math.random() < T.crit;
    const degats = Math.max(1, Math.round(A.degats * B.degats * T.degats * (crit ? m.cfg.atouts.critique : 1)));
    m.balles.push({ id: nouvelId(), x: b.x, y: b.y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, vitesse: v, portee: A.portee, parcouru: 0, degats, angle, teinte: A.balle ?? null, tireur: m.P?.id, crit: crit || T.degats > 1, rebonds: T.rebonds, perce: T.perce, froid: T.froid, touches: [], genre }); // (teinte : plasma, mousse… ; genre : rendu/tirs.js)
  }
  angle = vise;
  if (!B.infini) a.chargeurs[a.choix]--;
  a.attente = A.cadence * B.cadence;
  a.attenteMaintenu = A.maintenu * B.cadence;
  a.recul = A.recul;
  a.etat = 'tir';
  a.tEtat = 0;
  m.secousse = Math.max(m.secousse, A.secousse);
  // La caméra recule dans l'axe du tir (plus fort pour les grosses armes)
  const kick = Math.min(6, 1.2 + A.secousse * 0.8 + (plombs > 1 ? 1.5 : 0));
  m.coup.x -= Math.cos(angle) * kick;
  m.coup.y -= Math.sin(angle) * kick;
  m.evenements.push({ type: 'tir', son: A.son });
  m.eclairs.push({ x: b.x, y: b.y, angle, t: 0, genre, variante: Math.floor(Math.random() * 3) }); // (variante : l'éclair change d'un tir à l'autre)
  // Fumée à la bouche (pompe, lourd, silencieux), anneau de souffle (lourd)
  if (genre === 'plomb' || genre === 'lourd' || genre === 'sourd') impact(m, 'fumee', b.x + Math.cos(angle) * 4, b.y + Math.sin(angle) * 4, angle, { gros: genre !== 'sourd' });
  if (genre === 'lourd') impact(m, 'souffle', b.x + Math.cos(angle) * 3, b.y + Math.sin(angle) * 3, angle);
  for (let i = 0; i < 3; i++) {
    const a2 = angle + (Math.random() - 0.5) * 0.9;
    const v = 60 + Math.random() * 60;
    particule(m, { x: b.x, y: b.y, vx: Math.cos(a2) * v, vy: Math.sin(a2) * v, vie: 0.08 + Math.random() * 0.06, couleur: A.balle ? (Math.random() < 0.5 ? A.balle.eclat : A.balle.couleur) : Math.random() < 0.5 ? '#fff3b0' : '#ffb347', frein: 10 });
  }
  // Douille éjectée vers le haut et vers l'arrière de l'arme
  const cote = a.retourne ? -1 : 1;
  const ej = angle - (cote * Math.PI) / 2;
  const h = j.y - a.pivot.y;
  // (fusil à pompe : une cartouche rouge, plus lourde, éjectée plus loin)
  const pompe = genre === 'plomb';
  if (A.douille !== false) douille(m, a.pivot.x, j.y + 1, h, Math.cos(ej) * (pompe ? 45 : 35) - Math.cos(angle) * 25, Math.random() * 16 - 4, (pompe ? 110 : 90) + Math.random() * 50, pompe ? 'cartouche' : undefined);
  if (a.chargeurs[a.choix] === 0) lancerRecharge(m, a);
}
