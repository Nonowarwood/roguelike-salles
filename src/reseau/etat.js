// L'état du monde envoyé par l'hôte aux autres joueurs (reseau/session.js),
// et sa reconstruction chez eux. L'hôte fait tourner la vraie partie ; les
// autres ne font qu'afficher ce qu'il envoie (et lui envoient leurs commandes).
//
// Tout part en JSON : les tableaux typés (sol des salles) et les Map (salles
// de l'étage) sont convertis, les nombres arrondis au centième. Les liens
// entre objets (l'objet à portée d'un joueur, le meuble devant lui, la
// trappe où il descend) partent en numéros dans leur liste, et sont refaits
// à l'arrivée. L'étage entier (pour la minimap) ne part que de temps en temps.

import { rangerContexte, contexte } from '../jeu/joueurs.js';

const remplacer = (k, v) => {
  if (typeof v === 'number') return Number.isInteger(v) ? v : Math.round(v * 100) / 100;
  if (v instanceof Uint8Array) return { __u8: Array.from(v) };
  if (v instanceof Int16Array) return null; // (cartes de distances : recalculées sur place)
  if (v instanceof Map) return { __map: [...v.entries()] };
  if (v instanceof Set) return undefined;
  return v;
};
const relire = (k, v) => {
  if (v && typeof v === 'object') {
    if (v.__u8) return Uint8Array.from(v.__u8);
    if (v.__map) return new Map(v.__map);
  }
  return v;
};

const numero = (liste, o) => (o ? liste.indexOf(o) : -1);

// L'état à envoyer (une chaîne JSON). avecEtage : joindre tout l'étage.
// Le champ `envoi` vaut MARQUE : chaque invité y reçoit ses événements et
// ses sons depuis son dernier état (main.js), car un état peut être sauté
// pour lui si sa connexion est lente.
export const MARQUE = '"envoi":"§"';
export function serialiser(m, avecEtage) {
  rangerContexte(m);
  const objets = m.objets;
  const meubles = m.salle.descr?.meubles ?? [];
  const joueurs = m.joueurs.map((P) => ({
    id: P.id,
    nom: P.nom,
    couleur: P.couleur,
    joueur: P.joueur,
    arme: P.arme,
    mallette: P.mallette,
    couteau: P.couteau,
    charge: P.charge,
    chance: P.chance,
    essai: P.essai,
    aPortee: numero(objets, P.aPortee),
    interactif: numero(meubles, P.interactif),
    descente: P.descente ? { ...P.descente, trappe: numero(meubles, P.descente.trappe) } : null,
    chute: P.chute,
    aTerre: P.aTerre,
    ack: P.ack ?? 0, // (sa dernière commande prise en compte : reseau/invite.js)
    E: P.E ? { ...P.E, sol: P.E.sol ? true : null } : null, // mallette ouverte (joueurs distants)
  }));
  for (const P of m.joueurs) if (P.E) P.E.message = null; // (parti une fois : le joueur l'affiche et l'use chez lui)
  const S = m.salle;
  const { objets: _o, meubles: _m, ...descr } = S.descr ?? {};
  const etat = {
    temps: m.temps,
    graine: m.graine,
    lent: m.lentApplique ?? 1, // (ralenti du dé en cours)
    joueurs,
    salle: { W: S.W, H: S.H, masque: S.masque, descr, entree: S.entree, etat: S.etat, t: S.t, portes: S.portes, demande: S.demande, chrono: S.chrono, chronoMax: S.chronoMax, difficulte: S.difficulte, mise: S.mise },
    objets,
    meubles,
    mannequins: m.mannequins,
    balles: m.balles,
    douilles: m.douilles,
    particules: m.particules,
    nombres: m.nombres,
    eclairs: m.eclairs,
    impacts: m.impacts,
    effets: m.effets,
    ondes: m.ondes,
    ennemis: m.ennemis,
    projectiles: m.projectiles,
    billets: m.billets,
    flaques: m.flaques,
    flammes: m.flammes, // (tapis de feu : jeu/effets-tir.js)
    rayons: m.rayons, // (Lance-rayon, Carabine toxique, Aimant : jeu/effets-tir.js)
    nuages: m.nuages,
    singularites: m.singularites,
    argent: m.argent,
    atouts: m.atouts,
    banniere: m.banniere,
    annonce: m.annonce,
    perdu: m.perdu,
    victoire: m.victoire,
    stats: m.stats,
    alertes: m.alertes, // (ce qui tombe du plafond : attaques des boss)
    secousse: m.secousse,
    gel: m.gel,
    coup: m.coup,
    etageInfo: { numero: m.etage.numero, planque: !!m.etage.planque, cle: m.etage.cle, genere: m.etage.genere, revele: m.etage.revele, cles: m.etage.cles ?? 0 },
    etage: avecEtage ? [...m.etage.salles.entries()].map(([cle, d]) => [cle, { ...d, objets: [], meubles: [] }]) : null,
    envoi: '§',
  };
  return JSON.stringify(etat, remplacer);
}

// Reconstruit le monde `m` (chez un joueur distant) d'après l'état reçu ;
// rend les événements à jouer. idLocal : ce joueur-ci (le monde pointe sur lui).
export function appliquerEtat(m, texte, idLocal) {
  const e = JSON.parse(texte, relire);
  for (const k of ['temps', 'graine', 'lent', 'mannequins', 'balles', 'douilles', 'particules', 'nombres', 'eclairs', 'impacts', 'effets', 'ondes', 'ennemis', 'projectiles', 'billets', 'flaques', 'flammes', 'rayons', 'nuages', 'singularites', 'argent', 'atouts', 'banniere', 'annonce', 'perdu', 'victoire', 'stats', 'alertes', 'secousse', 'gel', 'coup']) m[k] = e[k];
  m.objets = e.objets;
  const descr = { ...e.salle.descr, objets: e.objets, meubles: e.meubles, masque: e.salle.masque };
  m.salle = { ...e.salle, descr, champ: null };
  // L'étage : complet de temps en temps, sinon on garde le dernier reçu
  if (e.etage || !m.etage || m.etage.numero !== e.etageInfo.numero) m.etage = { ...e.etageInfo, salles: new Map(e.etage ?? []) };
  else Object.assign(m.etage, e.etageInfo);
  m.etage.salles.set(e.etageInfo.cle, descr);
  m.joueurs = e.joueurs.map((J) => ({
    ...J,
    aPortee: J.aPortee >= 0 ? m.objets[J.aPortee] : null,
    interactif: J.interactif >= 0 ? e.meubles[J.interactif] : null,
    descente: J.descente ? { ...J.descente, trappe: e.meubles[J.descente.trappe] } : null,
  }));
  m.P = null;
  contexte(m, m.joueurs.find((P) => P.id === idLocal) ?? m.joueurs[0]);
  return { evenements: e.envoi?.evenements ?? [], sons: e.envoi?.sons ?? [], E: m.P.E };
}
