// Étages et salles (CONFIG.etage, CONFIG.destin). Un étage est un plan de
// salles sur une grille, reliées par des portes ; on peut y revenir sur ses
// pas (une salle vidée le reste, ses objets non ramassés aussi).
//
// - 1re salle : un combat sans dé. Quand elle est vidée, le dé de destin
//   fixe ses portes (1 à 4, carte révélée, salle dorée), et le reste de
//   l'étage est tiré au sort à partir de ces portes : un arbre de salles,
//   sans boucle. La plus éloignée est celle du boss ; d'autres culs-de-sac
//   accueillent le trésor et la salle dorée.
// - Combat pas encore vidé : on y entre, les portes se ferment, le dé de
//   destin fixe la difficulté (que des malus : 1 le pire, 6 rien de plus).
// - Boss vaincu : une trappe s'ouvre au milieu de sa salle ; on la prend
//   quand on veut (jeu/planque.js : retour à la planque, puis étage suivant).
//
// m.etage = { numero, salles: Map("x,y" → salle), cle (salle actuelle), genere, revele }
// salle = { cle, x, y, type, distance, portes: { haut: cle|null, … }, visitee, videe, objets, masque (forme.js) }
// m.salle = { W, H, descr (la salle), etat, t, portes (portes affichées), demande, difficulte }
// `demande` réclame un lancer du dé de destin (main.js le lance puis appelle
// appliquerDestin). `m.sortie` : la porte franchie.

import { creerEnnemi, ennemisVivants } from './ennemis.js';
import { particule, nombre } from './particules.js';
import { choisirForme, creerMasque, placeLibre } from './forme.js';
import { agrandir, modele, accessoireAuHasard } from './mallette.js';
import { creerMannequin } from './mannequin.js';
import { nouvelleTrappe } from './planque.js';
import { nouveauCarton } from './carton.js';
import { pourChaque, champ } from './joueurs.js';

export { PORTE } from './forme.js';

export const OPPOSE = { haut: 'bas', bas: 'haut', gauche: 'droite', droite: 'gauche' };
const COTES = ['haut', 'droite', 'bas', 'gauche'];
const PAS = { haut: [0, -1], bas: [0, 1], gauche: [-1, 0], droite: [1, 0] };

const cleDe = (x, y) => `${x},${y}`;
const nouvelleSalle = (x, y, type = 'combat') => ({ cle: cleDe(x, y), x, y, type, distance: 0, portes: { haut: null, bas: null, gauche: null, droite: null }, visitee: false, videe: false, objets: [] });

// Le soin d'un trésor : trousse, seringue ou spray (CONFIG.butin)
function soinAuHasard(cfg) {
  const r = Math.random();
  return r < cfg.butin.trousse ? 'trousse' : r < cfg.butin.trousse + cfg.butin.seringue ? 'seringue' : 'spray';
}

export function creerEtage(cfg, numero) {
  const depart = nouvelleSalle(0, 0, 'depart');
  depart.masque = creerMasque(cfg, 'carre', depart.portes);
  return { numero, salles: new Map([[depart.cle, depart]]), cle: depart.cle, genere: false, revele: false };
}

