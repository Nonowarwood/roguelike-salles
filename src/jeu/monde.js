// Le monde d'une salle : le héros, son arme, les mannequins, les balles et
// les petits effets. `evenements` : ce qui s'est passé pendant l'image (sons,
// secousses), vidé par main.js.

import { majScotch } from './scotch.js';
import { creerJoueur, majJoueur } from './joueur.js';
import { creerArme, majArme } from './arme.js';
import { majMannequin, toucherMannequin, mannequinTouchable } from './mannequin.js';
import { particule, majParticules, impact, douille } from './particules.js';
import { majEnnemis, majProjectiles, toucherEnnemi, ennemiTouchable, gabarit } from './ennemis.js';
import { majSalle } from './etage.js';
import { entrerPlanque, majMeubles } from './planque.js';
import { murEn } from './forme.js';
import { boiteCarton, toucherCarton } from './carton.js';
import { couvertureEn } from './couverture.js';
import { armesDe } from './mallette.js';
import { majArgent } from './argent.js';
import { majCouteau } from './couteau.js';
import { creerFiche, contexte, pourChaque, majATerre } from './joueurs.js';
import { piloter, apresCoup, degatsBalle, finEffets, apresRebond, majEffets } from './effets-tir.js';
import { majSynergies } from './synergies.js';
import { compter } from './bilan.js';

// Une partie : le héros, dans la planque (jeu/planque.js), avant l'étage 1.
// Les joueurs (jeu/joueurs.js) : m.joueurs ; m.joueur, m.arme, m.mallette,
// m.charge… sont ceux du joueur courant (contexte).
export function creerMonde(cfg) {
  // (on commence dans la planque)
  const W = cfg.planque.taille[0] * cfg.salle.tuile;
  const H = cfg.planque.taille[1] * cfg.salle.tuile;
  const P0 = creerFiche(cfg, 0, 'J1', W / 2, Math.round(H * 0.72));
  const m = {
    cfg,
    salle: { W, H },
    temps: 0,
    joueurs: [P0],
    P: null,
    mannequins: [], // cibles du stand de tir (planque)
    balles: [],
    douilles: [],
    particules: [],
    nombres: [],
    eclairs: [], // éclairs de bouche ({ x, y, angle, t, genre } : rendu/tirs.js)
    impacts: [], // impacts des tirs (jeu/particules.js impact)
    effets: [], // fumées et poussière animées
    evenements: [],
    ennemis: [],
    projectiles: [], // bulles des ennemis
    objets: [], // cœurs et jauges à ramasser
    banniere: null, // nom de la salle en arrivant
    annonce: null, // en grand au milieu : une main de poker, une mise ({ titre, sous, couleur, t })
    perdu: null,
    victoire: null, // la partie gagnée (le boss du dernier étage : jeu/etage.js)
    // Les chiffres de la partie (écrans de fin) : début (m.temps en quittant
    // la planque au 1er étage), fin, ennemis abattus, boss vaincus (sortes), $ ramassés
    // (et pour le bilan, jeu/bilan.js : tirs et touches, coups reçus, mises,
    // meilleure main, ce qui a eu l'équipe)
    stats: { debut: null, fin: null, abattus: 0, boss: [], argent: 0, tirs: 0, touches: 0, coups: 0, mises: { gagnees: 0, perdues: 0 }, main: 0, mainNom: null, cause: null },
    alertes: [], // ce qui va tomber du plafond (attaques des boss : jeu/ennemis.js)
    maudit: 0, // salles de combat maudites à venir (la machine à sous : jeu/machine.js)
    sortie: null,
    secousse: 0,
    gel: 0, // hitstop : le monde se fige un instant (coup fatal, blessure)
    coup: { x: 0, y: 0 }, // recul de la caméra, dans l'axe du dernier tir
    ondes: [], // ondes de choc (morts d'ennemis) : { x, y, t, r, couleur }
    rayons: [], // tracés des rayons instantanés (Lance-rayon) : { pts, t, teinte }
    nuages: [], // nuages toxiques (Carabine toxique : jeu/effets-tir.js)
    singularites: [], // trous qui attirent les ennemis (Aimant : jeu/effets-tir.js)
    argent: 0, // la cagnotte de l'équipe, en $ (jeu/argent.js)
    billets: [], // billets au sol, lâchés par les ennemis
    recoil: null,
    armesVues: new Set(), // armes déjà posées dans un trésor de la partie
    atouts: {}, // atouts de l'équipe (jeu/atouts.js) : { ref: nombre }
    flaques: [], // flaques toxiques des élites (jeu/ennemis.js)
    // Du joueur courant (jeu/joueurs.js) : chance (effet du dé en cours),
    // charge (jauge du dé), aPortee (objet au sol qu'on peut prendre),
    // interactif (meuble à portée), essai (arme d'un présentoir), descente
    // (par la trappe), chute (du plafond en arrivant)
  };
  contexte(m, P0);
  m.arme.choix = armesDe(m)[0] ?? 0;
  entrerPlanque(m);
  return m;
}

