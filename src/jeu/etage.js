// Étages et salles (CONFIG.etage, CONFIG.salle, CONFIG.destin). Un étage
// est un plan de salles sur une grille de modules (CONFIG.salle.module) :
// chaque salle en couvre un rectangle (1 × 1 à 3 × 2) ou un L, et ses portes
// s'ouvrent au milieu des côtés de module qui donnent dehors (plusieurs
// possibles par côté). On peut revenir sur ses pas (une salle vidée le
// reste, ses objets non ramassés aussi).
//
// - 1re salle (2 × 2) : un combat sans dé. Quand elle est vidée, le dé de
//   destin fixe ses portes (1 à 4, chacune sur un côté différent ; carte
//   révélée, salle dorée), et le reste de l'étage est tiré au sort à partir
//   de ces portes : un arbre de salles, sans boucle (deux salles peuvent se
//   toucher sans porte entre elles). Le boss (un grand rectangle) s'accroche
//   à la salle la plus éloignée ; trésor et salle dorée (1 × 1) en culs-de-sac.
// - Combat pas encore vidé : on y entre, les portes se ferment, le dé de
//   destin fixe la difficulté (que des malus : 1 le pire, 6 rien de plus).
// - Salles spéciales (CONFIG.salles) : défi (survivre un temps donné, puis un
//   carton plein de billets tombe du plafond), mini-boss (« chef » : un carton
//   tombe, une arme dedans), coffre (1 × 1 fermé à clé ; la clé tombe à la
//   fin du combat d'une autre salle, m.etage.cles), repos (1 × 1, un fauteuil
//   qui soigne l'équipe : jeu/planque.js).
// - Boss vaincu : une trappe s'ouvre au milieu de sa salle ; on la prend
//   quand on veut (jeu/planque.js : retour à la planque, puis étage suivant).
//
// m.etage = { numero, salles: Map("x,y" → salle), cle (salle actuelle), genere, revele, cles (clés de l'équipe) }
// salle = { cle, x, y (son module en haut à gauche), l, h (modules), manque
//   (module absent du L, [dx, dy] ; ou null), taille ([nx, ny] tuiles), trou
//   (tuiles du module absent), type, distance, portes: [{ cote, pos (px le
//   long du côté), vers (clé), module ([x, y] : le sien) }], visitee, videe,
//   objets, masque (forme.js), verrou (coffre encore fermé), gardeCle (sa fin
//   de combat lâche la clé du coffre), chef (sorte du mini-boss), boss (sorte
//   du boss : CONFIG.zones) }
// m.salle = { W, H, descr (la salle), etat, t, portes (portes affichées), demande, difficulte }
// `demande` réclame un lancer du dé de destin (main.js le lance puis appelle
// appliquerDestin). `m.sortie` : la porte franchie.

import { poserScotchEtage } from './scotch.js';
import { proposerMise, majMise, reglerMise } from './mise.js';
import { creerEnnemi, creerChef, ennemisVivants, toucherEnnemi } from './ennemis.js';
import { particule, nombre } from './particules.js';
import { creerMasque, formerSalle, placeLibre, solEn, libre, PORTE } from './forme.js';
import { agrandir, modele, accessoireAuHasard } from './mallette.js';
import { creerMannequin } from './mannequin.js';
import { nouvelleTrappe, nouveauDecor, nouvelEtabli } from './planque.js';
import { nouveauCarton, cartonDuCiel } from './carton.js';
import { amenagerRuine, amenagerPause } from './ruine.js';
import { pourChaque, champ } from './joueurs.js';
import { poserChoix, bonusCouleur, mainEquipe } from './atouts.js';
import { poserCouvertures } from './couverture.js';
import { meublerCasino } from './mobilier.js';
import { ramasserMunitions, poserCaisse, tirerCaisse } from './munitions.js';
import { zoneDe } from './zones.js';
import { nouvelleTable } from './croupier.js';

export { PORTE } from './forme.js';

export const OPPOSE = { haut: 'bas', bas: 'haut', gauche: 'droite', droite: 'gauche' };
const COTES = ['haut', 'droite', 'bas', 'gauche'];
const PAS = { haut: [0, -1], bas: [0, 1], gauche: [-1, 0], droite: [1, 0] };

const cleDe = (x, y) => `${x},${y}`;

// Empreinte (CONFIG.salle.empreintes) : '2x1'… ou 'L' (2 × 2, un coin en moins)
function empreinte(nom) {
  if (nom === 'L') return { l: 2, h: 2, manque: [Math.floor(Math.random() * 2), Math.floor(Math.random() * 2)] };
  const [l, h] = nom.split('x').map(Number);
  return { l, h, manque: null };
}

function nouvelleSalle(cfg, x, y, F, type = 'combat') {
  const [MX, MY] = cfg.salle.module;
  const q = F.manque;
  return {
    cle: q && !q[0] && !q[1] ? cleDe(x + 1, y) : cleDe(x, y), // (un module à elle)
    x,
    y,
    l: F.l,
    h: F.h,
    manque: q,
    taille: [F.l * MX, F.h * MY],
    trou: q ? [q[0] * MX, q[1] * MY, (q[0] + 1) * MX - 1, (q[1] + 1) * MY - 1] : null,
    type,
    distance: 0,
    portes: [],
    visitee: false,
    videe: false,
    objets: [],
  };
}

// Les modules [x, y] d'une salle
function modulesDe(s) {
  const l = [];
  for (let dy = 0; dy < s.h; dy++) for (let dx = 0; dx < s.l; dx++) if (!s.manque || s.manque[0] !== dx || s.manque[1] !== dy) l.push([s.x + dx, s.y + dy]);
  return l;
}