// Tire le reste de l'étage à partir des `n` portes de la salle de départ.
function genererEtage(m, n, doree, revele) {
  const cfg = m.cfg;
  const E = m.etage;
  const total = Math.min(cfg.etage.sallesMax, cfg.etage.salles + E.numero - 1);
  const depart = E.salles.get(E.cle);
  const lier = (a, b, cote) => {
    a.portes[cote] = b.cle;
    b.portes[OPPOSE[cote]] = a.cle;
  };
  const voisins = (x, y) => COTES.filter((c) => E.salles.has(cleDe(x + PAS[c][0], y + PAS[c][1]))).length;
  for (const c of [...COTES].sort(() => Math.random() - 0.5).slice(0, n)) {
    const s = nouvelleSalle(PAS[c][0], PAS[c][1]);
    E.salles.set(s.cle, s);
    lier(depart, s, c);
  }
  // On fait pousser l'arbre : une salle au hasard (pas le départ) gagne une
  // voisine, si la case est libre et ne touche qu'elle (pas de boucle).
  for (let essai = 0; essai < 2000 && E.salles.size < total; essai++) {
    const liste = [...E.salles.values()].filter((s) => s !== depart);
    const s = liste[Math.floor(Math.random() * liste.length)];
    const c = COTES[Math.floor(Math.random() * 4)];
    const x = s.x + PAS[c][0];
    const y = s.y + PAS[c][1];
    if (E.salles.has(cleDe(x, y)) || voisins(x, y) > 1) continue;
    const t = nouvelleSalle(x, y);
    E.salles.set(t.cle, t);
    lier(s, t, c);
  }
  // Distances depuis le départ
  const file = [depart];
  const vues = new Set([depart.cle]);
  while (file.length) {
    const s = file.shift();
    for (const k of Object.values(s.portes)) {
      if (!k || vues.has(k)) continue;
      vues.add(k);
      const t = E.salles.get(k);
      t.distance = s.distance + 1;
      file.push(t);
    }
  }
  // Culs-de-sac : boss au plus loin, puis salle dorée et trésors
  const fonds = [...E.salles.values()].filter((s) => s !== depart && Object.values(s.portes).filter(Boolean).length === 1).sort((a, b) => b.distance - a.distance);
  const libres = fonds.length ? fonds : [...E.salles.values()].filter((s) => s !== depart).sort((a, b) => b.distance - a.distance);
  libres[0].type = 'boss';
  const reste = libres.slice(1).sort(() => Math.random() - 0.5);
  if (doree && reste.length) reste.shift().type = 'or';
  for (let i = 0; i < cfg.etage.tresors && reste.length; i++) reste.shift().type = 'tresor';
  // Leurs objets attendent chacun dans un carton (jeu/carton.js)
  const { W, H } = m.salle;
  const carton = (s, o, dx, dy) => (s.meubles ??= []).push(nouveauCarton(cfg, W / 2 + dx, H / 2 + dy, [o]));
  for (const s of E.salles.values()) {
    if (s.type === 'tresor') {
      const a = tirerArme(m);
      if (a >= 0) carton(s, objet('arme', 0, 0, a), -26, 0);
      carton(s, objet('soin', 0, 0, soinAuHasard(cfg)), a >= 0 ? 30 : 0, 10);
      if (Math.random() < cfg.butin.accessoire) carton(s, objet('accessoire', 0, 0, accessoireAuHasard(cfg)), 0, 44);
    }
    if (s.type === 'or') {
      carton(s, objet('coeurMax', 0, 0), 0, -6);
      carton(s, objet('extension', 0, 0), 46, 12);
      carton(s, objet('jauge', 0, 0), -46, 12);
    }
  }
  // Formes : tirées une fois les portes connues (les cases devant restent libres)
  for (const s of E.salles.values()) if (!s.masque) s.masque = creerMasque(cfg, choisirForme(cfg, s.type), s.portes);
  // Herbes en pot (CONFIG.herbes) : dans certaines salles de combat, près d'un mur
  for (const s of E.salles.values()) {
    if (s.type !== 'combat' || Math.random() >= cfg.herbes.chance) continue;
    const p = placeContreMur(s.masque, s.portes);
    if (p) s.objets.push(objet('soin', p[0] - W / 2, p[1] - H / 2, tirerPoids(cfg.herbes.poids)));
  }
  E.genere = true;
  E.revele = revele;
}

// Tirage selon des poids { clé: poids }
function tirerPoids(poids) {
  let x = Math.random() * Object.values(poids).reduce((a, b) => a + b, 0);
  for (const [k, p] of Object.entries(poids)) if ((x -= p) < 0) return k;
  return Object.keys(poids)[0];
}

// Une place libre (3 × 3 cases de sol) contre un mur de la salle, pas devant
// une porte : [x, y] en px, ou null
function placeContreMur(M, portes) {
  const libre = (c, r) => c >= 0 && r >= 0 && c < M.nx && r < M.ny && M.sol[r * M.nx + c] === 1;
  const places = [];
  for (let r = 2; r < M.ny - 1; r++)
    for (let c = 1; c < M.nx - 1; c++) {
      let ok = true;
      for (let dr = -1; dr <= 1 && ok; dr++) for (let dc = -1; dc <= 1; dc++) if (!libre(c + dc, r + dr)) ok = false;
      if (!ok) continue;
      // contre un mur : une case pleine (ou le bord) à deux cases au plus
      let mur = false;
      for (const [dc, dr] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) if (!libre(c + dc, r + dr)) mur = true;
      if (!mur) continue;
      const devant = (portes.haut && r < 5 && Math.abs(c - M.nx / 2) < 4) || (portes.bas && r > M.ny - 5 && Math.abs(c - M.nx / 2) < 4) || (portes.gauche && c < 5 && Math.abs(r - M.ny / 2) < 4) || (portes.droite && c > M.nx - 5 && Math.abs(r - M.ny / 2) < 4);
      if (!devant) places.push([(c + 0.5) * M.T, (r + 0.5) * M.T]);
    }
  return places.length ? places[Math.floor(Math.random() * places.length)] : null;
}