// commandes : { [id du joueur]: commandes de l'image (voir main.js) } ; un
// joueur sans commandes ne bouge pas et garde sa visée
export function majMonde(m, dt, commandes) {
  m.temps += dt;
  m.secousse = Math.max(0, m.secousse - dt * 14);
  const kc = Math.exp(-16 * dt);
  m.coup.x *= kc;
  m.coup.y *= kc;
  for (const o of m.ondes) o.t += dt;
  m.ondes = m.ondes.filter((o) => o.t < 0.3);
  for (const r of m.rayons ?? []) r.t += dt;
  m.rayons = (m.rayons ?? []).filter((r) => r.t < m.cfg.tirs.rayon);
  // Hitstop : tout se fige quelques images (le coup se sent)
  if (m.gel > 0) {
    m.gel -= dt;
    return;
  }
  if (m.perdu) m.perdu.t += dt;
  if (m.victoire) m.victoire.t += dt;
  pourChaque(m, (P) => {
    const j = P.joueur;
    j.blesse = Math.max(0, j.blesse - dt);
    const c = commandes[P.id] ?? P.dernieres ?? { dx: 0, dy: 0, cx: j.x + 1, cy: j.y - 11 };
    P.dernieres = { dx: 0, dy: 0, cx: c.cx, cy: c.cy };
    // Perdu, à terre, descente par la trappe, chute en arrivant : il ne répond plus
    const fige = m.perdu || m.victoire || P.aTerre || m.descente || m.chute;
    majJoueur(m, j, dt, fige ? { ...c, dx: 0, dy: 0, roulade: false } : c);
    majCouteau(m, P, j, fige ? { ...c, couteau: false } : c, dt); // (avant l'arme : elle se range le temps du coup)
    majArme(m, m.arme, j, dt, fige ? { ...c, tirAppui: false, tirMaintenu: false, recharger: false } : c);
    majChance(m, dt);
    majSynergies(m); // (une synergie qui s'allume : annoncée)
  });
  majATerre(m, dt);
  majEnnemis(m, dt);
  majEffets(m, dt); // (brûlures, marques, jetons gardes, tapis de feu)
  majProjectiles(m, dt);
  majArgent(m, dt);
  majSalle(m, dt);
  majScotch(m, dt);
  majMeubles(m, dt);
  for (const mq of m.mannequins) majMannequin(m, mq, dt);
  majBalles(m, dt);
  majParticules(m, dt);
  for (const e of m.eclairs) e.t += dt;
  m.eclairs = m.eclairs.filter((e) => e.t < m.cfg.tirs.eclair);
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
  const avant = m.P;
  for (const b of m.balles) {
    // (ses dégâts remplissent la jauge du dé de son tireur)
    const T = m.joueurs.find((P) => P.id === b.tireur);
    if (T) contexte(m, T);
    if (b.faisceau) resoudreFaisceau(m, b);
    else majBalle(m, b, dt);
  }
  if (avant) contexte(m, avant);
  m.balles = m.balles.filter((b) => !b.fini);
}