// Milieu du côté `cote` du module (dx, dy) de la salle : px le long du côté
function posPorte(cfg, cote, dx, dy) {
  const [MX, MY] = cfg.salle.module;
  const T = cfg.salle.tuile;
  return cote === 'haut' || cote === 'bas' ? (dx * MX + MX / 2) * T : (dy * MY + MY / 2) * T;
}

// Places de porte d'une salle : le milieu de chaque côté de module sur le
// tour de son rectangle (pas ceux qui bordent le coin manquant d'un L)
function emplacements(cfg, s) {
  const l = [];
  for (const [x, y] of modulesDe(s))
    for (const c of COTES) {
      const dx = x - s.x + PAS[c][0];
      const dy = y - s.y + PAS[c][1];
      if (dx >= 0 && dx < s.l && dy >= 0 && dy < s.h) continue;
      l.push({ cote: c, pos: posPorte(cfg, c, x - s.x, y - s.y), module: [x, y], voisin: [x + PAS[c][0], y + PAS[c][1]] });
    }
  return l;
}

// Le service de la tour de bureaux à l'étage `numero` (CONFIG.archives…), ou null
const SERVICES = ['archives'];
export function serviceDe(cfg, numero) {
  return SERVICES.find((n) => cfg[n]?.etages?.includes(numero)) ?? null;
}

// Le soin d'un trésor : trousse, seringue ou spray (CONFIG.butin)
function soinAuHasard(cfg) {
  const r = Math.random();
  return r < cfg.butin.trousse ? 'trousse' : r < cfg.butin.trousse + cfg.butin.seringue ? 'seringue' : 'spray';
}

// `decor` (facultatif) : tout l'étage dans ce décor (les Backrooms)
export function creerEtage(cfg, numero, decor = null) {
  decor ??= cfg.etage.decor ?? null; // (le casino, d'habitude)
  const depart = nouvelleSalle(cfg, 0, 0, { l: 2, h: 2, manque: null }, 'depart');
  depart.masque = creerMasque(cfg, 'carre', [], depart.taille);
  depart.masque.numero = numero; // (le casino change de tapis d'un étage à l'autre)
  if (decor) {
    depart.masque.decor = decor;
    if (decor === 'casino') meublerCasino(cfg, depart, numero); // (le mobilier du pack : jeu/mobilier.js)
  } else if (cfg.ruine.depart) amenagerRuine(cfg, depart); // (essai du décor en ruine)
  else if (serviceDe(cfg, numero)) depart.masque.decor = serviceDe(cfg, numero);
  return { numero, salles: new Map([[depart.cle, depart]]), cle: depart.cle, genere: false, revele: false, decor };
}

