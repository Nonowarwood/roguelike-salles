// Menu de debug (F2, rendu/debug.js) : de quoi tester les armes, la
// mallette, les objets et le héros sans jouer toute une partie. Le jeu est
// figé tant qu'il est ouvert.
//
// Chaque onglet donne ses lignes : { texte, info, agir(m, secondaire) },
// `agir` rend le message à afficher ([texte, couleur]). Action principale :
// Entrée / clic ; secondaire : Espace / clic droit (si l'onglet en a une).

import { creerCouteau } from './couteau.js';
import { lacherArgent } from './argent.js';
import { ranger, agrandir, modele, casesPrises, dims, accessoireAuHasard } from './mallette.js';
import { toucherEnnemi, creerEnnemi } from './ennemis.js';
import { zoneDe } from './zones.js';
import { libre } from './forme.js';
import { particule } from './particules.js';
import { nouveauCarton } from './carton.js';
import { placerScotch } from './scotch.js';
import { mainEquipe, bonusMain, niveauAtout } from './atouts.js';
import { reserveMax } from './munitions.js';
import { synergiesActives } from './synergies.js';
import { causeDe } from './bilan.js';
import { nouvelleTable } from './croupier.js';

const VERT = '#3dff7f';
const JAUNE = '#f4d58d';
const ROUGE = '#ff4d5e';

export const ONGLETS = [
  { nom: 'ARMES', actions: ['AU SOL', 'DANS LA MALLETTE'] },
  { nom: 'MALLETTE', actions: ['OK'] },
  { nom: 'OBJETS', actions: ['AU SOL'] },
  { nom: 'HEROS', actions: ['OK'] },
  { nom: 'ATOUTS', actions: ['PRENDRE', 'RETIRER'] },
  { nom: 'BOSS', actions: ['OK'] },
];

// Pose un objet au sol autour du héros (les uns à côté des autres) ; `loin` :
// distance au héros (près : à portée de la mallette ; loin : pour les objets
// ramassés en marchant dessus, sinon ils seraient pris tout de suite)
function poserAuSol(m, sorte, ref, loin) {
  const j = m.joueur;
  const S = m.salle;
  const n = S.descr.objets.length;
  const a = n * 1.9 + 0.4;
  const x = Math.round(j.x + Math.cos(a) * loin);
  const y = Math.round(j.y + Math.sin(a) * loin * 0.7);
  const o = { sorte, ref, dx: x - S.W / 2, dy: y - S.H / 2, x, y, t: Math.random() * 3 };
  S.descr.objets.push(o);
  m.objets = S.descr.objets;
  for (let i = 0; i < 8; i++) {
    const b = (i / 8) * Math.PI * 2;
    particule(m, { x, y: y - 4, vx: Math.cos(b) * 40, vy: Math.sin(b) * 40 - 20, vie: 0.35, couleur: i % 2 ? VERT : '#ffffff', frein: 4 });
  }
}

const dansMallette = (m, i) => m.mallette.objets.some((o) => o.sorte === 'arme' && o.ref === i);
const auSol = (m, i) => m.objets.some((o) => o.sorte === 'arme' && o.ref === i);

// Mallette remise à sa taille de départ puis agrandie n fois ; les objets qui
// ne tiennent plus à leur place sont rangés ailleurs, sinon posés au sol
function retailler(m, n) {
  const cfg = m.cfg;
  const mal = m.mallette;
  Object.assign(mal, { l: cfg.mallette.colonnes, h: cfg.mallette.rangees, extensions: 0 });
  for (let i = 0; i < n && agrandir(cfg, mal); i++);
  const objets = mal.objets;
  mal.objets = [];
  const reste = [];
  for (const o of objets) {
    const [l, h] = dims(cfg, o);
    const ok = o.x + l <= mal.l && o.y + h <= mal.h && !mal.objets.some((p) => {
      const [pl, ph] = dims(cfg, p);
      return p.x < o.x + l && o.x < p.x + pl && p.y < o.y + h && o.y < p.y + ph;
    });
    if (ok) mal.objets.push(o);
    else reste.push(o);
  }
  let sol = 0;
  for (const o of reste)
    if (!ranger(cfg, mal, o)) {
      poserAuSol(m, o.sorte, o.ref, 12);
      sol++;
    }
  return sol;
}

