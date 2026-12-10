// La planque (CONFIG.planque) : la salle où commence la partie, hors de
// l'étage. On y essaie des armes sur le stand de tir, puis on
// descend par la trappe vers la 1re salle de l'étage (où le dé de destin
// fixe les portes, comme avant). La même trappe s'ouvre dans la salle du
// boss vaincu : on la prend quand on veut (après avoir ramassé, fouillé…).
//
// Les meubles d'une salle (salle.meubles, dessinés par rendu/planque.js) :
//  - trappe { x, y, ouverture, cible, apparition } : on descend ;
//  - comptoir { x, y, articles, i } : la boutique (CONFIG.boutique) ; à
//    portée, arme suivante / précédente (E / A en AZERTY) font défiler ses
//    articles, la touche d'action achète celui qu'on voit (avec la cagnotte,
//    m.argent : jeu/argent.js) et le pose au sol devant le comptoir ;
//  - presentoir { x, y, armes, i, ref } : une arme à essayer (m.essai), rendue
//    en partant (plus posé dans la planque : la boutique l'a remplacé) ;
//  - carton (jeu/carton.js) : un objet dedans, à crever ou à ouvrir ;
//  - decor { modele, x, y, lacet, bloc, corps } : un meuble du bureau
//    (casiers, étagère…), qui arrête le héros et les balles ;
//  - vestiaire { …decor } : le porte-manteau ; la touche d'action change la
//    tenue du héros (j.skin : rendu/skins.js) ;
//  - etabli { …decor, devant } : l'établi (CONFIG.etabli), dans la planque et
//    les salles de repos ; la touche d'action y monte d'un niveau l'arme en
//    main (avec la cagnotte). `devant` : 'haut' ou 'bas', le côté où l'on se tient ;
//  - machine { …decor } : la machine à sous (CONFIG.machine, jeu/machine.js) ;
//    la touche d'action mise et lance les rouleaux ;
//  - table : la table du croupier (CONFIG.salles.croupier, jeu/croupier.js) ;
//    on y choisit une carte (arme suivante / précédente), la touche d'action
//    la défausse et le croupier en distribue de nouvelles.
// Ceux qui ont un `bloc` [x0, y0, x1, y1] arrêtent le héros.
// Touche d'action : celle de la mallette (main.js), comme pour prendre un objet.
//
// m.descente : le héros descend par la trappe (le jeu ne répond plus) ;
// m.chute : il tombe du plafond en arrivant ; m.essai : l'arme essayée.
//
// La chambre de rêve (CONFIG.planque.piece, jeu/piece.js) remplace ce bureau
// quand ses images sont là (creerPiece) : mêmes meubles, mais invisibles
// (`cache` : la chambre cuite les montre déjà), chacun avec sa `place` [x, y,
// portée] où l'on se tient pour s'en servir. On sort par la porte (une
// trappe `porte`), la hi-fi est le jukebox, le rack le vestiaire, et
// l'ordinateur du bureau bas tient la boutique, l'établi, la machine et la
// table (`poste`, cachés : on s'en sert depuis l'ordinateur, jeu/ordi.js ;
// seul le premier, `actif`, est la place où l'on s'assoit).

import { creerEtage, entrerSalle } from './etage.js';
import { creerMasque } from './forme.js';
import { particule, effet, nombre } from './particules.js';
import { changerArme } from './arme.js';
import { majCarton, ouvrirCarton, majSauts, TAILLES, rayonCarton } from './carton.js';
import { pourChaque, champ, rangerContexte } from './joueurs.js';
import { statsArme } from './mallette.js';
import { nouvelleMachine, jouerMachine, majMachine } from './machine.js';
import { cartesEquipe, donneEnCours, echanger, nouvelleTable } from './croupier.js';
import { PIECE, avecPiece } from './piece.js';
import { PORTE } from './intro.js';