// Objet à ramasser, placé par rapport au centre de la salle (ref : l'arme ou le soin)
const objet = (sorte, dx, dy, ref = null) => ({ sorte, ref, dx, dy, t: Math.random() * 3 });

// Arme d'un trésor : pas encore vue dans la partie ni portée, de rang 1 à
// étage + 1 (au hasard) ; -1 s'il n'y en a plus
function tirerArme(m) {
  const n = m.etage.numero;
  const portees = new Set(m.mallette.objets.filter((o) => o.sorte === 'arme').map((o) => o.ref));
  const libres = m.cfg.armes.map((A, i) => i).filter((i) => !portees.has(i) && !m.armesVues.has(i) && m.cfg.armes[i].rang >= 1);
  const ok = libres.filter((i) => m.cfg.armes[i].rang <= n + 1);
  const liste = ok.length ? ok : libres;
  if (!liste.length) return -1;
  const a = liste[Math.floor(Math.random() * liste.length)];
  m.armesVues.add(a);
  return a;
}

// Où mène chaque porte (icône sur la plaque)
function sorteDe(m, s) {
  if (s.type === 'boss' || s.type === 'or') return s.type;
  if (m.etage.revele || s.visitee) return s.type === 'depart' ? 'depart' : s.type;
  return 'inconnu';
}

// Portes affichées de la salle actuelle (fermées tant qu'elle n'est pas vidée)
function portesSalle(m, ouvertes) {
  const d = m.salle.descr;
  m.salle.portes = COTES.filter((c) => d.portes[c]).map((c) => {
    const vers = m.etage.salles.get(d.portes[c]);
    return { cote: c, vers: vers.cle, sorte: sorteDe(m, vers), doree: vers.type === 'or', revelee: true, ouverture: ouvertes ? 1 : 0, cible: ouvertes ? 1 : 0 };
  });
}

function ouvrirPortes(m) {
  for (const p of m.salle.portes) p.cible = 1;
  if (m.salle.portes.length) m.evenements.push({ type: 'porteOuvre' });
  m.salle.etat = 'ouverte';
  m.salle.t = 0;
}

// Lance le combat de la salle ; F : face de difficulté (ou rien)
function lancerCombat(m, F = null) {
  const cfg = m.cfg;
  const P = cfg.etage;
  const S = m.salle;
  const d = S.descr;
  const j = m.joueur;
  const n0 = m.etage.numero;
  const mult = { pv: (1 + (n0 - 1) * P.pvParEtage) * (F?.pv ?? 1), vitesse: F?.vitesse ?? 1, tir: F?.tir ?? 1, etage: n0 };
  if (d.type === 'boss') {
    m.ennemis.push(creerEnnemi(cfg, 'boss', S.W / 2, S.H * 0.38, { ...mult, pv: 1 + (n0 - 1) * 0.35 }));
  } else {
    const n = Math.max(1, P.ennemis + Math.max(0, d.distance - 1) + (n0 - 1) * 2 + (F?.ennemis ?? 0));
    // Élites : un petit risque pour chacun (plus haut à chaque étage), et
    // celles qu'impose le dé
    const El = cfg.ennemis.elite;
    let imposees = F?.elites ?? 0;
    for (let i = 0; i < n; i++) {
      const [x, y] = placeLibre(m, 120);
      const elite = imposees-- > 0 || Math.random() < Math.min(El.max, El.chance + (n0 - 1) * El.parEtage);
      const N = P.nouveaux;
      const sorte = N && n0 >= N.etage && Math.random() < N.part ? tirerPoids(N.poids) : Math.random() < P.bouteilles ? 'bouteille' : 'jeton';
      const e = creerEnnemi(cfg, sorte, x, y, { ...mult, elite });
      e.t = -i * 0.15; // apparitions en cascade
      m.ennemis.push(e);
    }
  }
  S.difficulte = F;
  S.etat = 'combat';
  S.t = 0;
}