// Tire le reste de l'étage à partir des `n` portes de la salle de départ.
function genererEtage(m, n, doree, revele) {
  const cfg = m.cfg;
  const E = m.etage;
  const total = Math.min(cfg.etage.sallesMax, cfg.etage.salles + E.numero - 1);
  const depart = E.salles.get(E.cle);
  const nSpeciales = 1 + (doree ? 1 : 0) + cfg.etage.tresors;
  // Modules pris : "x,y" → salle
  const grille = new Map();
  for (const s of E.salles.values()) for (const [x, y] of modulesDe(s)) grille.set(cleDe(x, y), s);
  const prise = (x, y) => grille.has(cleDe(x, y));
  const libres = (s) => emplacements(cfg, s).filter((e) => !prise(...e.voisin));
  // Une nouvelle salle (empreinte F) derrière la place de porte `e` de `s` :
  // posée au hasard parmi les façons de couvrir le module voisin
  const accrocher = (s, e, F, type = 'combat') => {
    const [vx, vy] = e.voisin;
    const essais = [];
    for (let dy = 0; dy < F.h; dy++)
      for (let dx = 0; dx < F.l; dx++) {
        if (F.manque && F.manque[0] === dx && F.manque[1] === dy) continue;
        const t = { x: vx - dx, y: vy - dy, l: F.l, h: F.h, manque: F.manque };
        // (la porte doit être sur le tour de son rectangle, pas dans le coin du L)
        const [ax, ay] = [e.module[0] - t.x, e.module[1] - t.y];
        if (ax >= 0 && ax < t.l && ay >= 0 && ay < t.h) continue;
        if (modulesDe(t).every(([x, y]) => !prise(x, y))) essais.push(t);
      }
    if (!essais.length) return null;
    const t = essais[Math.floor(Math.random() * essais.length)];
    const r = nouvelleSalle(cfg, t.x, t.y, F, type);
    E.salles.set(r.cle, r);
    for (const [x, y] of modulesDe(r)) grille.set(cleDe(x, y), r);
    s.portes.push({ cote: e.cote, pos: e.pos, vers: r.cle, module: e.module });
    const c = OPPOSE[e.cote];
    r.portes.push({ cote: c, pos: posPorte(cfg, c, vx - r.x, vy - r.y), vers: s.cle, module: [vx, vy] });
    return r;
  };
  // Les portes du départ : chacune sur un côté différent
  for (const c of [...COTES].sort(() => Math.random() - 0.5).slice(0, n)) {
    const places = libres(depart).filter((e) => e.cote === c);
    if (places.length) accrocher(depart, places[Math.floor(Math.random() * places.length)], empreinte(tirerPoids(cfg.salle.empreintes)));
  }
  // On fait pousser l'arbre : une salle au hasard (pas le départ : le dé a
  // fixé ses portes) gagne une voisine derrière une place de porte libre
  const max = cfg.salle.portesMax;
  for (let essai = 0; essai < 3000 && E.salles.size < total - nSpeciales; essai++) {
    const liste = [...E.salles.values()].filter((s) => s !== depart && s.portes.length < max);
    if (!liste.length) break;
    const s = liste[Math.floor(Math.random() * liste.length)];
    const places = libres(s);
    if (!places.length) continue;
    accrocher(s, places[Math.floor(Math.random() * places.length)], empreinte(tirerPoids(cfg.salle.empreintes)));
  }
  // Une salle spéciale accrochée à l'une des `hotes` (dans l'ordre) ; à
  // défaut, un cul-de-sac rectangulaire (pas le départ) change de type
  const speciale = (type, hotes, noms) => {
    for (const s of hotes)
      for (const e of libres(s).sort(() => Math.random() - 0.5)) {
        const r = accrocher(s, e, empreinte(tirerPoids(noms)), type);
        if (r) return r;
      }
    const fonds = [...E.salles.values()].filter((s) => s.type === 'combat' && !s.manque && s.portes.length === 1);
    const t = fonds.sort((a, b) => b.distance - a.distance)[0];
    if (t) t.type = type;
    return t;
  };
  // Distances depuis le départ
  const mesurer = () => {
    const file = [depart];
    const vues = new Set([depart.cle]);
    while (file.length) {
      const s = file.shift();
      for (const p of s.portes) {
        if (vues.has(p.vers)) continue;
        vues.add(p.vers);
        const t = E.salles.get(p.vers);
        t.distance = s.distance + 1;
        file.push(t);
      }
    }
  };
  mesurer();
  const combats = () => [...E.salles.values()].filter((s) => s.type === 'combat');
  // Le boss au plus loin ; puis salle dorée et trésors, derrière des salles au hasard
  const salleBoss = speciale('boss', combats().sort((a, b) => b.distance - a.distance), cfg.salle.boss);
  if (salleBoss) salleBoss.boss = bossDeLEtage(m);
  const auHasard = () => combats().sort((a, b) => (a.portes.length >= max) - (b.portes.length >= max) || Math.random() - 0.5); // (d'abord celles qui ont de la place)
  if (doree) speciale('or', auHasard(), { '1x1': 1 });
  for (let i = 0; i < cfg.etage.tresors; i++) speciale('tresor', auHasard(), { '1x1': 1 });
  // Coffre (fermé à clé) et salle de repos : des 1 × 1 en culs-de-sac aussi
  const SP = cfg.salles;
  if (Math.random() < SP.coffre.chance) {
    const r = speciale('coffre', auHasard(), { '1x1': 1 });
    if (r) r.verrou = true;
  }
  if (E.numero >= SP.repos.etage && Math.random() < SP.repos.chance) speciale('repos', auHasard(), { '1x1': 1 });
  if (SP.croupier && E.numero >= SP.croupier.etage && Math.random() < SP.croupier.chance) speciale('croupier', auHasard(), { '1x1': 1 });
  mesurer();
  // Mini-boss et défi : des salles de combat d'au moins deux modules (pas en L)
  const grandes = (min) => combats().filter((s) => !s.manque && s.l * s.h >= 2 && s.distance >= min).sort(() => Math.random() - 0.5);
  if (Math.random() < SP.chef.chance) {
    const s = grandes(SP.chef.distance)[0];
    if (s) {
      s.type = 'chef';
      s.chef = sorteChef(m);
    }
  }
  if (Math.random() < SP.defi.chance) {
    const s = grandes(1)[0];
    if (s) s.type = 'defi';
  }
  // La clé du coffre : à la fin du combat d'une autre salle (sinon, pas de verrou)
  for (const c of [...E.salles.values()].filter((s) => s.verrou)) {
    const k = combats().filter((s) => s.distance >= 1 && !s.gardeCle).sort(() => Math.random() - 0.5)[0];
    if (k) k.gardeCle = true;
    else c.verrou = false;
  }
  E.cles = 0;
  // Leurs objets attendent chacun dans un carton (jeu/carton.js)
  const T = cfg.salle.tuile;
  const carton = (s, o, dx, dy) => (s.meubles ??= []).push(nouveauCarton(cfg, (s.taille[0] * T) / 2 + dx, (s.taille[1] * T) / 2 + dy, [o]));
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
    if (s.type === 'coffre') {
      const a = tirerArme(m);
      if (a >= 0) carton(s, objet('arme', 0, 0, a), 0, -10);
      carton(s, objet('soin', 0, 0, soinAuHasard(cfg)), -50, 14);
      carton(s, objet('soin', 0, 0, soinAuHasard(cfg)), 50, 14);
    }
    // Salle de repos : le fauteuil contre le mur du haut, sur le côté (la
    // porte du haut, s'il y en a une, est au milieu)
    if (s.type === 'repos') {
      const cote = Math.random() < 0.5 ? -1 : 1;
      const f = nouveauDecor('fauteuil', (s.taille[0] * T) / 2 + cote * 84, 0, -Math.PI / 2);
      f.sorte = 'repos';
      f.utilise = false;
      (s.meubles ??= []).push(f);
      // et l'établi de l'autre côté (on y améliore ses armes)
      s.meubles.push(nouvelEtabli((s.taille[0] * T) / 2 - cote * 86, 0, 0, 'bas'));
    }
    // La table du croupier, au milieu (jeu/croupier.js)
    if (s.type === 'croupier') (s.meubles ??= []).push(nouvelleTable((s.taille[0] * T) / 2, (s.taille[1] * T) / 2 + 4));
  }
  // Formes : tirées une fois les portes connues (les cases devant restent libres)
  for (const s of E.salles.values())
    if (!s.masque) {
      s.masque = formerSalle(cfg, s, s.portes, cfg[m.etage.decor]?.formes);
      s.masque.numero = m.etage.numero;
      // La salle de pause (repos) : meublée (jeu/ruine.js) ; le service de
      // l'étage (tour de bureaux : CONFIG.archives…) : ses murs et son sol,
      // les cartons restent les seuls obstacles ; ou certaines en ville en
      // ruine (CONFIG.ruine) : décor et obstacles
      const service = m.etage.decor ?? serviceDe(cfg, m.etage.numero);
      let cartons = true;
      if (s.type === 'repos' && cfg.sallePause.actif && !m.etage.decor) amenagerPause(cfg, s);
      else if (service) s.masque.decor = service;
      else if (Math.random() < cfg.ruine.part) {
        amenagerRuine(cfg, s);
        cartons = false;
      }
      // Le casino : ses meubles (jeu/mobilier.js), avant les cartons
      if (service === 'casino') meublerCasino(cfg, s, m.etage.numero);
      // Les combats : des piles de cartons, pour se couvrir (jeu/couverture.js)
      if (cartons && (s.type === 'combat' || s.type === 'defi' || s.type === 'chef')) poserCouvertures(cfg, s);
    }
  // Herbes en pot (CONFIG.herbes) : dans certaines salles de combat, près d'un mur
  for (const s of E.salles.values()) {
    if (s.type !== 'combat' || Math.random() >= cfg.herbes.chance) continue;
    const p = placeContreMur(s.masque, s.portes);
    if (p) s.objets.push(objet('soin', p[0] - (s.taille[0] * T) / 2, p[1] - (s.taille[1] * T) / 2, tirerPoids(cfg.herbes.poids)));
  }
  // La porte au scotch vers les Backrooms (jeu/scotch.js), parfois
  poserScotchEtage(cfg, E);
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
      const devant = portes.some((p) => {
        const k = p.pos / M.T;
        if (p.cote === 'haut' || p.cote === 'bas') return Math.abs(c + 0.5 - k) < 4 && (p.cote === 'haut' ? r < 5 : r > M.ny - 5);
        return Math.abs(r + 0.5 - k) < 4 && (p.cote === 'gauche' ? c < 5 : c > M.nx - 5);
      });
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
  if (s.type === 'boss' || s.type === 'or' || s.type === 'coffre') return s.type;
  if (m.etage.revele || s.visitee) return s.type === 'depart' ? 'depart' : s.type;
  return 'inconnu';
}

