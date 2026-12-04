// Le monde d'une salle : le héros, son arme, les mannequins, les balles et
// les petits effets. `evenements` : ce qui s'est passé pendant l'image (sons,
// secousses), vidé par main.js.

import { creerJoueur, majJoueur } from './joueur.js';
import { creerArme, majArme } from './arme.js';
import { majMannequin, toucherMannequin, mannequinTouchable } from './mannequin.js';
import { particule, majParticules } from './particules.js';
import { majEnnemis, majProjectiles, toucherEnnemi, ennemiTouchable } from './ennemis.js';
import { majSalle } from './etage.js';
import { entrerPlanque, majMeubles } from './planque.js';
import { murEn } from './forme.js';
import { boiteCarton, toucherCarton } from './carton.js';
import { creerMallette, armesDe } from './mallette.js';

// Une partie : le héros, dans la planque (jeu/planque.js), avant l'étage 1.
export function creerMonde(cfg) {
  const S = cfg.salle;
  const W = S.largeur * S.tuile;
  const H = S.hauteur * S.tuile;
  const joueur = creerJoueur(W / 2, Math.round(H * 0.72));
  joueur.pv = joueur.pvMax = cfg.vie.pv;
  joueur.blesse = 0;
  const m = {
    cfg,
    salle: { W, H },
    temps: 0,
    joueur,
    arme: creerArme(cfg.armes),
    mannequins: [], // cibles du stand de tir (planque)
    balles: [],
    douilles: [],
    particules: [],
    nombres: [],
    eclairs: [], // éclairs de bouche
    effets: [], // fumées et poussière animées
    evenements: [],
    ennemis: [],
    projectiles: [], // bulles des ennemis
    objets: [], // cœurs et jauges à ramasser
    banniere: null, // nom de la salle en arrivant
    perdu: null,
    sortie: null,
    secousse: 0,
    gel: 0, // hitstop : le monde se fige un instant (coup fatal, blessure)
    coup: { x: 0, y: 0 }, // recul de la caméra, dans l'axe du dernier tir
    ondes: [], // ondes de choc (morts d'ennemis) : { x, y, t, r, couleur }
    chance: null, // effet du dé en cours (jeu/de.js)
    charge: 0, // jauge du dé : dégâts infligés depuis le dernier lancer
    recoil: null,
    mallette: creerMallette(cfg), // l'inventaire (jeu/mallette.js)
    armesVues: new Set(), // armes déjà posées dans un trésor de la partie
    aPortee: null, // objet au sol qu'on peut prendre (arme, soin)
    interactif: null, // meuble à portée (trappe, soin, présentoir : jeu/planque.js)
    essai: null, // arme d'un présentoir, en main pour l'essayer
    descente: null, // le héros descend par la trappe
    chute: null, // il tombe du plafond en arrivant
  };
  m.arme.choix = armesDe(m)[0] ?? 0;
  entrerPlanque(m);
  return m;
}

// c : commandes de l'image (voir main.js)
export function majMonde(m, dt, c) {
  m.temps += dt;
  m.secousse = Math.max(0, m.secousse - dt * 14);
  const kc = Math.exp(-16 * dt);
  m.coup.x *= kc;
  m.coup.y *= kc;
  for (const o of m.ondes) o.t += dt;
  m.ondes = m.ondes.filter((o) => o.t < 0.3);
  // Hitstop : tout se fige quelques images (le coup se sent)
  if (m.gel > 0) {
    m.gel -= dt;
    return;
  }
  m.joueur.blesse = Math.max(0, m.joueur.blesse - dt);
  if (m.perdu) m.perdu.t += dt;
  // Perdu, descente par la trappe, chute en arrivant : le héros ne répond plus
  const fige = m.perdu || m.descente || m.chute;
  majJoueur(m, m.joueur, dt, fige ? { ...c, dx: 0, dy: 0, roulade: false } : c);
  majArme(m, m.arme, m.joueur, dt, fige ? { ...c, tirAppui: false, tirMaintenu: false, recharger: false } : c);
  majEnnemis(m, dt);
  majProjectiles(m, dt);
  majSalle(m, dt);
  majMeubles(m, dt);
  for (const mq of m.mannequins) majMannequin(m, mq, dt);
  majBalles(m, dt);
  majChance(m, dt);
  majParticules(m, dt);
  for (const e of m.eclairs) e.t += dt;
  m.eclairs = m.eclairs.filter((e) => e.t < 0.05);
}