// Plan de la planque (salle de 480 × 320) : la trappe au centre sous le
// ventilateur, le stand de tir à gauche (ligne au sol, cibles) ; le mur du
// haut pour les services : à droite la boutique (le comptoir, son enseigne
// néon au-dessus : rendu/planque.js), sous la fenêtre de gauche l'établi et
// la sienne, le jukebox et le porte-manteau de part et d'autre de la porte ;
// le bas laissé libre, une pile de cartons dans son coin droit.
export const PLAN = {
  trappe: [240, 176],
  ligne: 100, // x de la ligne de tir
  cibles: [[40, 124], [40, 222]],
  comptoir: [402, 0], // (y = 0 : collé au mur du haut)
  enseigne: { x: 402, haut: 50, texte: 'BOUTIQUE' }, // au mur, `haut` px au-dessus du sol
  atelier: { x: 144, haut: 50, texte: 'ATELIER' }, // (celle de l'établi, pendue devant la fenêtre)
  plateau: 12, // px sous le haut de l'image du comptoir : son plateau (la caisse y est posée)
  echelle: 1.45, // taille des cartons des présentoirs (×)
  // Le bureau (rendu/bureau.js) : panneaux du mur du haut, de gauche à droite
  // (96 px chacun), avec leurs décorations [modèle, dx depuis le milieu du
  // panneau, hauteur du bas au-dessus du sol (px)]
  murs: {
    panneaux: [
      ['mur', [['cadre1', -28, 36], ['cadre4', -9, 45], ['cadre3', 10, 34], ['cadre2', 29, 42]]],
      ['murFenetre'],
      ['murPorte'],
      ['murFenetre'],
      ['mur'], // (l'enseigne de la boutique)
    ],
  },
  // Meubles posés au sol : [modèle, x, y (milieu de la base), lacet] ;
  // y = 0 : collé au mur du haut, y = -1 : au mur du bas. « carton » : un
  // carton du jeu (le même que ceux des trésors, jeu/carton.js), son numéro
  // de modèle en 5e. Ceux de la boutique (BOUTIQUE) viennent de
  // rendu/meubles-boutique.js.
  meubles: [
    // (le mur du haut : les services, de part et d'autre de la porte)
    ['casiers', 48, 0, 0],
    ['etabli', 144, 0, 0], // (l'établi, sous la fenêtre de gauche, son enseigne au-dessus : jeu/planque.js, ameliorer)
    ['jukebox', 204, 0, 0],
    ['portemanteau', 278, 14, 0], // (le vestiaire : on y change de tenue)
    ['machine', 330, 0, 0], // (la machine à sous, à côté de la boutique : jeu/machine.js)
    ['etagere', 454, 0, 0],
    // (le long du mur du bas, après le stand de tir : une rangée de cartons,
    // certains les uns sur les autres ; 6e : posé sur un autre, à tant de px
    // du sol)
    ['carton', 150, -1, 0.1, 1],
    ['carton', 151, -1, -0.4, 0, 10],
    ['carton', 176, -1, -0.25, 3],
    ['carton', 206, -1, 0.05, 6],
    ['carton', 207, -1, 0.45, 2, 15],
    ['carton', 236, -1, 0.3, 7],
    ['carton', 262, -1, -0.15, 0],
    ['carton', 300, -1, 0.2, 2],
    ['carton', 301, -1, -0.3, 3, 10],
    ['carton', 302, -1, 0.55, 0, 17],
    ['carton', 330, -1, -0.1, 1],
    ['carton', 353, -1, 0.25, 6],
    ['carton', 370, -1, -0.2, 4],
    // (et le coin du bas à droite : une grosse pile)
    ['carton', 456, 308, 0.15, 6],
    ['carton', 457, 308, 0.5, 1, 15],
    ['carton', 430, 309, -0.2, 2],
    ['carton', 431, 309, 0.35, 0, 10],
    ['carton', 461, 282, -0.1, 3],
    ['carton', 461, 282, 0.6, 7, 7],
    ['carton', 470, 258, 0.2, 4],
    ['carton', 404, 311, 0.4, 1],
    ['carton', 434, 286, -0.45, 0],
    ['carton', 410, 290, 0.25, 2],
    ['carton', 411, 290, -0.3, 3, 10],
    ['carton', 384, 309, -0.15, 7],
    ['carton', 466, 236, -0.2, 0],
    ['carton', 444, 262, 0.3, 1],
  ],
  // Le ventilateur de plafond (rendu/planque.js) : [x, y] de son point au
  // sol (il pend `hauteur` px au-dessus), et sa lampe, la lumière de la
  // pièce : au-dessus de la trappe
  ventilateur: { x: 240, y: 176, hauteur: 46, tours: 0.9 },
};

// Taille des meubles du bureau, en blocs de 16 px [largeur x, hauteur y,
// profondeur z] (public/sprites/bureau/bureau.json, scripts/extraire-bureau.py)
export const TAILLES_BUREAU = {
  casiers: [2.658, 2.6404, 0.9567],
  casiersEmpiles: [1.8408, 2.6404, 1.0084],
  etagere: [3.0, 3.0, 0.5357],
  etabli: [3.458, 1.7, 1.404],
  portemanteau: [1.003, 2.9623, 1.003],
  // (boutique.json, scripts/extraire-boutique.py)
  comptoir: [3.184, 2.8, 1.275],
  caisse: [1.109, 1.1, 1.184],
  machineASous: [1.4, 2.6, 1.581],
  fauteuil: [1.62, 1.5, 2.059],
  jukebox: [1.323, 2.5, 0.902],
  arcade: [1.363, 2.8, 1.206],
  aquarium: [1.846, 1.9, 1.176],
  liasses: [0.984, 0.7, 0.618],
};
// Les meubles qui viennent du pack de la boutique (pas du bureau)
export const BOUTIQUE = new Set(['comptoir', 'caisse', 'machineASous', 'fauteuil', 'jukebox', 'arcade', 'aquarium', 'liasses', 'etabli']);
const SOL3D = 0.745; // profondeur au sol → px à l'écran (rendu/modele3d.js)
const HAUT3D = 0.67; // hauteur → px à l'écran