// Portes affichées de la salle actuelle (fermées tant qu'elle n'est pas vidée)
function portesSalle(m, ouvertes) {
  const d = m.salle.descr;
  m.salle.portes = d.portes.map((p) => {
    const vers = m.etage.salles.get(p.vers);
    const verrou = !!vers.verrou; // (fermée à clé : elle reste close)
    return { cote: p.cote, pos: p.pos, vers: vers.cle, sorte: sorteDe(m, vers), doree: vers.type === 'or', verrou, revelee: true, ouverture: ouvertes && !verrou ? 1 : 0, cible: ouvertes && !verrou ? 1 : 0 };
  });
}

function ouvrirPortes(m) {
  for (const p of m.salle.portes) if (!p.verrou) p.cible = 1;
  if (m.salle.portes.length) m.evenements.push({ type: 'porteOuvre' });
  m.salle.etat = 'ouverte';
  m.salle.t = 0;
}

// Sorte d'un ennemi ordinaire de l'étage : le bestiaire de sa zone
// (CONFIG.zones), sinon CONFIG.etage.bestiaire ; et s'il est élite
function sorteAuHasard(m) {
  const Z = zoneDe(m.cfg, m.etage.numero);
  if (Z?.bestiaire) return tirerPoids(Z.bestiaire);
  const B = m.cfg.etage.bestiaire;
  const poids = {};
  for (const [sorte, b] of Object.entries(B)) if (m.etage.numero >= b.etage) poids[sorte] = b.poids;
  return tirerPoids(poids);
}
// Le boss de l'étage : un de ceux de sa zone, parmi les moins vaincus de
// la partie (m.stats.boss)
function bossDeLEtage(m) {
  const liste = zoneDe(m.cfg, m.etage.numero)?.boss ?? ['boss'];
  const vus = m.stats?.boss ?? [];
  const fois = (s) => vus.filter((v) => v === s).length;
  const min = Math.min(...liste.map(fois));
  const L = liste.filter((s) => fois(s) === min);
  return L[Math.floor(Math.random() * L.length)];
}
function eliteAuHasard(m) {
  const El = m.cfg.ennemis.elite;
  return Math.random() < Math.min(El.max, El.chance + (m.etage.numero - 1) * El.parEtage);
}
// Sorte du mini-boss d'un étage : une de celles qui ont une taille de chef
// (CONFIG.salles.chef.taille), à partir de leur étage du bestiaire
function sorteChef(m) {
  const B = m.cfg.etage.bestiaire;
  const tailles = m.cfg.salles.chef.taille;
  const Z = zoneDe(m.cfg, m.etage.numero);
  const liste = Z?.chefs ? Z.chefs.filter((s) => tailles[s]) : Object.keys(tailles).filter((s) => m.etage.numero >= (B[s]?.etage ?? 1));
  return liste[Math.floor(Math.random() * liste.length)];
}

