// Les joueurs d'une partie (1 à 4, en ligne : reseau/). Chacun a son héros,
// son arme, sa mallette, sa jauge et son effet du dé, l'objet et le meuble à
// sa portée, sa descente par la trappe et sa chute en arrivant.
//
// Le reste du jeu a été écrit pour un seul héros : il lit m.joueur, m.arme,
// m.mallette, m.charge… Plutôt que de tout réécrire, le monde pointe sur un
// joueur à la fois : contexte(m, P) range les valeurs du joueur courant dans
// sa fiche et sort celles de P. Le jeu passe d'un joueur à l'autre pour ce
// qui les concerne chacun (déplacement, tir, ramassage…), et les ennemis
// visent le joueur debout le plus proche (ennemis.js).
//
// À 0 de vie, un joueur tombe à terre (P.aTerre) : il ne fait plus rien, les
// ennemis l'ignorent ; un coéquipier debout qui reste près de lui le relève
// (CONFIG.coop.releve). La partie est perdue quand tous sont à terre.

import { creerJoueur } from './joueur.js';
import { creerArme } from './arme.js';
import { creerMallette, armesDe } from './mallette.js';
import { particule, nombre } from './particules.js';
import { causeDe } from './bilan.js';

// Valeurs propres à chaque joueur que le jeu lit directement sur le monde
const CHAMPS = ['charge', 'chance', 'essai', 'aPortee', 'interactif', 'descente', 'chute'];

export function creerFiche(cfg, id, nom, x, y) {
  const joueur = creerJoueur(x, y);
  joueur.pv = joueur.pvMax = cfg.vie.pv;
  joueur.blesse = 0;
  const P = { id, nom, couleur: cfg.coop.couleurs[id % cfg.coop.couleurs.length], joueur, arme: creerArme(cfg.armes), mallette: creerMallette(cfg), aTerre: null };
  for (const k of CHAMPS) P[k] = null;
  P.charge = 0;
  return P;
}

// Le monde pointe désormais sur le joueur P
export function contexte(m, P) {
  if (m.P === P) return;
  const A = m.P;
  if (A) for (const k of CHAMPS) A[k] = m[k];
  m.P = P;
  m.joueur = P.joueur;
  m.arme = P.arme;
  m.mallette = P.mallette;
  for (const k of CHAMPS) m[k] = P[k];
}

// Range les valeurs du joueur courant dans sa fiche (avant d'envoyer le monde)
export function rangerContexte(m) {
  if (m.P) for (const k of CHAMPS) m.P[k] = m[k];
}

// f(P) pour chaque joueur, le monde pointant sur lui ; revient au joueur d'avant
export function pourChaque(m, f, liste = m.joueurs) {
  const avant = m.P;
  for (const P of liste) {
    contexte(m, P);
    f(P);
  }
  if (avant) contexte(m, avant);
}

export const debout = (P) => !P.aTerre;

// Valeur `k` (un des CHAMPS) du joueur P, qu'il soit le joueur courant ou non
export const champ = (m, P, k) => (m.P === P ? m[k] : P[k]);

// Le joueur debout le plus proche de (x, y), ou null
export function plusProche(m, x, y) {
  let meilleur = null;
  let dm = Infinity;
  for (const P of m.joueurs) {
    if (P.aTerre) continue;
    const d = Math.hypot(P.joueur.x - x, P.joueur.y - y);
    if (d < dm) {
      dm = d;
      meilleur = P;
    }
  }
  return meilleur;
}

// Ajoute un joueur (en ligne) : il arrive près du premier
export function ajouterJoueur(m, id, nom) {
  const ref = m.joueurs[0].joueur;
  const P = creerFiche(m.cfg, id, nom, ref.x + 18 * (m.joueurs.length % 2 ? 1 : -1), ref.y + 6);
  P.arme.choix = armesDe({ mallette: P.mallette })[0] ?? 0;
  m.joueurs.push(P);
  return P;
}

export function retirerJoueur(m, id) {
  const P = m.joueurs.find((Q) => Q.id === id);
  if (!P || P === m.joueurs[0]) return;
  if (m.P === P) contexte(m, m.joueurs[0]);
  m.joueurs = m.joueurs.filter((Q) => Q !== P);
}

// Le joueur courant vient de tomber à 0 : à terre (partie perdue si plus
// personne n'est debout)
export function mettreATerre(m) {
  const P = m.P;
  P.aTerre = { t: 0, releve: 0 };
  P.joueur.roulade = null;
  if (m.joueurs.every((Q) => Q.aTerre)) {
    m.perdu = { t: 0 };
    if (m.stats) {
      m.stats.fin = m.temps; // (le chrono s'arrête : écran de fin, jeu/bilan.js)
      m.stats.cause = causeDe(m);
    }
    m.evenements.push({ type: 'perdu' });
  } else m.evenements.push({ type: 'aTerre' });
}

// Chaque image : un joueur à terre se relève quand un coéquipier debout
// reste assez longtemps près de lui
export function majATerre(m, dt) {
  const C = m.cfg.coop.releve;
  for (const P of m.joueurs) {
    const A = P.aTerre;
    if (!A) continue;
    A.t += dt;
    const j = P.joueur;
    const aide = m.joueurs.some((Q) => !Q.aTerre && Math.hypot(Q.joueur.x - j.x, Q.joueur.y - j.y) < C.distance);
    A.releve = aide ? A.releve + dt / C.duree : Math.max(0, A.releve - dt / C.duree);
    A.aide = aide;
    if (A.releve >= 1) {
      P.aTerre = null;
      j.pv = Math.min(j.pvMax, C.pv);
      j.blesse = m.cfg.vie.invincible * 2;
      nombre(m, j.x, j.y - 34, 'Relevé !', m.cfg.interface.vert);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        particule(m, { x: j.x, y: j.y - 8, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60 - 20, vie: 0.45, couleur: i % 2 ? m.cfg.interface.vert : '#ffffff', frein: 4 });
      }
      m.evenements.push({ type: 'ramasse' });
    }
  }
}