// Rayon instantané (trait « faisceau ») : la balle fait tout son chemin
// d'un coup, à petits pas (elle touche, traverse et ricoche comme une
// autre) ; on garde les coins de son tracé pour le dessiner
function resoudreFaisceau(m, b) {
  const pts = [[b.x, b.y]];
  let angle = b.angle;
  for (let n = 0; n < 1500 && !b.fini; n++) {
    majBalle(m, b, 1 / 300);
    if (b.angle !== angle) {
      pts.push([b.x, b.y]);
      angle = b.angle;
    }
  }
  b.fini = true;
  pts.push([b.x, b.y]);
  m.rayons.push({ pts: pts.map(([x, y]) => [Math.round(x), Math.round(y)]), t: 0, teinte: b.teinte });
}

function majBalle(m, b, dt) {
  const { W, H } = m.salle;
  const B = m.cfg.mannequin.corps;
  const haut = -m.cfg.salle.face * 0.5; // les balles s'enfoncent un peu dans la face du mur du haut
  const PAS = 3;
  {
    for (let k = 0; k < PAS && !b.fini; k++) {
      if (piloter(m, b, dt / PAS)) continue; // (guidage, ondulation ; ventouse plantée : elle attend)
      if (b.fini) break;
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
          finBalle(m, b, 'chair');
          break;
        }
      }
      if (b.fini) break;
      // Cartons (salles au trésor, salle dorée)
      for (const K of m.salle.descr?.meubles ?? []) {
        if (b.fantome) break; // (balles fantômes : elles passent tout)
        if (K.sorte !== 'carton' || K.etat !== 'ferme' || K.z > 0) continue; // (pas en tombant du plafond)
        const [x0, y0, x1, y1] = boiteCarton(K);
        if (b.x >= x0 && b.x < x1 && b.y >= y0 && b.y < y1) {
          toucherCarton(m, K, b.degats, b.vx);
          if (finEffets(m, b)) break; // (explose ; le boomerang revient)
          b.fini = true;
          finBalle(m, b, 'mur');
          break;
        }
      }
      if (b.fini) break;
      // Meubles du bureau (planque) : la balle s'y écrase
      for (const K of m.salle.descr?.meubles ?? []) {
        if (b.fantome) break;
        if (K.cache || (K.sorte !== 'decor' && K.sorte !== 'repos' && K.sorte !== 'etabli' && K.sorte !== 'jukebox' && K.sorte !== 'vestiaire')) continue; // (la chambre : ses meubles arrêtent les balles par murEn)
        const [x0, y0, x1, y1] = K.corps;
        if (b.x >= x0 && b.x < x1 && b.y >= y0 && b.y < y1) {
          for (let i = 0; i < 4; i++) {
            const a = Math.atan2(-b.vy, -b.vx) + (Math.random() - 0.5) * 1.6;
            const v = 40 + Math.random() * 50;
            particule(m, { x: b.x, y: b.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vie: 0.15 + Math.random() * 0.15, couleur: Math.random() < 0.5 ? '#d8cfc0' : '#8a7f8f', frein: 8 });
          }
          if (finEffets(m, b)) break; // (explose ; le boomerang revient)
          b.fini = true;
          finBalle(m, b, 'mur');
          break;
        }
      }
      if (b.fini) break;
      for (const e of m.ennemis) {
        if (!ennemiTouchable(e) || b.touches?.includes(e.id)) continue;
        const C = gabarit(m.cfg, e).corps;
        if (b.x >= e.x + C[0] && b.x < e.x + C[0] + C[2] && b.y >= e.y + C[1] && b.y < e.y + C[1] + C[3]) {
          const deg = degatsBalle(b); // (plus fort de loin : trait « distance »)
          const passe = toucherEnnemi(m, e, deg, b.vx, b.vy, { couleur: b.crit ? '#ffd23f' : undefined, froid: b.froid });
          if (b.compte) {
            b.compte = false; // (une balle ne touche qu'une fois, pour la précision)
            compter(m, 'touches');
          }
          // Effets (jeu/effets-tir.js) : la balle peut continuer (rebond vers
          // un autre ennemi, ventouse plantée)
          if (apresCoup(m, b, e, deg, passe)) {
            finBalle(m, b, 'chair', false);
            break;
          }
          // Perforant (atout) : elle traverse, un peu affaiblie
          if (passe && b.perce > 0) {
            b.perce--;
            b.touches.push(e.id);
            if (!b.faisceau) b.degats = Math.max(1, Math.round(b.degats * 0.75)); // (le rayon ne faiblit pas)
          } else b.fini = true;
          finBalle(m, b, 'chair', b.fini);
          break;
        }
      }
      if (b.fini) break;
      // Murs de la salle : l'ombre de la balle (8 px plus bas) les touche
      // (balles fantômes : seuls les bords de la salle les arrêtent)
      const contre = (x, y) => x < 0 || x > W || y < haut || y > H || (!b.fantome && x >= 0 && x < W && y + 8 >= 0 && y + 8 < H && murEn(m, x, y + 8));
      if (contre(b.x, b.y) && b.rebonds > 0) {
        // Ricochet (atout) : elle repart du dernier point libre, de l'autre côté
        const px = b.x - (b.vx * dt) / PAS;
        const py = b.y - (b.vy * dt) / PAS;
        const parX = contre(b.x, py);
        const parY = contre(px, b.y);
        if (parX || !parY) b.vx = -b.vx;
        if (parY || !parX) b.vy = -b.vy;
        b.x = px;
        b.y = py;
        b.angle = Math.atan2(b.vy, b.vx);
        b.rebonds--;
        b.touches = [];
        apresRebond(m, b); // (synergie « billard »)
        etincelles(m, b.x, b.y, b.angle, ['#6fd3ff', '#ffffff'], 3);
        impact(m, 'chair', b.x, b.y, b.angle + Math.PI, { crit: true });
        continue;
      }
      // Couverture (jeu/couverture.js) : la balle crève le carton
      const K = contre(b.x, b.y) && couvertureEn(m, b.x, b.y + 8);
      if (K && K.etat === 'ferme') {
        toucherCarton(m, K, b.degats, b.vx);
        if (finEffets(m, b)) break; // (explose ; une ventouse s'y plante)
        b.fini = true;
        finBalle(m, b, 'mur');
        break;
      }
      if (contre(b.x, b.y)) {
        b.x = Math.max(0, Math.min(W, b.x));
        b.y = Math.max(haut, Math.min(H, b.y));
        if (finEffets(m, b)) break; // (explose ; une ventouse s'y plante)
        b.fini = true;
        m.evenements.push({ type: 'mur' });
        etincelles(m, b.x, b.y, b.angle + Math.PI, ['#ffffff', '#d8d0e0', '#9a90a8']);
        finBalle(m, b, 'mur');
      } else if (b.parcouru > b.portee) {
        if (finEffets(m, b)) break;
        b.fini = true;
        etincelles(m, b.x, b.y, b.angle + Math.PI, ['#fff3b0', '#c9b48a'], 2);
        finBalle(m, b, 'fin');
      }
    }
  }
}

// La balle finit (ou traverse : fini false) : son impact (rendu/tirs.js) ;
// le plasma éclate en anneau cyan, la fléchette en mousse rebondit et
// retombe au sol (une « douille »)
function finBalle(m, b, genre, fini = true) {
  const retour = b.angle + Math.PI;
  if (b.genre === 'plasma') impact(m, 'plasma', b.x, b.y, retour);
  else if (b.genre === 'mousse') {
    if (fini) douille(m, b.x, b.y + 8, 8, -b.vx * 0.12 + (Math.random() - 0.5) * 30, -b.vy * 0.12 + (Math.random() - 0.5) * 20, 70 + Math.random() * 40, 'flechette');
  } else impact(m, genre, b.x, b.y, retour, { crit: b.crit, gros: b.genre === 'lourd', petit: b.genre === 'plomb' });
}

function etincelles(m, x, y, angle, couleurs, n = 5) {
  for (let i = 0; i < n; i++) {
    const a = angle + (Math.random() - 0.5) * 2;
    const v = 50 + Math.random() * 70;
    particule(m, { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vie: 0.12 + Math.random() * 0.12, couleur: couleurs[i % couleurs.length], frein: 6 });
  }
}