// Un meuble du bureau : `bloc` arrête le héros (sa base), `corps` arrête les
// balles (tout ce qu'on voit de lui, hauteur comprise)
export function nouveauDecor(modele, x, y, lacet = 0, carton = 0) {
  const [l, h, p] = modele === 'carton' ? TAILLES[carton] : TAILLES_BUREAU[modele];
  const demiL = (l * 16) / 2;
  const demiP = (p * 16 * SOL3D) / 2;
  if (y === 0) y = Math.ceil(demiP) + 1; // collé au mur du haut
  if (y === -1) y = 320 - Math.ceil(demiP) - 1; // collé au mur du bas (planque : 320 px de haut)
  const fin = modele === 'portemanteau' ? 0.3 : 1; // (un pied fin : on passe presque autour)
  return {
    sorte: 'decor',
    modele,
    carton,
    x,
    y,
    lacet,
    bloc: [x - demiL * fin, y - demiP * fin, x + demiL * fin, y + demiP * fin],
    corps: [x - demiL * fin, y - demiP - h * 16 * HAUT3D, x + demiL * fin, y + demiP],
  };
}

// L'établi : un meuble du bureau dont on se sert (devant : où se tenir)
export function nouvelEtabli(x, y, lacet, devant) {
  return { ...nouveauDecor('etabli', x, y, lacet), sorte: 'etabli', devant, t: 0, refus: 0, change: 0 };
}

export const nouvelleTrappe = (x, y, apparait = false) => ({ sorte: 'trappe', x, y, ouverture: 0, cible: 0, apparition: apparait ? 0 : 1 });

// Le stock de la boutique pour la planque d'avant l'étage `numero`
// (CONFIG.boutique) : des armes que personne n'a encore dans sa mallette, de
// rang 1 à étage + 1, des soins au hasard, une extension (si la mallette
// peut encore grandir) et un cœur max. Chaque article : { sorte, ref, prix, vendu }
function stockBoutique(m, numero) {
  const cfg = m.cfg;
  const B = cfg.boutique;
  const melanger = (l) => l.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
  const portees = new Set(m.joueurs.flatMap((P) => P.mallette.objets.filter((o) => o.sorte === 'arme').map((o) => o.ref)));
  const armes = melanger(cfg.armes.map((A, i) => i).filter((i) => !portees.has(i) && cfg.armes[i].rang >= 1 && cfg.armes[i].rang <= numero + 1));
  const articles = armes.slice(0, B.armes).map((ref) => ({ sorte: 'arme', ref, prix: B.prix.arme[Math.min(B.prix.arme.length - 1, cfg.armes[ref].rang)] }));
  const soins = Object.keys(B.prix.soin);
  for (let k = 0; k < B.soins; k++) {
    const ref = soins[Math.floor(Math.random() * soins.length)];
    articles.push({ sorte: 'soin', ref, prix: B.prix.soin[ref] });
  }
  const [ml, mh] = cfg.mallette.max;
  if (m.joueurs.some((P) => P.mallette.l < ml || P.mallette.h < mh)) articles.push({ sorte: 'extension', ref: null, prix: B.prix.extension });
  articles.push({ sorte: 'coeurMax', ref: null, prix: B.prix.coeurMax });
  // Munitions (CONFIG.munitions) : une caisse pleine, une demi-caisse
  articles.push({ sorte: 'munitions', ref: null, prix: B.prix.munitions }); // (pour l'arme en main : jeu/munitions.js)
  articles.push({ sorte: 'munitionsDemi', ref: null, prix: B.prix.munitionsDemi });
  return articles.map((a) => ({ ...a, vendu: false }));
}

// Un meuble posé sur un autre, à z px du sol : dessiné plus haut, devant
// celui du dessous, et les balles le touchent plus haut
function empile(M, z) {
  if (!z) return M;
  M.z = z;
  M.corps[1] -= z;
  return M;
}