// La place libre (3 × 3 cases de sol) la plus proche du milieu de la salle
function placeAuMilieu(m) {
  const M = m.salle.masque;
  const cx = M.nx / 2;
  const cy = M.ny / 2;
  let meilleure = null;
  let dmin = Infinity;
  for (let r = 2; r < M.ny - 2; r++)
    for (let c = 2; c < M.nx - 2; c++) {
      let ok = true;
      for (let dr = -2; dr <= 2 && ok; dr++) for (let dc = -2; dc <= 2; dc++) if (!solEn(M, c + dc, r + dr)) ok = false;
      const d = Math.hypot(c + 0.5 - cx, (r + 0.5 - cy) * 1.4);
      if (ok && d < dmin) {
        dmin = d;
        meilleure = [(c + 0.5) * M.T, (r + 0.5) * M.T];
      }
    }
  return meilleure ?? placeLibre(m, 0);
}

// Où poser un choix d'atouts, près de (x, y) (un carton, la trappe) : une
// rangée de sol libre juste dessous ou dessus, sinon une place au hasard
function placeChoix(m, x, y) {
  const M = m.salle.masque;
  const libreEn = (px, py) => {
    for (let dx = -56; dx <= 56; dx += 8) for (let dy = -10; dy <= 6; dy += 8) if (!solEn(M, Math.floor((px + dx) / M.T), Math.floor((py + dy) / M.T))) return false;
    return true;
  };
  for (const dy of [50, -46, 70, -66]) if (libreEn(x, y + dy)) return [x, y + dy];
  return placeLibre(m, 0);
}

// Défi : on survit jusqu'à la fin du compte à rebours (majSalle, 'defi')
function lancerDefi(m) {
  const cfg = m.cfg;
  const D = cfg.salles.defi;
  const S = m.salle;
  const n0 = m.etage.numero;
  S.chrono = S.chronoMax = D.duree + (n0 - 1) * D.parEtage;
  S.vague = 0.4;
  S.mult = { pv: 1 + (n0 - 1) * cfg.etage.pvParEtage, vitesse: 1, tir: 1, etage: n0 };
  S.renforts = null;
  S.etat = 'defi';
  S.t = 0;
}

// Mini-boss : lui au milieu, son escorte autour
function lancerChef(m) {
  const cfg = m.cfg;
  const S = m.salle;
  const n0 = m.etage.numero;
  const mult = { pv: (1 + (n0 - 1) * cfg.etage.pvParEtage) * pression(m), vitesse: 1, tir: 1, etage: n0 };
  const [x, y] = placeAuMilieu(m);
  const chef = creerChef(cfg, S.descr.chef ?? 'jeton', x, y, mult);
  chef.t = -0.3;
  m.ennemis.push(chef);
  const escorte = cfg.salles.chef.escorte + Math.floor((n0 - 1) / 2);
  faireApparaitre(m, Array.from({ length: escorte }, () => ({ sorte: sorteAuHasard(m), elite: false })), mult);
  S.renforts = null;
  S.difficulte = null;
  S.etat = 'combat';
  S.t = 0;
}

// Défi en cours : des groupes arrivent de plus en plus vite ; le temps
// écoulé, ils tombent tous et le gros carton de billets tombe du plafond
function majDefi(m, dt) {
  const D = m.cfg.salles.defi;
  const S = m.salle;
  const d = S.descr;
  const n0 = m.etage.numero;
  S.chrono -= dt;
  const u = 1 - Math.max(0, S.chrono) / S.chronoMax; // (0 au début, 1 à la fin)
  S.vague -= dt;
  if (S.vague <= 0 && S.chrono > 1.5) {
    S.vague = D.cadence[0] + (D.cadence[1] - D.cadence[0]) * u;
    const vivants = m.ennemis.filter((e) => e.etat !== 'meurt').length;
    const n = Math.min(D.max + n0 - 1 - vivants, Math.round(D.groupe[0] + (D.groupe[1] - D.groupe[0]) * u));
    if (n > 0) faireApparaitre(m, Array.from({ length: n }, () => ({ sorte: sorteAuHasard(m), elite: eliteAuHasard(m) })), S.mult);
  }
  if (S.chrono > 0) return;
  // Fini : tous tombent d'un coup (sans billets : la récompense est le carton)
  for (const e of m.ennemis) {
    if (e.etat === 'meurt') continue;
    e.pv = 0;
    e.etat = 'meurt';
    e.t = 0;
  }
  m.evenements.push({ type: 'ennemiMeurt' });
  const C = D.carton;
  const [x, y] = placeAuMilieu(m);
  const argent = { sorte: 'argent', valeur: D.argent + (n0 - 1) * D.argentParEtage, billets: D.billets };
  (d.meubles ??= []).push(cartonDuCiel(m.cfg, x, y, [argent, objet('munitions', 0, 0)], { modele: C.modele, echelle: C.echelle, pv: C.pv, chute: C.chute, tirSeul: true }));
  pourChaque(m, (P) => nombre(m, P.joueur.x, P.joueur.y - 34, 'SURVÉCU !', '#ffb347'));
  d.videe = true;
  S.chrono = null;
  S.etat = 'videe';
  S.t = 0;
  m.evenements.push({ type: 'salleVidee' });
}

// Porte du coffre : un héros debout s'en approche, l'équipe a une clé → elle s'ouvre
function deverrouiller(m) {
  const S = m.salle;
  if (!(m.etage.cles > 0)) return;
  for (const p of S.portes) {
    if (!p.verrou) continue;
    const [px, py] = { haut: [p.pos, 0], bas: [p.pos, S.H], gauche: [0, p.pos], droite: [S.W, p.pos] }[p.cote];
    const P = m.joueurs.find((Q) => !Q.aTerre && Math.hypot(Q.joueur.x - px, Q.joueur.y - py) < 36);
    if (!P) continue;
    m.etage.cles -= 1;
    p.verrou = false;
    p.cible = 1;
    m.etage.salles.get(p.vers).verrou = false;
    nombre(m, P.joueur.x, P.joueur.y - 34, 'Coffre ouvert', '#c9d1d9');
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      particule(m, { x: px, y: py, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60, vie: 0.45, couleur: i % 2 ? '#c9d1d9' : '#ffffff', frein: 4 });
    }
    m.evenements.push({ type: 'porteOuvre' });
    if (!(m.etage.cles > 0)) return;
  }
}