// Le héros arrive dans la salle `cle` par le côté `entree` (null en début d'étage)
export function entrerSalle(m, cle, entree) {
  const { W, H } = m.salle;
  const d = m.etage.salles.get(cle);
  m.etage.cle = cle;
  d.visitee = true;
  m.salle = { W, H, masque: d.masque, champ: null, descr: d, entree, etat: d.videe ? 'ouverte' : 'debut', t: 0, portes: [], demande: null, difficulte: null };
  for (const k of ['ennemis', 'projectiles', 'balles', 'douilles', 'particules', 'nombres', 'eclairs', 'effets']) m[k] = [];
  m.objets = d.objets; // ceux qu'on n'a pas encore ramassés
  for (const o of m.objets) {
    o.x = W / 2 + o.dx;
    o.y = H / 2 + o.dy;
  }
  m.mannequins = (d.mannequins ?? []).map(([x, y]) => creerMannequin(x, y, m.cfg.mannequin.pv)); // (stand de tir de la planque)
  m.sortie = null;
  // Les portes : ouvertes si la salle est déjà vidée ; sinon celle par
  // laquelle on arrive est encore ouverte et retombe derrière le héros.
  portesSalle(m, d.videe);
  if (!d.videe) for (const p of m.salle.portes) if (p.cote === entree) p.ouverture = 1;
  // Tout le groupe arrive ensemble, côte à côte (en travers de la porte)
  const place = { haut: [W / 2, 22], bas: [W / 2, H - 14], gauche: [18, H / 2 + 8], droite: [W - 18, H / 2 + 8] }[entree] ?? [W / 2, H * 0.72];
  const n = m.joueurs.length;
  const enLargeur = entree !== 'gauche' && entree !== 'droite';
  m.joueurs.forEach((P, i) => {
    const j = P.joueur;
    const d = (i - (n - 1) / 2) * 20;
    j.x = place[0] + (enLargeur ? d : 0);
    j.y = place[1] + (enLargeur ? 0 : d);
    j.vx = j.vy = 0;
    j.roulade = null;
    j.z = 0;
    j.tour = 0;
  });
  const titres = { tresor: 'TRÉSOR', or: 'SALLE DORÉE', boss: m.cfg.ennemis.boss.nom };
  if (d.type === 'planque') m.banniere = { titre: m.cfg.planque.nom, sous: m.cfg.planque.nom, t: 0 };
  else m.banniere = { titre: `ÉTAGE ${m.etage.numero}`, sous: d.videe ? null : entree ? titres[d.type] : `ÉTAGE ${m.etage.numero}`, t: 0 };
}

export function appliquerDestin(m, genre, face) {
  const S = m.salle;
  S.demande = null;
  if (genre === 'difficulte') lancerCombat(m, m.cfg.destin.difficulte[face - 1]);
  else {
    const F = m.cfg.destin.portes[face - 1];
    genererEtage(m, F.portes, !!F.doree, !!F.revele);
    portesSalle(m, false);
    ouvrirPortes(m);
  }
}

// Ramasser un objet
function ramasser(m, o) {
  const j = m.joueur;
  const R = { coeur: ['+1 cœur', '#ff7aa2'], coeurMax: ['+1 cœur max', '#f4d58d'], jauge: ['Jauge pleine', '#f4d58d'], extension: ['Mallette agrandie', m.cfg.interface.vert] }[o.sorte];
  if (o.sorte === 'extension') {
    const avant = modele(m.cfg, m.mallette);
    if (!agrandir(m.cfg, m.mallette)) R[0] = 'Mallette au maximum';
    else if (modele(m.cfg, m.mallette) !== avant) R[0] = modele(m.cfg, m.mallette).nom + ' !';
  } else if (o.sorte === 'coeur') {
    if (j.pv >= j.pvMax) return; // on le laisse pour plus tard
    j.pv += 1;
  } else if (o.sorte === 'coeurMax') {
    j.pvMax += 1;
    j.pv += 1;
  } else m.charge = m.cfg.de.charge;
  nombre(m, o.x, o.y - 12, R[0], R[1]);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    particule(m, { x: o.x, y: o.y - 4, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60 - 20, vie: 0.4, couleur: i % 2 ? R[1] : '#ffffff', frein: 4 });
  }
  m.evenements.push({ type: 'ramasse' });
  o.pris = true;
}