// La planque d'avant l'étage `numero` (un « étage » d'une seule salle)
export function creerPlanque(m, numero) {
  const cfg = m.cfg;
  if (avecPiece(cfg)) return creerPiece(m, numero);
  Object.assign(PORTE, PORTE_BUREAU);
  const P = PLAN;
  const salle = { cle: 'planque', x: 0, y: 0, type: 'planque', distance: 0, portes: [], visitee: false, videe: true, objets: [] };
  salle.masque = creerMasque(cfg, 'carre', [], cfg.planque.taille); // (son plan est fait pour cette taille)
  salle.mannequins = P.cibles;
  salle.decor = { ligne: P.ligne };
  const meubles = [nouvelleTrappe(...P.trappe)];
  // La boutique : le comptoir (un meuble qui arrête le héros et les balles), son stock
  meubles.push({ ...nouveauDecor('comptoir', ...P.comptoir), sorte: 'comptoir', articles: stockBoutique(m, numero), i: 0, t: 0, change: 0, refus: 0 });
  for (const [modele, x, y, lacet, carton, z] of P.meubles) meubles.push(empile(modele === 'etabli' ? nouvelEtabli(x, y, lacet, y === -1 ? 'haut' : 'bas') : modele === 'machine' ? nouvelleMachine(x, y, lacet) : modele === 'jukebox' || modele === 'portemanteau' ? { ...nouveauDecor(modele, x, y, lacet), sorte: modele === 'jukebox' ? 'jukebox' : 'vestiaire' } : nouveauDecor(modele, x, y, lacet, carton), z));
  salle.meubles = meubles;
  // La jauge du dé est rendue telle quelle en partant (pas de dé chargé sur les cibles)
  rangerContexte(m);
  const charges = Object.fromEntries(m.joueurs.map((P) => [P.id, P.charge]));
  return { numero, planque: true, charges, salles: new Map([[salle.cle, salle]]), cle: salle.cle, genere: true, revele: true };
}

const PORTE_BUREAU = { ...PORTE }; // (la porte du bureau, jeu/intro.js)

// La planque dans la chambre de rêve (jeu/piece.js) : la salle a la taille
// de la chambre, ses obstacles sont ceux de la chambre (murEn) ; ses
// meubles, ceux dont on se sert, à la place qu'ils ont dans la chambre
// (piece.json). L'entrée en jeu (jeu/intro.js) passe par sa porte.
function creerPiece(m, numero) {
  const cfg = m.cfg;
  const T = cfg.salle.tuile;
  const salle = { cle: 'planque', x: 0, y: 0, type: 'planque', distance: 0, portes: [], visitee: false, videe: true, objets: [], piece: true };
  salle.masque = { ...creerMasque(cfg, 'carre', [], [Math.ceil(PIECE.W / T), Math.ceil(PIECE.H / T)]), piece: true };
  const Mb = PIECE.donnees.meubles;
  const milieu = (b) => (b[0] + b[2]) / 2;
  // (ce qu'on voit d'un meuble : du haut de son image au bas de son empreinte)
  const corps = (E) => [E.bloc[0], E.haut, E.bloc[2], E.bloc[3]];
  const meubles = [];
  // La porte : on sort par là ; le héros y paraît en début de partie
  const P = Mb.porte;
  PORTE.x = milieu(P.bloc);
  PORTE.seuil = P.bloc[3] - 2;
  meubles.push({ ...nouvelleTrappe(PORTE.x, P.bloc[3] + 6), porte: true, cache: true, haut: P.haut, place: [PORTE.x, P.bloc[3] + 12, 26] });
  // La hi-fi : le jukebox
  const J = Mb.hifi;
  meubles.push({ sorte: 'jukebox', x: milieu(J.bloc), y: J.bloc[3], bloc: J.bloc, corps: corps(J), haut: J.haut, cache: true, place: [milieu(J.bloc), J.bloc[3] + 10, 30] });
  // Le rack à vêtements : le vestiaire (contre le mur de gauche : on l'approche par la droite)
  const V = Mb.vestiaire;
  meubles.push({ sorte: 'vestiaire', x: milieu(V.bloc), y: V.bloc[3], bloc: V.bloc, corps: corps(V), haut: V.haut, cache: true, place: [V.bloc[2] + 8, V.bloc[3] + 4, 28] });
  // L'ordinateur du bureau bas : la boutique, l'établi, la machine à sous,
  // la table du croupier (CONFIG.planque.piece.poste)
  const B = Mb.bureau;
  const Q = cfg.planque.piece.poste;
  const x = milieu(B.bloc);
  const y = B.bloc[3];
  const poste = { x, y, bloc: B.bloc, corps: corps(B), haut: B.haut, cache: true, place: [x + Q.place[0], y + Q.place[1], Q.place[2]], depot: [x + Q.depot[0], y + Q.depot[1]], cartes: [x + Q.cartes[0], y + Q.cartes[1]], actif: false };
  meubles.push(
    { ...poste, sorte: 'comptoir', poste: 'boutique', actif: true, articles: stockBoutique(m, numero), i: 0, t: 0, change: 0, refus: 0 },
    { ...nouvelEtabli(x, y, 0, 'bas'), ...poste, poste: 'atelier' },
    { ...nouvelleMachine(x, y), ...poste, poste: 'machine' },
    { ...nouvelleTable(x, y), ...poste, poste: 'cartes' },
  );
  salle.meubles = meubles;
  rangerContexte(m);
  const charges = Object.fromEntries(m.joueurs.map((P) => [P.id, P.charge]));
  return { numero, planque: true, charges, salles: new Map([[salle.cle, salle]]), cle: salle.cle, genere: true, revele: true };
}