// Lance le combat de la salle ; F : face de difficulté (ou rien)
function lancerCombat(m, F = null) {
  const cfg = m.cfg;
  const P = cfg.etage;
  const S = m.salle;
  const d = S.descr;
  const j = m.joueur;
  const n0 = m.etage.numero;
  const mult = { pv: (1 + (n0 - 1) * P.pvParEtage) * (F?.pv ?? 1) * pression(m), vitesse: F?.vitesse ?? 1, tir: F?.tir ?? 1, etage: n0 };
  let n = 1;
  if (d.type === 'boss') {
    // (le boss de l'étage : d.boss ; ses PV montent à chaque étage, CONFIG.partie)
    const sorte = d.boss ?? 'boss';
    m.ennemis.push(creerEnnemi(cfg, sorte, S.W / 2, S.H * (cfg.ennemis[sorte].fixe ? 0.32 : 0.38), { ...mult, pv: (1 + (n0 - 1) * (cfg.partie?.pvBoss ?? 0.35)) * pression(m) }));
  } else {
    const sol = S.masque.sol.reduce((a, v) => a + v, 0);
    const k = (sol / P.surface) ** P.densite; // (plus de sol, plus d'ennemis)
    n = Math.max(1, Math.round((P.ennemis + Math.max(0, d.distance - 1) + (n0 - 1) * 2 + (F?.ennemis ?? 0)) * k * (F?.fois ?? 1)));
    // Élites : un petit risque pour chacun (plus haut à chaque étage), et
    // celles qu'impose le dé
    let imposees = F?.elites ?? 0;
    const prevus = [];
    for (let i = 0; i < n; i++) prevus.push({ sorte: sorteAuHasard(m), elite: imposees-- > 0 || eliteAuHasard(m) });
    // Une grande troupe arrive en deux fois : les renforts quand la moitié
    // de la première vague est tombée (CONFIG.etage.renforts)
    const R = P.renforts;
    const vague = R && n >= R.des ? Math.ceil(n * (1 - R.part)) : n;
    faireApparaitre(m, prevus.slice(0, vague), mult);
    S.renforts = vague < n ? { liste: prevus.slice(vague), mult, seuil: Math.floor(vague * R.seuil) } : null;
  }
  S.difficulte = F;
  S.etat = 'combat';
  S.t = 0;
  if (d.type === 'combat') proposerMise(m, n);
}

// La maison suit la main des héros : × les PV des ennemis selon le nombre
// de niveaux d'atouts de l'équipe (CONFIG.etage.pvParAtout)
function pression(m) {
  const n = Object.values(m.atouts ?? {}).reduce((a, v) => a + v, 0);
  return 1 + n * (m.cfg.etage.pvParAtout ?? 0);
}

// Des ennemis ([{ sorte, elite }]) apparaissent en cascade, loin des héros.
// Un rat arrive avec sa bande (CONFIG.ennemis.rat.bande, +1 tous les 2
// étages), serrée autour de lui ; une bande n'a pas d'élite.
function faireApparaitre(m, liste, mult) {
  let k = 0;
  for (const { sorte, elite } of liste) {
    const [x, y] = placeLibre(m, 120);
    const E = m.cfg.ennemis[sorte];
    const n = E.bande ? E.bande + Math.floor((m.etage.numero - 1) / 2) : 1;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const [ex, ey] = i ? [x + Math.cos(a) * 14, y + Math.sin(a) * 10] : [x, y];
      const e = creerEnnemi(m.cfg, sorte, ex, ey, { ...mult, elite: elite && n === 1, affixe: elite && n === 1 ? affixeAuHasard(m) : null });
      if (i && !libre(m, ex, ey, E.rayon)) [e.x, e.y] = [x, y];
      e.t = -k++ * (n > 1 ? 0.05 : 0.15); // apparitions en cascade
      m.ennemis.push(e);
    }
  }
}

// Affixe d'une élite (CONFIG.ennemis.elite.affixes), à partir de son étage
function affixeAuHasard(m) {
  const A = m.cfg.ennemis.elite.affixes;
  if (m.etage.numero < A.etage) return null;
  const noms = Object.keys(A).filter((k) => k !== 'etage');
  return noms[Math.floor(Math.random() * noms.length)];
}

// Nom des salles spéciales (bannière en arrivant, carte de l'étage)
export const TITRES = (cfg, d) => ({ tresor: 'TRÉSOR', or: 'SALLE DORÉE', boss: cfg.ennemis[d.boss ?? 'boss']?.nom ?? 'BOSS', defi: 'DÉFI', chef: cfg.salles.chef.noms[d.chef] ?? 'CHEF', coffre: 'COFFRE', repos: 'REPOS', croupier: 'CROUPIER', depart: 'DÉPART' });

// Voyage rapide (carte de l'étage, main.js) : on peut se téléporter dans une
// salle déjà vidée, depuis une salle elle-même vidée (portes ouvertes), si
// personne ne descend ni ne tombe et que la partie n'est pas perdue
export function peutVoyager(m, cle) {
  const E = m.etage;
  const d = E.salles.get(cle);
  if (!d || E.planque || cle === E.cle || !d.visitee || !d.videe || d.verrou) return false;
  return m.salle.etat === 'ouverte' && !m.perdu && !m.salle.demande && !m.joueurs.some((P) => P.aTerre || champ(m, P, 'descente') || champ(m, P, 'chute'));
}