export function majSalle(m, dt) {
  const S = m.salle;
  const d = S.descr;
  const j = m.joueur;
  S.t += dt;
  if (m.banniere) m.banniere.t += dt;
  for (const p of S.portes) {
    const avant = p.ouverture;
    p.ouverture = p.cible > p.ouverture ? Math.min(p.cible, p.ouverture + dt * 2.2) : Math.max(p.cible, p.ouverture - dt * 5);
    if (avant > 0 && p.ouverture === 0) {
      m.evenements.push({ type: 'porteFerme' });
      m.secousse = Math.max(m.secousse, 1.5);
    }
  }
  // Cœurs, jauges, extensions : ramassés en passant dessus. Armes et soins :
  // on les prend avec la mallette (le plus proche à portée). Chaque joueur
  // a les siens (le premier arrivé ramasse).
  for (const o of m.objets) o.t += dt;
  pourChaque(m, (P) => {
    const q = P.joueur;
    m.aPortee = null;
    let proche = m.cfg.mallette.portee;
    for (const o of m.objets) {
      if (o.saut || o.pris || P.aTerre) continue; // (il sort d'un carton)
      const d = Math.hypot(o.x - q.x, o.y - q.y);
      if (o.sorte === 'arme' || o.sorte === 'soin' || o.sorte === 'accessoire') {
        if (d < proche && !m.perdu) {
          proche = d;
          m.aPortee = o;
        }
      } else if (d < 15) ramasser(m, o);
    }
  });
  if (m.objets.some((o) => o.pris)) {
    d.objets = d.objets.filter((o) => !o.pris);
    m.objets = d.objets;
  }

  switch (S.etat) {
    case 'debut':
      if (S.t < 0.5 || m.joueurs.some((P) => champ(m, P, 'chute'))) break; // (un héros tombe encore du plafond)
      if (d.type === 'tresor' || d.type === 'or') {
        d.videe = true;
        ouvrirPortes(m);
      } else if (d.type === 'combat') {
        S.etat = 'destin';
        S.demande = 'difficulte';
      } else lancerCombat(m); // départ, boss
      break;
    case 'combat':
      if (S.t > 0.5 && !ennemisVivants(m)) {
        d.videe = true;
        // Boss vaincu : la mallette de chacun grandit
        if (d.type === 'boss') pourChaque(m, (P) => agrandir(m.cfg, m.mallette) && nombre(m, P.joueur.x, P.joueur.y - 34, 'Mallette agrandie', m.cfg.interface.vert));
        if (d.type === 'combat' && Math.random() < m.cfg.butin.soinCombat) {
          const [x, y] = placeLibre(m, 0);
          const o = objet('soin', x - S.W / 2, y - S.H / 2, 'spray');
          Object.assign(o, { x, y });
          d.objets.push(o);
          m.objets = d.objets;
        }
        S.etat = 'videe';
        S.t = 0;
        m.evenements.push({ type: 'salleVidee' });
      }
      break;
    case 'videe':
      if (d.type === 'boss') {
        // Boss vaincu : la trappe sort du sol au milieu de la salle, les
        // portes se rouvrent (on peut revenir sur ses pas avant de descendre)
        if (S.t < 1.6 || m.perdu) break;
        d.meubles = [nouvelleTrappe(S.W / 2, S.H / 2 + 10, true)];
        ouvrirPortes(m);
        break;
      }
      if (S.t < 0.8) break;
      if (d.type === 'depart' && !m.etage.genere) {
        S.etat = 'destin';
        S.demande = 'portes';
      } else ouvrirPortes(m);
      break;
    case 'ouverte': {
      // Franchir une porte ouverte (un joueur passe : tout le groupe suit)
      for (const p of S.portes) {
        if (p.ouverture < 0.8) continue;
        for (const P of m.joueurs) {
          const q = P.joueur;
          const dehors = { haut: q.y < -3, bas: q.y > S.H + 3, gauche: q.x < -3, droite: q.x > S.W + 3 }[p.cote];
          if (dehors) m.sortie = p;
        }
      }
      break;
    }
  }
}