// Dans la chambre : tout le groupe devant la porte (elle se referme
// derrière lui s'il vient d'entrer : `ouverte`)
function arriverPiece(m, ouverte) {
  const T = m.salle.descr.meubles.find((K) => K.porte);
  if (!T) return;
  if (ouverte) {
    T.ouverture = 1;
    m.evenements.push({ type: 'porteFerme' });
  }
  const n = m.joueurs.length;
  m.joueurs.forEach((P, i) => {
    const j = P.joueur;
    j.x = T.x + (i - (n - 1) / 2) * 18;
    j.y = T.y + 44; // (hors de portée de la porte)
    j.z = 0;
  });
}

// Meubles qu'on fait défiler (arme suivante / précédente) : présentoir,
// comptoir, table du croupier (la carte à défausser)
export const defilant = (M) => M?.sorte === 'presentoir' || M?.sorte === 'comptoir' || M?.sorte === 'table';

// Présentoir, comptoir ou table à portée : passe à l'article (la carte)
// suivant (sens = 1) ou précédent (−1)
export function changerPresentoir(m, sens) {
  const M = m.interactif;
  if (!defilant(M) || !sens) return false;
  if (M.sorte === 'table' && donneEnCours(m, M)) return false;
  const liste = M.sorte === 'comptoir' ? M.articles : M.sorte === 'table' ? cartesEquipe(m) : M.armes;
  const n = liste.length;
  if (n < 2) return false;
  M.i = (((M.i + sens) % n) + n) % n;
  if (M.sorte === 'presentoir') M.ref = M.armes[M.i];
  M.change = sens; // petit glissement de l'article (rendu)
  return true;
}

// Achat de l'article du comptoir M : payé avec la cagnotte, il tombe au sol
// devant le comptoir (à ramasser comme un butin). Rend le son à jouer.
export function acheter(m, M) {
  const art = M.articles[M.i];
  if (!art || art.vendu) return 'vide';
  if (m.argent < art.prix) {
    M.refus = 1; // (le prix clignote en rouge, le comptoir tremble)
    nombre(m, M.x, M.corps[1] - 6, 'PAS ASSEZ', '#ff4d5e');
    return 'vide';
  }
  m.argent -= art.prix;
  art.vendu = true;
  nombre(m, M.x, M.corps[1] - 6, `-${art.prix} $`, '#3dff7f');
  const d = m.salle.descr;
  const x = (M.depot?.[0] ?? M.x) + (Math.random() - 0.5) * 16; // (la chambre : à côté du bureau)
  const y = M.depot?.[1] ?? M.bloc[3] + 16;
  const o = { sorte: art.sorte, ref: art.ref, dx: x - m.salle.W / 2, dy: y - m.salle.H / 2, t: Math.random() * 3, x, y };
  d.objets.push(o);
  m.objets = d.objets;
  for (let k = 0; k < 10; k++) {
    const a = Math.random() * Math.PI * 2;
    particule(m, { x, y: y - 4, vx: Math.cos(a) * 50, vy: Math.sin(a) * 50 - 20, vie: 0.4, couleur: k % 2 ? '#3dff7f' : '#ffffff', frein: 4 });
  }
  // On passe à l'article suivant encore en vente
  const n = M.articles.length;
  for (let k = 1; k < n; k++) {
    const i = (M.i + k) % n;
    if (!M.articles[i].vendu) {
      M.i = i;
      M.change = 1;
      break;
    }
  }
  return 'achat';
}

// Où se placer pour se servir d'un meuble, et à quelle distance
function prise(M) {
  if (M.place) return M.actif === false ? null : M.place; // (la chambre : creerPiece)
  if (M.sorte === 'trappe') return M.apparition >= 1 ? [M.x, M.y + 2, 30] : null;
  if (M.sorte === 'presentoir') return M.armes.length ? [M.x, M.y + 22, 30] : null;
  if (M.sorte === 'comptoir') return [M.x, M.bloc[3] + 12, 34];
  if (M.sorte === 'carton') {
    const r = rayonCarton(M);
    return M.etat === 'ferme' && !M.tirSeul && !(M.z > 0) ? [M.x, M.y + r * 0.5, r + 28] : null;
  }
  if (M.sorte === 'repos') return M.utilise ? null : [M.x, M.bloc[3] + 10, 34];
  if (M.sorte === 'etabli') return [M.x, M.devant === 'haut' ? M.bloc[1] - 10 : M.bloc[3] + 10, 40];
  if (M.sorte === 'jukebox') return [M.x, M.bloc[3] + 10, 30]; // (la musique : main.js, src/musique.js)
  if (M.sorte === 'vestiaire') return [M.x, M.bloc[3] + 8, 26];
  if (M.sorte === 'machine') return [M.x, M.bloc[3] + 9, 26];
  if (M.sorte === 'table') return [M.x, M.bloc[3] + 10, 32];
  return null;
}