// Le héros arrive dans la salle `cle` par le côté `entree` (null en début
// d'étage, ou par téléportation : `teleporte`), depuis la salle actuelle :
// par la porte qui y mène
export function entrerSalle(m, cle, entree, teleporte = false) {
  const depuis = m.etage.cle;
  const d = m.etage.salles.get(cle);
  const W = d.masque.nx * d.masque.T; // (la planque n'a pas la taille des salles)
  const H = d.masque.ny * d.masque.T;
  m.etage.cle = cle;
  d.visitee = true;
  m.salle = { W, H, masque: d.masque, champ: null, descr: d, entree, etat: d.videe ? 'ouverte' : 'debut', t: 0, portes: [], demande: null, difficulte: null };
  for (const k of ['ennemis', 'projectiles', 'balles', 'douilles', 'particules', 'nombres', 'eclairs', 'effets', 'billets', 'flaques', 'flammes', 'alertes', 'rayons', 'nuages', 'singularites']) m[k] = [];
  for (const P of m.joueurs) P.joueur.gilet = false; // (atout : un coup ignoré par salle)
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
  const arrivee = entree ? m.salle.portes.find((p) => p.cote === entree && p.vers === depuis) : null;
  if (arrivee && !d.videe) arrivee.ouverture = 1;
  // Tout le groupe arrive ensemble, côte à côte (en travers de la porte)
  const q = arrivee?.pos;
  const place = teleporte ? placeAuMilieu(m) : { haut: [q ?? W / 2, 22], bas: [q ?? W / 2, H - 14], gauche: [18, (q ?? H / 2) + 8], droite: [W - 18, (q ?? H / 2) + 8] }[entree] ?? [W / 2, H * 0.72];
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
  const titres = TITRES(m.cfg, d);
  const nom = m.etage.decor && m.etage.decor !== m.cfg.etage.decor ? m.cfg[m.etage.decor]?.nom : `ÉTAGE ${m.etage.numero}`; // (les Backrooms : NIVEAU 0)
  if (d.type === 'planque') m.banniere = { titre: m.cfg.planque.nom, sous: m.cfg.planque.nom, t: 0 };
  else if (teleporte) m.banniere = { titre: nom, sous: d.type !== 'combat' ? titres[d.type] : null, t: 0 };
  // (en début d'étage : le nom de sa zone sous ÉTAGE n)
  else m.banniere = { titre: nom, sous: d.videe ? null : entree ? titres[d.type] : (!m.etage.decor || m.etage.decor === m.cfg.etage.decor) && zoneDe(m.cfg, m.etage.numero)?.nom || nom, boss: d.type === 'boss' && !d.videe && !!entree, t: 0 };
  // Téléporté : une gerbe verte autour de chacun
  if (teleporte)
    for (const P of m.joueurs)
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        particule(m, { x: P.joueur.x + Math.cos(a) * 14, y: P.joueur.y - 8 + Math.sin(a) * 8, vx: Math.cos(a) * 30, vy: -40 - Math.random() * 40, vie: 0.6, couleur: i % 2 ? m.cfg.interface.vert : '#ffffff', frein: 2 });
      }
}