// Effet du dé : il s'use, et de petites étincelles de sa couleur montent du héros.
function majChance(m, dt) {
  const c = m.chance;
  if (!c) return;
  c.t -= dt;
  if (c.t <= 0) {
    m.chance = null;
    return;
  }
  c.etincelle = (c.etincelle ?? 0) - dt;
  if (c.etincelle <= 0) {
    c.etincelle = c.face === 6 ? 0.04 : 0.08;
    const j = m.joueur;
    particule(m, { x: j.x + (Math.random() - 0.5) * 14, y: j.y - j.z - Math.random() * 22, vx: (Math.random() - 0.5) * 8, vy: -18 - Math.random() * 14, vie: 0.45 + Math.random() * 0.3, couleur: Math.random() < 0.7 ? c.couleur : '#ffffff', frein: 1 });
  }
}

function majBalles(m, dt) {
  const { W, H } = m.salle;
  const B = m.cfg.mannequin.corps;
  const haut = -m.cfg.salle.face * 0.5; // les balles s'enfoncent un peu dans la face du mur du haut
  const PAS = 3;
  for (const b of m.balles) {
    for (let k = 0; k < PAS && !b.fini; k++) {
      b.x += (b.vx * dt) / PAS;
      b.y += (b.vy * dt) / PAS;
      b.parcouru += (b.vitesse * dt) / PAS;
      for (const mq of m.mannequins) {
        if (!mannequinTouchable(mq)) continue;
        const x0 = mq.x + B[0];
        const y0 = mq.y + B[1];
        if (b.x >= x0 && b.x < x0 + B[2] && b.y >= y0 && b.y < y0 + B[3]) {
          toucherMannequin(m, mq, b.degats, b.vx);
          b.fini = true;
          break;
        }
      }
      if (b.fini) break;
      // Cartons (salles au trésor, salle dorée)
      for (const K of m.salle.descr?.meubles ?? []) {
        if (K.sorte !== 'carton' || K.etat !== 'ferme') continue;
        const [x0, y0, x1, y1] = boiteCarton(K);
        if (b.x >= x0 && b.x < x1 && b.y >= y0 && b.y < y1) {
          toucherCarton(m, K, b.degats, b.vx);
          b.fini = true;
          break;
        }
      }
      if (b.fini) break;
      for (const e of m.ennemis) {
        if (!ennemiTouchable(e)) continue;
        const C = m.cfg.ennemis[e.sorte].corps;
        if (b.x >= e.x + C[0] && b.x < e.x + C[0] + C[2] && b.y >= e.y + C[1] && b.y < e.y + C[1] + C[3]) {
          toucherEnnemi(m, e, b.degats, b.vx, b.vy);
          b.fini = true;
          break;
        }
      }
      if (b.fini) break;
      // Murs de la salle : l'ombre de la balle (8 px plus bas) les touche
      const dedans = b.x >= 0 && b.x < W && b.y + 8 >= 0 && b.y + 8 < H;
      if (b.x < 0 || b.x > W || b.y < haut || b.y > H || (dedans && murEn(m, b.x, b.y + 8))) {
        b.fini = true;
        m.evenements.push({ type: 'mur' });
        etincelles(m, Math.max(0, Math.min(W, b.x)), Math.max(haut, Math.min(H, b.y)), b.angle + Math.PI, ['#ffffff', '#d8d0e0', '#9a90a8']);
      } else if (b.parcouru > b.portee) {
        b.fini = true;
        etincelles(m, b.x, b.y, b.angle + Math.PI, ['#fff3b0', '#c9b48a'], 2);
      }
    }
  }
  m.balles = m.balles.filter((b) => !b.fini);
}

function etincelles(m, x, y, angle, couleurs, n = 5) {
  for (let i = 0; i < n; i++) {
    const a = angle + (Math.random() - 0.5) * 2;
    const v = 50 + Math.random() * 70;
    particule(m, { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vie: 0.12 + Math.random() * 0.12, couleur: couleurs[i % couleurs.length], frein: 6 });
  }
}