// Établi : ce que coûte le niveau suivant de l'arme `ref` (niveau actuel
// `niv`), ou null si elle est au max (CONFIG.etabli)
export function prixNiveau(cfg, ref, niv) {
  const E = cfg.etabli;
  if (niv >= E.max) return null;
  return Math.round(E.prix[niv - 1] * (1 + E.parRang * Math.max(0, (cfg.armes[ref].rang ?? 1) - 1)));
}

// L'arme en main monte d'un niveau (si l'équipe a de quoi payer) ; son
// chargeur est rempli à la nouvelle taille. `ref` : une autre arme de la
// mallette (l'atelier de l'ordinateur : jeu/ordi.js)
export function ameliorer(m, M, ref = m.arme.choix) {
  const a = m.arme;
  const o = m.mallette.objets.find((p) => p.sorte === 'arme' && p.ref === ref);
  const niv = o?.niveau ?? 1;
  const prix = o && m.essai == null ? prixNiveau(m.cfg, o.ref, niv) : null;
  if (prix == null || m.argent < prix) {
    M.refus = 1;
    return 'refus';
  }
  m.argent -= prix;
  o.niveau = niv + 1;
  a.chargeurs[ref] = statsArme(m, ref).chargeur;
  if (ref === a.choix) a.recharge = 0;
  M.change = 1;
  const j = m.joueur;
  nombre(m, j.x, j.y - 34, `${m.cfg.armes[o.ref].nom} NIV ${o.niveau}`, '#f4d58d');
  for (let k = 0; k < 20; k++) {
    const ang = Math.random() * Math.PI * 2;
    const v = 30 + Math.random() * 60;
    particule(m, { x: M.x + (Math.random() - 0.5) * 30, y: M.y - 22, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 40, vie: 0.5, couleur: k % 3 ? '#f4d58d' : '#ffffff', gravite: 120, frein: 2 });
  }
  m.secousse = Math.max(m.secousse, 2);
  return 'achat';
}

// Chaque image (après majSalle) : animations des meubles (une fois), puis
// pour chaque joueur : meuble à portée, descente, chute, collisions
export function majMeubles(m, dt) {
  const meubles = m.salle.descr.meubles ?? [];
  const descente = m.joueurs.some((P) => champ(m, P, 'descente'));
  for (const M of meubles) {
    if (M.sorte === 'trappe') {
      if (M.apparition < 1) {
        M.apparition = Math.min(1, M.apparition + dt / 0.9);
        if (Math.random() < 0.6) particule(m, { x: M.x + (Math.random() - 0.5) * 40, y: M.y + (Math.random() - 0.5) * 24, vx: (Math.random() - 0.5) * 30, vy: -10 - Math.random() * 20, vie: 0.5, couleur: Math.random() < 0.5 ? '#6b5d52' : '#9a8a78', frein: 3 });
        if (M.apparition >= 1) {
          m.secousse = Math.max(m.secousse, 3);
          m.evenements.push({ type: 'porteFerme' });
        }
      }
      // Elle s'entrouvre quand un héros approche (on voit la lueur dessous)
      const pres = M.apparition >= 1 && m.joueurs.some((P) => Math.hypot(P.joueur.x - M.x, P.joueur.y - M.y) < 34);
      const cible = descente ? 1 : pres && !M.porte ? 0.18 : 0; // (la porte de la chambre : seulement pour sortir)
      M.ouverture += (cible - M.ouverture) * (1 - Math.exp(-dt * (descente ? 9 : 6)));
    }
    if (M.sorte === 'carton') majCarton(m, M, dt);
    else if (M.t != null) M.t += dt;
    if (M.sorte === 'machine') majMachine(m, M, dt);
    if (M.change) M.change -= Math.sign(M.change) * Math.min(Math.abs(M.change), dt * 7);
    if (M.refus) M.refus = Math.max(0, M.refus - dt * 2.5);
  }

  majSauts(m, dt);
  pourChaque(m, (P) => majMeublesJoueur(m, P, meubles, dt));
}