export function appliquerDestin(m, genre, face) {
  const S = m.salle;
  S.demande = null;
  if (genre === 'difficulte') {
    let F = m.cfg.destin.difficulte[face - 1];
    // Maudit à la machine à sous (jeu/machine.js) : des élites en plus
    if (m.maudit > 0) {
      const X = m.cfg.machine.malediction;
      m.maudit--;
      F = { ...F, elites: (F.elites ?? 0) + X.elites, ennemis: (F.ennemis ?? 0) + X.ennemis };
      pourChaque(m, (P) => nombre(m, P.joueur.x, P.joueur.y - 46, `MAUDIT : +${X.elites} ELITES`, '#b48ee0'));
    }
    lancerCombat(m, F);
  }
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
  let R = { coeur: ['+1 cœur', '#ff7aa2'], coeurMax: ['+1 cœur max', '#f4d58d'], jauge: ['Jauge pleine', '#f4d58d'], extension: ['Mallette agrandie', m.cfg.interface.vert], cle: ['Clé du coffre', '#c9d1d9'] }[o.sorte];
  if (o.sorte === 'munitions' || o.sorte === 'munitionsDemi') {
    R = ramasserMunitions(m, o); // (personne n'en a besoin : on la laisse)
    if (!R) return;
  } else if (o.sorte === 'cle') m.etage.cles = (m.etage.cles ?? 0) + 1;
  else if (o.sorte === 'extension') {
    const avant = modele(m.cfg, m.mallette);
    if (!agrandir(m.cfg, m.mallette)) R[0] = 'Mallette au maximum';
    else if (modele(m.cfg, m.mallette) !== avant) R[0] = modele(m.cfg, m.mallette).nom + ' !';
  } else if (o.sorte === 'coeur') {
    if (j.pv >= j.pvMax) return; // on le laisse pour plus tard
    j.pv += 1;
  } else if (o.sorte === 'coeurMax') {
    j.pvMax += 1;
    j.pv += 1;
  } else if (o.sorte === 'jauge') m.charge = m.cfg.de.charge;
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
  if (m.annonce && (m.annonce.t += dt) > 3) m.annonce = null;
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
      if (o.sorte === 'arme' || o.sorte === 'soin' || o.sorte === 'accessoire' || o.sorte === 'atout') {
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
      if (d.type === 'tresor' || d.type === 'or' || d.type === 'coffre' || d.type === 'repos' || d.type === 'croupier') {
        d.videe = true;
        ouvrirPortes(m);
      } else if (d.type === 'combat') {
        S.etat = 'destin';
        S.demande = 'difficulte';
      } else if (d.type === 'defi') lancerDefi(m);
      else if (d.type === 'chef') lancerChef(m);
      else lancerCombat(m); // départ, boss
      break;
    case 'defi':
      majDefi(m, dt);
      break;
    case 'combat':
      majMise(m, dt); // (la mise : l'offre qui expire, le défi qui casse)
      // Renforts : quand il ne reste que `seuil` ennemis de la première vague
      if (S.renforts && m.ennemis.filter((e) => e.etat !== 'meurt').length <= S.renforts.seuil) {
        faireApparaitre(m, S.renforts.liste, S.renforts.mult);
        S.renforts = null;
        pourChaque(m, (P) => nombre(m, P.joueur.x, P.joueur.y - 34, 'RENFORTS !', '#ff4d5e'));
        m.evenements.push({ type: 'porteFerme' });
      }
      if (S.t > 0.5 && !S.renforts && !ennemisVivants(m)) {
        d.videe = true;
        reglerMise(m); // (une mise tenue paie)
        // Boss vaincu : la mallette de chacun grandit
        if (d.type === 'boss') pourChaque(m, (P) => agrandir(m.cfg, m.mallette) && nombre(m, P.joueur.x, P.joueur.y - 34, 'Mallette agrandie', m.cfg.interface.vert));
        // Munitions (CONFIG.munitions) : une caisse de temps en temps ; une
        // pleine à coup sûr après un boss
        const caisse = d.type === 'boss' ? 'pleine' : d.type === 'combat' ? tirerCaisse(m) : null;
        if (caisse) {
          const [x, y] = placeLibre(m, 0);
          poserCaisse(m, x, y, caisse === 'demi');
        }
        // Cœur (la couleur de la main de poker) : un cœur de temps en temps
        if (d.type !== 'boss' && Math.random() < bonusCouleur(mainEquipe(m), m.cfg).soin) {
          const [x, y] = placeLibre(m, 0);
          const o = objet('coeur', x - S.W / 2, y - S.H / 2);
          Object.assign(o, { x, y });
          d.objets.push(o);
          m.objets = d.objets;
        }
        if (d.type === 'combat' && Math.random() < m.cfg.butin.soinCombat) {
          const [x, y] = placeLibre(m, 0);
          const o = objet('soin', x - S.W / 2, y - S.H / 2, 'spray');
          Object.assign(o, { x, y });
          d.objets.push(o);
          m.objets = d.objets;
        }
        // Mini-boss vaincu : un carton tombe du plafond, une arme dedans
        if (d.type === 'chef') {
          const a = tirerArme(m);
          const o = a >= 0 ? objet('arme', 0, 0, a) : objet('soin', 0, 0, soinAuHasard(m.cfg));
          const [x, y] = placeAuMilieu(m);
          (d.meubles ??= []).push(cartonDuCiel(m.cfg, x, y, [o, objet('munitions', 0, 0)]));
          poserChoix(m, ...placeChoix(m, x, y));
        }
        // La salle qui garde la clé du coffre la lâche
        if (d.gardeCle) {
          d.gardeCle = false;
          const [x, y] = placeLibre(m, 0);
          const o = objet('cle', x - S.W / 2, y - S.H / 2);
          Object.assign(o, { x, y });
          d.objets.push(o);
          m.objets = d.objets;
          pourChaque(m, (P) => nombre(m, P.joueur.x, P.joueur.y - 34, 'UNE CLÉ !', '#c9d1d9'));
        }
        S.etat = 'videe';
        S.t = 0;
        m.evenements.push({ type: 'salleVidee' });
      }
      break;
    case 'videe':
      if (d.type === 'boss') {
        // Boss vaincu : la trappe sort du sol au milieu de la salle, les
        // portes se rouvrent (on peut revenir sur ses pas avant de descendre).
        // Au dernier étage (CONFIG.partie) : la victoire, pas de trappe
        if (S.t < 1.6 || m.perdu || m.victoire) break;
        if (m.cfg.partie && m.etage.numero >= m.cfg.partie.etages && m.etage.decor !== 'backrooms') {
          gagner(m);
          break;
        }
        d.meubles = [nouvelleTrappe(S.W / 2, S.H / 2 + 10, true)];
        poserChoix(m, ...placeChoix(m, S.W / 2, S.H / 2 + 10));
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
      deverrouiller(m);
      // Franchir une porte ouverte (un joueur passe : tout le groupe suit)
      for (const p of S.portes) {
        if (p.ouverture < 0.8) continue;
        for (const P of m.joueurs) {
          const q = P.joueur;
          const enX = Math.abs(q.x - p.pos) < PORTE.large;
          const enY = Math.abs(q.y - p.pos) < PORTE.haute;
          const dehors = { haut: q.y < -3 && enX, bas: q.y > S.H + 3 && enX, gauche: q.x < -3 && enY, droite: q.x > S.W + 3 && enY }[p.cote];
          if (dehors) m.sortie = p;
        }
      }
      break;
    }
  }
}

// La partie est gagnée (le boss du dernier étage) : l'écran de fin et ses
// chiffres (m.stats : temps, ennemis abattus, boss, argent ramassé)
function gagner(m) {
  const St = (m.stats ??= {});
  St.fin = m.temps;
  m.victoire = { t: 0 };
  m.evenements.push({ type: 'victoire' });
}