// Nombre d'extensions pour arriver au modèle M (ou au maximum)
function extensionsPour(cfg, M) {
  const essai = { l: cfg.mallette.colonnes, h: cfg.mallette.rangees, extensions: 0, objets: [] };
  for (let n = 0; n < 40; n++) {
    if (M && modele(cfg, essai) === M) return n;
    if (!agrandir(cfg, essai)) return n;
  }
  return 0;
}

export function lignes(m, onglet) {
  const cfg = m.cfg;
  const mal = m.mallette;
  switch (ONGLETS[onglet].nom) {
    case 'ARMES':
      return cfg.armes.map((A, i) => ({
        texte: A.nom,
        info: `${dansMallette(m, i) ? 'PORTEE  ' : ''}R${A.rang} ${A.place[0]}X${A.place[1]}`,
        allumee: dansMallette(m, i),
        agir(m, secondaire) {
          if (dansMallette(m, i)) return [`${A.nom} : DEJA DANS LA MALLETTE`, JAUNE];
          if (auSol(m, i)) return [`${A.nom} : DEJA AU SOL`, JAUNE];
          m.armesVues.add(i);
          if (!secondaire) {
            poserAuSol(m, 'arme', i, 10);
            return [`${A.nom} POSE AU SOL`, VERT];
          }
          return ranger(cfg, mal, { sorte: 'arme', ref: i }) ? [`${A.nom} RANGE`, VERT] : ['PAS DE PLACE DANS LA MALLETTE', ROUGE];
        },
      }));
    case 'MALLETTE': {
      const L = [
        {
          texte: 'AGRANDIR',
          info: `${mal.l}X${mal.h}`,
          agir: (m) => (agrandir(cfg, mal) ? [`MALLETTE ${mal.l}X${mal.h} : ${modele(cfg, mal).nom}`, VERT] : ['DEJA AU MAXIMUM', JAUNE]),
        },
      ];
      for (const M of cfg.mallette.modeles)
        L.push({
          texte: M.nom,
          info: modele(cfg, mal) === M ? 'ACTUEL' : '',
          allumee: modele(cfg, mal) === M,
          agir(m) {
            const sol = retailler(m, extensionsPour(cfg, M));
            return [`${M.nom} ${mal.l}X${mal.h}${sol ? ` : ${sol} OBJET(S) AU SOL` : ''}`, sol ? JAUNE : VERT];
          },
        });
      L.push(
        {
          texte: 'TAILLE MAXIMUM',
          info: `${cfg.mallette.max[0]}X${cfg.mallette.max[1]}`,
          agir(m) {
            retailler(m, extensionsPour(cfg, null));
            return [`MALLETTE ${mal.l}X${mal.h}`, VERT];
          },
        },
        {
          texte: 'REMPLIR AU HASARD',
          info: `${casesPrises(cfg, mal)}/${mal.l * mal.h}`,
          agir(m) {
            const choix = [...cfg.armes.keys()].filter((i) => !dansMallette(m, i)).map((i) => ({ sorte: 'arme', ref: i }));
            for (const k of Object.keys(cfg.soins)) choix.push({ sorte: 'soin', ref: k }, { sorte: 'soin', ref: k });
            choix.sort(() => Math.random() - 0.5);
            let n = 0;
            for (const o of choix) if (ranger(cfg, mal, o)) n++;
            return n ? [`${n} OBJET(S) RANGE(S)`, VERT] : ['PLUS DE PLACE', JAUNE];
          },
        },
        {
          texte: "VIDER (SAUF L'ARME EN MAIN)",
          info: '',
          agir(m) {
            mal.objets = mal.objets.filter((o) => o.sorte === 'arme' && o.ref === m.arme.choix);
            return ['MALLETTE VIDEE', VERT];
          },
        },
      );
      return L;
    }
    case 'OBJETS': {
      const L = Object.entries(cfg.soins).map(([k, S]) => ({
        texte: S.nom,
        info: `SOIN ${S.place[0]}X${S.place[1]}`,
        agir(m) {
          poserAuSol(m, 'soin', k, 10);
          return [`${S.nom} POSE AU SOL`, VERT];
        },
      }));
      // La cagnotte (pour essayer la boutique de la planque)
      L.push({
        texte: '+100 $',
        info: 'CAGNOTTE',
        agir(m) {
          m.argent += 100;
          return [`CAGNOTTE : ${m.argent} $`, VERT];
        },
      });
      // La table du croupier (jeu/croupier.js), au-dessus du héros
      L.push({
        texte: 'TABLE DU CROUPIER',
        info: 'POSEE AU-DESSUS',
        agir(m) {
          (m.salle.descr.meubles ??= []).push(nouvelleTable(Math.round(m.joueur.x), Math.round(m.joueur.y - 34)));
          return ['TABLE POSEE', VERT];
        },
      });
      L.push({
        texte: 'BILLETS (40 $)',
        info: 'LACHES DEVANT',
        agir(m) {
          lacherArgent(m, m.joueur.x, m.joueur.y - 40, 40);
          return ['BILLETS LACHES', VERT];
        },
      });
      // Ramassés en marchant dessus : posés un peu plus loin
      for (const [sorte, nom] of [['coeur', 'COEUR'], ['coeurMax', 'COEUR MAX'], ['jauge', 'JAUGE DU DE'], ['extension', 'EXTENSION DE MALLETTE'], ['munitions', 'CAISSE DE MUNITIONS'], ['munitionsDemi', 'DEMI-CAISSE (TOUTES)']])
        L.push({
          texte: nom,
          info: 'A RAMASSER',
          agir(m) {
            poserAuSol(m, sorte, null, 26);
            return [`${nom} POSE AU SOL`, VERT];
          },
        });
      // Cartons (comme dans les trésors) : posés devant le héros
      const armeLibre = () => {
        const libres = [...cfg.armes.keys()].filter((i) => !dansMallette(m, i));
        return libres[Math.floor(Math.random() * libres.length)] ?? 0;
      };
      for (const [nom, faire] of [
        ['CARTON : UNE ARME', () => ({ sorte: 'arme', ref: armeLibre() })],
        ['CARTON : UN ACCESSOIRE', () => ({ sorte: 'accessoire', ref: accessoireAuHasard(cfg) })],
        ['CARTON : UN SOIN', () => ({ sorte: 'soin', ref: ['spray', 'trousse', 'seringue'][Math.floor(Math.random() * 3)] })],
        ['CARTON : UN COEUR MAX', () => ({ sorte: 'coeurMax', ref: null })],
      ])
        L.push({
          texte: nom,
          info: 'TIRER / OUVRIR',
          agir(m) {
            const j = m.joueur;
            const S = m.salle;
            const n = (S.descr.meubles ?? []).filter((K) => K.sorte === 'carton').length;
            const x = Math.max(30, Math.min(S.W - 30, j.x + ((n % 3) - 1) * 40));
            const y = Math.max(30, Math.min(S.H - 20, j.y - 44));
            const o = { ...faire(), dx: 0, dy: 0, t: Math.random() * 3 };
            (S.descr.meubles ??= []).push(nouveauCarton(cfg, x, y, [o]));
            return [`${nom} POSE`, VERT];
          },
        });
      return L;
    }
    case 'ATOUTS': {
      // Chaque atout : le prendre (un niveau de plus) ou le retirer ; les
      // synergies actives en tête
      const syn = synergiesActives(m).map((k) => cfg.synergies[k].nom);
      return [
        { texte: syn.length ? `SYNERGIES : ${syn.join(' · ')}` : 'AUCUNE SYNERGIE', info: '', agir: () => ['', VERT] },
        ...Object.entries(cfg.atouts.liste).map(([ref, A]) => ({
          texte: A.nom,
          info: `${niveauAtout(m, ref)}/${A.max}`,
          allumee: niveauAtout(m, ref) > 0,
          agir(m, secondaire) {
            const n = niveauAtout(m, ref);
            m.atouts ??= {};
            if (secondaire) {
              delete m.atouts[ref];
              return [`${A.nom} RETIRE`, JAUNE];
            }
            if (n >= A.max) return [`${A.nom} : DEJA AU MAX`, JAUNE];
            m.atouts[ref] = n + 1;
            return [`${A.nom} ${n + 1}/${A.max}`, VERT];
          },
        })),
      ];
    }
    // Les boss (bloc 2) : en faire venir un ici, sauter à l'étage d'une
    // zone, voir l'écran de victoire
    case 'BOSS': {
      const boss = Object.keys(cfg.ennemis).filter((k) => cfg.ennemis[k].boss);
      return [
        ...boss.map((sorte) => ({
          texte: `FAIRE VENIR : ${cfg.ennemis[sorte].nom}`,
          info: m.ennemis.some((e) => e.sorte === sorte && e.etat !== 'meurt') ? 'ICI' : '',
          agir(m) {
            if (m.etage.planque) return ['PAS DANS LA PLANQUE', JAUNE];
            const S = m.salle;
            const n = m.etage.numero;
            let [x, y] = [S.W / 2, S.H * 0.35];
            if (!libre(m, x, y, cfg.ennemis[sorte].rayon)) [x, y] = [m.joueur.x, Math.max(30, m.joueur.y - 90)];
            m.ennemis.push(creerEnnemi(cfg, sorte, x, y, { pv: 1 + (n - 1) * (cfg.partie?.pvBoss ?? 0.35), etage: n }));
            return [`${cfg.ennemis[sorte].nom} ARRIVE`, VERT];
          },
        })),
        ...(cfg.zones ?? []).map((Z, i) => ({
          texte: `ETAGE ${i + 1} : ${Z.nom}`,
          info: !m.etage.planque && zoneDe(cfg, m.etage.numero) === Z ? 'ICI' : '',
          allumee: !m.etage.planque && m.etage.numero === i + 1,
          agir(m) {
            m.versEtage = i + 1; // (jeu/planque.js, suite)
            m.changerEtage = true;
            return [`ETAGE ${i + 1} (A LA FERMETURE)`, VERT];
          },
        })),
        {
          texte: "ECRAN DE VICTOIRE",
          info: '',
          agir(m) {
            m.stats.fin = m.temps;
            m.victoire = { t: 0 };
            m.evenements.push({ type: 'victoire' });
            return ['VICTOIRE (A LA FERMETURE)', VERT];
          },
        },
        {
          texte: 'ECRAN DE DEFAITE',
          info: '',
          agir(m) {
            m.stats.fin = m.temps;
            m.stats.cause = causeDe(m);
            m.perdu = { t: 0 };
            m.evenements.push({ type: 'perdu' });
            return ['DEFAITE (A LA FERMETURE)', ROUGE];
          },
        },
      ];
    }
    case 'HEROS': {
      const j = m.joueur;
      return [
        {
          texte: 'SOIGNER',
          info: `${j.pv}/${j.pvMax}`,
          agir(m) {
            j.pv = j.pvMax;
            return ['LIFE PLEINE', VERT];
          },
        },
        {
          texte: 'BLESSER (1 CRAN)',
          info: '',
          agir(m) {
            j.pv = Math.max(1, j.pv - 1);
            return [`LIFE ${j.pv}/${j.pvMax}`, JAUNE];
          },
        },
        {
          texte: 'INVINCIBLE',
          info: m.dieu ? 'OUI' : 'NON',
          allumee: !!m.dieu,
          agir(m) {
            m.dieu = !m.dieu;
            return [`INVINCIBLE : ${m.dieu ? 'OUI' : 'NON'}`, m.dieu ? VERT : JAUNE];
          },
        },
        {
          // (pour voir le HUD des atouts et l'annonce d'une main)
          texte: 'ATOUTS AU HASARD',
          info: `${Object.values(m.atouts ?? {}).filter((n) => n > 0).length}`,
          agir(m) {
            const refs = Object.keys(cfg.atouts.liste).sort(() => Math.random() - 0.5).slice(0, 4);
            m.atouts = {};
            for (const r of refs) m.atouts[r] = 1 + (Math.random() < 0.3 ? 1 : 0);
            const main = mainEquipe(m);
            if (main) m.annonce = { genre: 'main', titre: main.nom, sous: bonusMain(main), refs: [...main.refs], couleur: JAUNE, t: 0 };
            return [main ? `MAIN : ${main.nom}` : 'ATOUTS (PAS DE MAIN)', VERT];
          },
        },
        {
          texte: 'ANNONCE : MISE GAGNEE',
          info: '',
          agir(m) {
            m.annonce = { genre: 'mise', titre: 'MISE x2 GAGNÉE', sous: '+160 $', defi: 'SANS ÊTRE TOUCHÉ', montant: 160, couleur: JAUNE, t: 0 };
            return ['ANNONCE', VERT];
          },
        },
        {
          // (munitions limitées : CONFIG.munitions)
          texte: "ARME EN MAIN A SEC",
          info: '',
          agir(m) {
            const o = m.mallette.objets.find((p) => p.sorte === 'arme' && p.ref === m.arme.choix);
            if (!o || reserveMax(cfg, o.ref) === Infinity) return ["L'ARME DE DEPART NE MANQUE JAMAIS", JAUNE];
            o.reserve = 0;
            m.arme.chargeurs[o.ref] = 1;
            return ['PLUS QU UNE BALLE', VERT];
          },
        },
        {
          texte: 'MUNITIONS PLEINES (TOUTES)',
          info: '',
          agir(m) {
            for (const o of m.mallette.objets) if (o.sorte === 'arme') o.reserve = undefined;
            return ['RESERVES PLEINES', VERT];
          },
        },
        {
          texte: 'JAUGE DU DE PLEINE',
          info: '',
          agir(m) {
            m.charge = cfg.de.charge;
            return ['JAUGE PLEINE', VERT];
          },
        },
        {
          texte: 'USER LE COUTEAU (-12)',
          info: m.P?.couteau ? `${m.P.couteau.usure}/${cfg.couteau.usure.max}` : '',
          agir(m) {
            const C = (m.P.couteau ??= creerCouteau(cfg));
            C.usure = Math.max(0, C.usure - 12);
            return [C.usure ? `COUTEAU ${C.usure}/${cfg.couteau.usure.max}` : 'COUTEAU CASSE', VERT];
          },
        },
        {
          texte: 'TUER LES ENNEMIS',
          info: `${m.ennemis.filter((e) => e.etat !== 'meurt').length}`,
          agir(m) {
            let n = 0;
            for (const e of m.ennemis)
              if (e.etat !== 'meurt' && e.pv > 0) {
                if (e.b) e.b.colere = 0; // (le boss qui rugit renvoie les balles)
                toucherEnnemi(m, e, e.pv, 0, 1);
                n++;
              }
            return n ? [`${n} ENNEMI(S) ELIMINE(S)`, VERT] : ['AUCUN ENNEMI', JAUNE];
          },
        },
        {
          texte: 'BACKROOMS',
          info: m.etage.decor === 'backrooms' ? 'ICI' : '',
          allumee: m.etage.decor === 'backrooms',
          agir(m) {
            m.versDecor = 'backrooms';
            m.changerEtage = true; // (jeu/planque.js, suite)
            return ['BACKROOMS (A LA FERMETURE)', VERT];
          },
        },
        {
          texte: 'PALETTE',
          info: cfg.palette.choix ?? 'AUCUNE',
          allumee: !!cfg.palette.choix,
          agir() {
            const noms = [null, ...Object.keys(cfg.palette.liste)];
            cfg.palette.choix = noms[(noms.indexOf(cfg.palette.choix) + 1) % noms.length];
            return [`PALETTE : ${cfg.palette.choix ?? 'AUCUNE'}`, VERT];
          },
        },
        {
          texte: 'CASINO',
          info: m.etage.decor === 'casino' ? 'ICI' : '',
          allumee: m.etage.decor === 'casino',
          agir(m) {
            m.versDecor = 'casino';
            m.changerEtage = true; // (jeu/planque.js, suite)
            return ['CASINO (A LA FERMETURE)', VERT];
          },
        },
        {
          texte: 'PORTE AU SCOTCH ICI',
          info: m.salle.masque?.scotch ? 'POSEE' : '',
          agir(m) {
            if (m.etage.planque || m.etage.decor === 'backrooms') return ['PAS ICI', JAUNE];
            const S = placerScotch(cfg, m.salle);
            if (!S) return ['PAS DE PLACE SUR LE MUR DU HAUT', ROUGE];
            m.salle.masque.scotch = S;
            return ['PORTE AU SCOTCH SUR LE MUR DU HAUT', VERT];
          },
        },
        {
          texte: 'DESCENDRE (TRAPPE)',
          info: m.etage.planque ? 'PLANQUE' : `ETAGE ${m.etage.numero}`,
          agir(m) {
            m.changerEtage = true; // (jeu/planque.js, suite)
            const vers = m.etage.planque ? `ETAGE ${m.etage.numero}` : cfg.planque.entreEtages ? 'PLANQUE' : `ETAGE ${m.etage.numero + 1}`;
            return [`${vers} (A LA FERMETURE)`, VERT];
          },
        },
      ];
    }
  }
  return [];
}