function majMeublesJoueur(m, P, meubles, dt) {
  const j = P.joueur;
  // Meuble à portée (sauf si un objet au sol est plus près)
  m.interactif = null;
  if (!m.descente && !m.chute && !m.perdu && !P.aTerre) {
    let proche = Infinity;
    for (const M of meubles) {
      const p = prise(M);
      if (!p) continue;
      const d = Math.hypot(j.x - p[0], j.y - p[1]);
      if (d < p[2] && d < proche) {
        proche = d;
        m.interactif = M;
      }
    }
    if (m.interactif && m.aPortee) {
      const p = prise(m.interactif);
      if (Math.hypot(m.aPortee.x - j.x, m.aPortee.y - j.y) < Math.hypot(p[0] - j.x, p[1] - j.y)) m.interactif = null;
      else m.aPortee = null;
    }
  }

  // Descente : le héros va au milieu de la trappe, puis s'y enfonce ; le
  // groupe change d'étage avec lui
  const D = m.descente;
  if (D) {
    D.t += dt;
    const T = D.trappe;
    const u = Math.min(1, D.t / 0.3);
    j.vx = j.vy = 0;
    if (T.porte) {
      // (la porte de la chambre : il va sur le seuil, puis passe l'embrasure
      // en s'effaçant dans le noir, rendu/dessin.js)
      j.x = D.x0 + (T.x - D.x0) * u;
      j.y = D.y0 + (T.y - D.y0) * u - Math.max(0, D.t - 0.3) * 40;
    } else {
      j.x = D.x0 + (T.x - D.x0) * u;
      j.y = D.y0 + (T.y + 3 - D.y0) * u;
      if (D.t > 0.3) j.z = -Math.pow((D.t - 0.3) / 0.5, 2) * 34;
    }
    if (D.t > 0.85 && !m.changerEtage) m.changerEtage = true;
  }

  // Chute en arrivant : il tombe du plafond et atterrit dans la poussière
  const C = m.chute;
  if (C) {
    C.v += 700 * dt;
    j.z -= C.v * dt;
    j.vx = j.vy = 0;
    if (j.z <= 0) {
      j.z = 0;
      m.chute = null;
      m.secousse = Math.max(m.secousse, 4);
      m.evenements.push({ type: 'atterrit' });
      effet(m, m.cfg.poussiere.atterrissage, j.x, j.y, -1);
      effet(m, m.cfg.poussiere.atterrissage, j.x, j.y, 1);
    }
  }

  bloquerMeubles(m, j, meubles);
}

// Le héros j ne traverse pas les meubles (cercle contre rectangle) ; en
// ligne, l'invité s'en sert aussi pour son héros calculé chez lui
export function bloquerMeubles(m, j, meubles) {
  const r = m.cfg.joueur.rayon;
  for (const M of meubles) {
    const b = M.bloc;
    if (!b) continue;
    const px = Math.max(b[0], Math.min(b[2], j.x));
    const py = Math.max(b[1], Math.min(b[3], j.y));
    const ex = j.x - px;
    const ey = j.y - py;
    const d = Math.hypot(ex, ey);
    if (d >= r) continue;
    if (d > 0) {
      j.x = px + (ex / d) * r;
      j.y = py + (ey / d) * r;
    } else {
      // dedans : sortie par le côté le plus proche
      const sorties = [[b[0] - r - j.x, 0], [b[2] + r - j.x, 0], [0, b[1] - r - j.y], [0, b[3] + r - j.y]];
      const [sx, sy] = sorties.sort((a, c) => Math.abs(a[0] + a[1]) - Math.abs(c[0] + c[1]))[0];
      j.x += sx;
      j.y += sy;
    }
  }
}

// Touche d'action sur le meuble à portée ; rend le nom du son à jouer
export function interagir(m) {
  const M = m.interactif;
  if (!M) return null;
  const j = m.joueur;
  const cfg = m.cfg;
  if (M.sorte === 'trappe') {
    m.descente = { t: 0, trappe: M, x0: j.x, y0: j.y };
    j.roulade = null;
    m.interactif = null;
    return 'porteOuvre';
  }
  if (M.sorte === 'carton') return ouvrirCarton(m, M);
  if (M.sorte === 'comptoir') return acheter(m, M);
  if (M.sorte === 'repos') return reposer(m, M);
  if (M.sorte === 'etabli') return ameliorer(m, M);
  if (M.sorte === 'vestiaire') return changerTenue(m);
  if (M.sorte === 'machine') return jouerMachine(m, M);
  if (M.sorte === 'table') return echanger(m, M);
  if (M.sorte === 'presentoir') {
    if (m.essai === M.ref) {
      m.essai = null; // reposée (majArme reprend une arme de la mallette)
      return 'changeArme';
    }
    m.essai = M.ref;
    m.arme.chargeurs[M.ref] = cfg.armes[M.ref].chargeur;
    changerArme(m, m.arme, M.ref); // (son bruit : l'événement changeArme)
    return null;
  }
  return null;
}

// Porte-manteau : la tenue suivante (CONFIG.joueur.tenues : null, le
// costume du pack, puis les tenues de rendu/skins.js), dans un petit nuage
export function changerTenue(m) {
  const j = m.joueur;
  const T = m.cfg.joueur.tenues;
  j.skin = T[(T.indexOf(j.skin ?? null) + 1) % T.length];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    particule(m, { x: j.x + Math.cos(a) * 6, y: j.y - 12 + Math.sin(a) * 8, vx: Math.cos(a) * 50, vy: Math.sin(a) * 40 - 15, vie: 0.4, couleur: i % 2 ? m.cfg.interface.vert : '#ffffff', frein: 5 });
  }
  return 'changeArme';
}

// Salle de repos : le fauteuil soigne toute l'équipe (cœurs pleins) et
// relève ceux qui sont à terre ; une seule fois
function reposer(m, M) {
  M.utilise = true;
  m.interactif = null;
  const V = m.cfg.interface.vert;
  for (const P of m.joueurs) {
    const j = P.joueur;
    P.aTerre = null;
    const gain = j.pvMax - j.pv;
    j.pv = j.pvMax;
    nombre(m, j.x, j.y - 34, gain > 0 ? `+${gain} coeur${gain > 1 ? 's' : ''}` : 'Reposé', V);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      particule(m, { x: j.x, y: j.y - 8, vx: Math.cos(a) * 55, vy: Math.sin(a) * 55 - 25, vie: 0.6, couleur: i % 2 ? '#ff7aa2' : '#ffffff', frein: 3 });
    }
  }
  return 'ramasse';
}

// En partant de la planque : l'arme essayée reste ici, chargeurs pleins,
// jauge du dé et effet du dé comme en arrivant
function quitterPlanque(m) {
  pourChaque(m, (P) => {
    m.essai = null;
    m.arme.chargeurs = m.cfg.armes.map((A) => A.chargeur);
    m.arme.recharge = 0;
    m.charge = m.etage.charges?.[P.id] ?? m.charge;
    m.chance = null;
  });
}

// La trappe franchie (ou F2 › étage suivant) : planque → 1re salle de l'étage ;
// boss vaincu → planque (ou étage suivant, selon CONFIG.planque.entreEtages)
export function suite(m) {
  const cfg = m.cfg;
  const E = m.etage;
  const parLaPorte = E.planque && !!m.salle.descr.piece; // (sortie de la chambre : on passe une porte, on ne tombe pas d'une trappe)
  m.changerEtage = false;
  pourChaque(m, () => (m.descente = null));
  if (m.versEtage) {
    // (F2 › BOSS › ETAGE n : droit à l'étage d'une zone)
    const n = m.versEtage;
    m.versEtage = null;
    if (E.planque) quitterPlanque(m);
    if (m.stats && m.stats.debut == null) m.stats.debut = m.temps;
    m.etage = creerEtage(cfg, n);
  } else if (m.versDecor) {
    // (F2 › HÉROS › BACKROOMS ou CASINO, la porte au scotch : un étage
    // entier dans ce décor)
    const decor = m.versDecor;
    m.versDecor = null;
    if (E.planque) quitterPlanque(m);
    m.etage = creerEtage(cfg, E.numero, decor);
  } else if (E.planque) {
    quitterPlanque(m);
    if (m.stats && m.stats.debut == null) m.stats.debut = m.temps; // (le chrono de la partie part)
    m.etage = creerEtage(cfg, E.numero);
  } else if (cfg.planque.entreEtages) m.etage = creerPlanque(m, E.numero + 1);
  else m.etage = creerEtage(cfg, E.numero + 1);
  entrerSalle(m, m.etage.cle, null);
  // (la chambre : on rentre par la porte)
  if (m.salle.descr.piece) return arriverPiece(m, true);
  // Sorti par la porte de la chambre : le groupe entre dans l'étage debout,
  // la porte se referme derrière lui
  if (parLaPorte) {
    m.evenements.push({ type: 'porteFerme' });
    return;
  }
  // Tout le groupe tombe du plafond (en léger décalé)
  pourChaque(m, (P) => {
    P.joueur.z = cfg.planque.chute + m.joueurs.indexOf(P) * 14;
    m.chute = { v: 0 };
  });
}

// Début de partie : dans la planque, d'avant l'étage 1
export function entrerPlanque(m) {
  m.etage = creerPlanque(m, 1);
  entrerSalle(m, m.etage.cle, null);
  if (m.salle.descr.piece) arriverPiece(m, false);
}
