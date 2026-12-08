// Tout le dessin, dans la petite toile (un pixel de toile = un pixel du jeu),
// agrandie ensuite sans flou par le navigateur. Ordre : sol et touffes, face
// du mur du haut, ombres, douilles, personnages triés par leurs pieds (le
// pistolet passe derrière le héros quand il vise vers le haut), balles et
// étincelles, dessus des murs, chiffres, interface, viseur.

import { creerSolSalle } from './sol-salle.js';
import { creerSolRuine } from './sol-ruine.js';
import { construireMurs } from './murs.js';
import { hacher } from './sol.js';
import { neonsBackrooms } from './backrooms.js';
import { lumieresCasino } from './casino.js';
import { zoneDe } from '../jeu/zones.js';
import { mainEquipe, mainPoker, bonusMain, niveauAtout } from '../jeu/atouts.js';
import { texteDefi, gainMise, peutMiser } from '../jeu/mise.js';
import { texteNet } from './texte.js';
import { imageMannequin, dpsMannequin } from '../jeu/mannequin.js';
import { pointArme } from '../jeu/arme.js';
import { bonusChance } from '../jeu/de.js';
import { ennemiPrevient, gabarit, prise, canon, armeTenue, boucheCrapaud } from '../jeu/ennemis.js';
import { murEn } from '../jeu/forme.js';
import { creerRenduPortes } from './portes.js';
import { creerRenduTirs } from './tirs.js';
import { dessinerMinimap } from './minimap.js';
import { creerLumiere, MAX_LUMIERES } from './lumiere.js';
import { armesDe, fiche, accessoiresArme, statsArme, niveauArme } from '../jeu/mallette.js';
import { IMAGES_SOINS, IMAGE_EXTENSION } from './objets.js';
import { cadreProjete } from './projection.js';
import { biais, plaque, boiteOpaque, socle } from './biais.js';
import { creerObjets3D } from './objets3d.js';
import { creerEtatVide } from './vide.js';
import { plancheAvecPieces, ALLONGE_SILENCIEUX } from './pieces-arme.js';
import { avecPieces } from './mallette.js';
import { creerRenduPlanque } from './planque.js';
import { creerRenduAtouts } from './atouts.js';
import { creerRenduBureau } from './bureau.js';
import { contexte, champ } from '../jeu/joueurs.js';
import { reserve, aSec } from '../jeu/munitions.js';
import { creerBoites } from './boites.js';
import { traitArme } from '../jeu/effets-tir.js';

// Petit dessin en pixels à partir de lignes de caractères ('.' = vide).
function motif(lignes, couleurs) {
  const c = document.createElement('canvas');
  c.width = lignes[0].length;
  c.height = lignes.length;
  const g = c.getContext('2d');
  lignes.forEach((l, y) => {
    for (let x = 0; x < l.length; x++) {
      const col = couleurs[l[x]];
      if (!col) continue;
      g.fillStyle = col;
      g.fillRect(x, y, 1, 1);
    }
  });
  return c;
}

const VISEUR = motif(
  ['.....#.....', '....#W#....', '....#W#....', '.....#.....', '.##.....##.', '#WW#.W.#WW#', '.##.....##.', '.....#.....', '....#W#....', '....#W#....', '.....#.....'],
  { '#': '#0a070d', W: '#ffffff' },
);

export function creerRendu(toile, cfg, img) {
  let ctx = toile.getContext('2d'); // (les panneaux inclinés se dessinent un instant ailleurs : dans)
  const S = cfg.salle;
  const portes = creerRenduPortes(ctx, img.cle);
  const bureau = creerRenduBureau(cfg, img); // sol, murs et meubles de la planque
  const planque = creerRenduPlanque(ctx, cfg, img, (i) => iconeArme(i), bureau); // meubles (jeu/planque.js)
  const atouts = creerRenduAtouts(cfg, img.cartes); // cartes d'atout (jeu/atouts.js)
  const tirs = creerRenduTirs(cfg, img); // balles, éclairs, impacts, bulles ennemies, couteau
  let sol = null;

  // Lumière et post-traitement (lumiere.js, CONFIG.lumiere et CONFIG.post)
  const lumiere = new URLSearchParams(location.search).get('post') === '0' ? { pret: false } : creerLumiere();
  const lums = new Float32Array(MAX_LUMIERES * 4);
  const couls = new Float32Array(MAX_LUMIERES * 3);
  const postDose = { ...cfg.post, bloom: { ...cfg.post.bloom }, etalonnage: { ...cfg.post.etalonnage } };
  const ciel = { ambiante: [1, 1, 1], gris: 0, nuit: 0, fond: [0, 0, 0], teinte: 0, halo: 0, flash: 0, origine: [0, 0], temps: 0, brume: 0, brumeCoul: [1, 1, 1], brumeEch: 100, brumeVit: [0, 0], nuages: 0, nuagesEch: 230, nuagesVit: [0, 0], ombres: 0, teinteOmbre: [1, 1, 1] };
  const hex01 = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const couleursTirs = new Map(); // couleurs des tirs colorés, converties une fois
  const couleurTir = (h) => couleursTirs.get(h) ?? (couleursTirs.set(h, hex01(h)), couleursTirs.get(h));
  // Le vide autour de la salle (vide.js, CONFIG.vide) : peint par la passe de
  // lumière là où la toile est restée transparente. Il vit en temps réel (il
  // bouge encore en pause, mallette ouverte…).
  const vide = lumiere.pret && cfg.vide.actif ? creerEtatVide(cfg) : null;
  let videAvant = performance.now();
  ciel.vide = vide ? { actif: true, fond: hex01(cfg.ecran.fond), pal: vide.pal, eclat: vide.eclat, temps: 0, agite: 0, parallaxe: cfg.vide.parallaxe, echelle: cfg.vide.echelle, trame: cfg.vide.trame, ombre: cfg.vide.ombre, lisiere: { largeur: cfg.vide.lisiere.largeur, clair: hex01(cfg.vide.lisiere.clair), gris: hex01(cfg.vide.lisiere.gris), sombre: hex01(cfg.vide.lisiere.sombre), onde: cfg.vide.lisiere.onde ?? 0, reflet: cfg.vide.lisiere.reflet ?? 0 }, salle: [0, 0], masque: null } : null;
  function eclairer(m, ox, oy) {
    const Lc = cfg.lumiere;
    const L = toile.width;
    const Hh = toile.height;
    const back = m.etage.decor === 'backrooms';
    const decor = m.etage.decor ? cfg[m.etage.decor] : null; // (les Backrooms, le casino)
    let e = m.etage.planque ? cfg.planque.ciel : decor ? (m.etage.decor === 'casino' && zoneDe(cfg, m.etage.numero)?.ciel) || decor.ciel : Lc.etages[Math.min(Lc.etages.length - 1, m.etage.numero - 1)];
    // Lumières coupées (règle du dé de destin) tant qu'on se bat : elles se
    // rallument d'un coup quand la salle est vidée
    const noir = m.salle.difficulte?.noir;
    const dansLeNoir = noir != null && (m.salle.etat === 'combat' || m.salle.etat === 'destin');
    if (dansLeNoir) e = [e[0] * noir, e[1] * noir, e[2] * noir, e[3] ?? 0];
    const clarte = 0.3 * e[0] + 0.55 * e[1] + 0.15 * e[2];
    const nuit = Math.max(0, Math.min(1, (1 - clarte) / 0.6));
    let n = 0;
    const ajouter = (x, y, rayon, coul, force) => {
      const X = ox + x;
      const Y = oy + y;
      if (n >= MAX_LUMIERES || X < -rayon || Y < -rayon || X > L + rayon || Y > Hh + rayon) return;
      lums.set([X, Y, rayon, force], n * 4);
      couls.set(coul, n * 3);
      n++;
    };
    const j = m.joueur;
    ajouter(j.x, j.y - 10, Lc.joueur.rayon, Lc.joueur.couleur, Lc.joueur.force);
    // Éclair de bouche : au bout du canon (un peu devant), petit et bref
    for (const f of m.eclairs) ajouter(f.x + Math.cos(f.angle) * 5, f.y + Math.sin(f.angle) * 5, Lc.eclair.rayon, Lc.eclair.couleur, Lc.eclair.force * Math.max(0, 1 - f.t / cfg.tirs.eclair));
    for (const en of m.ennemis) {
      if (en.etat !== 'actif') continue;
      if (en.elite) ajouter(en.x, en.y - 12, Lc.elite.rayon, en.affixe ? rvb(couleurElite(en)) : Lc.elite.couleur, Lc.elite.force); // (halo de la couleur de l'affixe)
      if (en.b) ajouter(en.x, en.y - 26 * (en.taille ?? 1) - (en.z ?? 0), Lc.boss.rayon * Math.sqrt(en.taille ?? 1), Lc.boss.couleur, Lc.boss.force * (en.b.colere > 0 ? 1.6 : 1));
    }
    for (const o of m.objets) if (o.sorte !== 'soin' && o.sorte !== 'accessoire') ajouter(o.x, o.y - 6, Lc.objet.rayon, hex01(o.sorte === 'coeur' ? '#ff7aa2' : o.sorte === 'arme' ? '#e9fff2' : o.sorte === 'soin' || o.sorte === 'extension' ? cfg.interface.vert : '#f4d58d'), Lc.objet.force);
    for (const p of m.salle.portes ?? []) {
      if (!p.doree || p.ouverture < 0.05) continue;
      const { W, H } = m.salle;
      const pos = { haut: [p.pos, -14], bas: [p.pos, H + 6], gauche: [-6, p.pos], droite: [W + 6, p.pos] }[p.cote];
      ajouter(pos[0], pos[1], Lc.porteDoree.rayon, Lc.porteDoree.couleur, Lc.porteDoree.force * p.ouverture);
    }
    planque.lumieres(m, ajouter);
    if (back && !dansLeNoir) neonsBackrooms(cfg, m, ajouter);
    if (m.etage.decor === 'casino' && !dansLeNoir) lumieresCasino(cfg, m, murs, ajouter);
    let k = 0;
    for (const b of m.balles) if (k++ < 24) ajouter(b.x, b.y, Lc.balle.rayon * (b.teinte ? 1.3 : 1), b.teinte ? couleurTir(b.teinte.couleur) : Lc.balle.couleur, Lc.balle.force * (b.teinte ? 1.4 : 1));
    // (l'éclat d'un impact, bref : cyan pour le plasma)
    k = 0;
    for (const i of m.impacts ?? []) if (i.t < 0.06 && i.genre !== 'fumee' && i.genre !== 'bulle' && k++ < 12) ajouter(i.x, i.y, Lc.eclair.rayon * 0.6, i.genre === 'plasma' ? couleurTir('#7fe9ff') : Lc.eclair.couleur, Lc.eclair.force * 0.5 * (1 - i.t / 0.06));
    k = 0;
    for (const p of m.projectiles) if (k++ < 24) ajouter(p.x, p.y, Lc.bulle.rayon, Lc.bulle.couleur, Lc.bulle.force);

    ciel.ambiante = e.slice(0, 3);
    ciel.gris = e[3];
    ciel.nuit = nuit;
    ciel.fond = Lc.fond.map((v) => v * nuit);
    ciel.teinte = Lc.teinte;
    ciel.halo = Lc.halo;
    ciel.origine[0] = ox;
    ciel.origine[1] = oy;
    ciel.temps = m.temps;
    if (vide) {
      const maintenant = performance.now();
      vide.maj(m, Math.min(0.1, (maintenant - videAvant) / 1000));
      videAvant = maintenant;
      // (le vide vert néon dans la planque ; celui de leur décor dans les
      // étages qui en ont un, CONFIG.vide.decors ; ailleurs, un fond sombre)
      Object.assign(ciel.vide, { actif: vide.actif, temps: vide.temps, agite: vide.agite, masque: m.salle.masque, lisiere: vide.lisiere, figures: vide.figures, rouge: vide.rouge });
      ciel.vide.salle[0] = m.salle.W;
      ciel.vide.salle[1] = m.salle.H;
    }
    // (pas de nuages ni de brume sous un toit : la planque, la tour de bureaux)
    const toit = m.etage.planque || !!img.bureau3d.services[m.salle.masque?.decor]; // (la salle de pause en est un)
    ciel.nuages = toit ? 0 : Lc.nuages.force * (1 - nuit * 0.8);
    ciel.nuagesEch = Lc.nuages.echelle;
    ciel.nuagesVit = Lc.nuages.vitesse;
    ciel.teinteOmbre = Lc.teinteOmbre;
    ciel.brume = Lc.brume && !toit ? (Lc.brume.force * Math.max(0, nuit - 0.3)) / 0.7 : 0;
    if (Lc.brume) {
      ciel.brumeCoul = Lc.brume.couleur;
      ciel.brumeEch = Lc.brume.echelle;
      ciel.brumeVit = Lc.brume.vitesse;
    }
    // Ambiance de l'étage (CONFIG.ambiance) : rayons, brume de jour,
    // poussières, lavis et vignette (pas dans la planque)
    const Am = m.etage.planque ? null : decor ? cfg.ambiance[m.etage.decor] : cfg.ambiance.etages[Math.min(cfg.ambiance.etages.length - 1, m.etage.numero - 1)];
    ciel.rayons = Am?.rayons ?? null;
    ciel.poussieres = Am?.poussieres ?? null;
    ciel.brumeMur = Am?.brume?.mur ?? 0;
    if (Am?.brume && Am.brume.force > ciel.brume) {
      ciel.brume = Am.brume.force;
      ciel.brumeCoul = Am.brume.couleur;
      ciel.brumeEch = Am.brume.echelle;
      ciel.brumeVit = Am.brume.vitesse;
    }
    if (Am?.nuages != null) ciel.nuages *= Am.nuages;
    postDose.mono = Am?.mono ?? null;
    postDose.vignette = Am?.vignette ?? cfg.post.vignette;
    postDose.flouBord = Am?.flouBord ?? 0;
    postDose.palette = paletteImposee();
    const P = cfg.post;
    postDose.bloom.force = P.bloom.force + (P.bloom.nuit - P.bloom.force) * nuit;
    postDose.etalonnage.contraste = P.etalonnage.contraste * (1 - (1 - (P.etalonnage.contrasteNuit ?? 1)) * nuit);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(lumiere.appliquer(toile, lums, couls, n, ciel, postDose), 0, 0);
    ctx.restore();
  }
  // La palette imposée (CONFIG.palette.choix, F2 › HÉROS › PALETTE) : toute
  // la scène ramenée à ses couleurs dans la passe finale (rendu/lumiere.js)
  let palCache = null;
  function paletteImposee() {
    const P = cfg.palette;
    const liste = P.choix && P.liste[P.choix];
    if (!liste) return null;
    if (palCache?.nom !== P.choix) {
      const couleurs = new Float32Array(64 * 3);
      liste.slice(0, 64).forEach((h, i) => [1, 3, 5].forEach((k, j) => (couleurs[i * 3 + j] = parseInt(h.slice(k, k + 2), 16) / 255)));
      palCache = { nom: P.choix, couleurs, n: Math.min(64, liste.length) };
    }
    palCache.trame = P.trame;
    return palCache;
  }
  // Les ombres franches des sprites (CONFIG.trait.sprites) : leurs
  // silhouettes couchées (toileSil) remplies d'un damier sombre de deux
  // opacités, calé sur le monde (il ne glisse pas avec la caméra)
  let toileOmbre = null;
  let motifOmbre = null;
  function ombresTramees(Ts, ox, oy) {
    const L = toile.width;
    const Hh = toile.height;
    if (!toileOmbre || toileOmbre.width !== L || toileOmbre.height !== Hh) {
      toileOmbre = document.createElement('canvas');
      toileOmbre.width = L;
      toileOmbre.height = Hh;
    }
    if (!motifOmbre) {
      const mo = document.createElement('canvas');
      mo.width = mo.height = 2;
      const gm = mo.getContext('2d');
      gm.fillStyle = Ts.couleur;
      gm.globalAlpha = Ts.clair;
      gm.fillRect(1, 0, 1, 1);
      gm.fillRect(0, 1, 1, 1);
      gm.globalAlpha = Ts.fonce;
      gm.fillRect(0, 0, 1, 1);
      gm.fillRect(1, 1, 1, 1);
      motifOmbre = mo;
    }
    const g = toileOmbre.getContext('2d');
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, L, Hh);
    g.drawImage(toileSil, 0, 0);
    g.globalCompositeOperation = 'source-in';
    const pat = g.createPattern(motifOmbre, 'repeat');
    pat.setTransform?.(new DOMMatrix([1, 0, 0, 1, ox & 1, oy & 1]));
    g.fillStyle = pat;
    g.fillRect(0, 0, L, Hh);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(toileOmbre, 0, 0);
    ctx.restore();
  }
  let murs = null;
  let toileSil = null; // ombres portées des sprites (dessiner)

  // La porte au scotch (jeu/scotch.js) : le contour d'une porte en ruban
  // de masquage bleu sur le mur du haut (pieds du cadre au pied du mur). Plus un joueur
  // s'en approche, plus l'intérieur grésille (neige de télé) et se déchire.
  // `seulRuban` : le ruban seul, redessiné par-dessus la lumière (dans le
  // jaune des Backrooms, le bleu tournerait au gris)
  function dessinerScotch(m, S, ox, oy, seulRuban = false) {
    const P = cfg.backrooms.porte;
    const [clair, moyen, sombre] = P.scotch;
    const x0 = Math.round(S.x - S.l / 2);
    const x1 = x0 + S.l;
    const y0 = -S.h;
    let pres = 0;
    for (const Pj of m.joueurs) pres = Math.max(pres, 1 - Math.hypot(Pj.joueur.x - S.x, Pj.joueur.y) / P.approche);
    pres = seulRuban ? 0 : m.glitch ? 1 : Math.max(0, Math.min(1, pres));
    if (pres > 0) {
      // déchirures : des rangées du mur, dans le cadre, décalées de côté
      for (let k = 0; k < 3; k++) {
        if (Math.random() > pres * 0.6) continue;
        const y = y0 + 3 + Math.floor(Math.random() * (S.h - 4));
        const h = 1 + Math.floor(Math.random() * 3);
        const dx = Math.round((Math.random() - 0.5) * 8 * pres);
        ctx.drawImage(toile, ox + x0 + 3, oy + y, S.l - 6, h, x0 + 3 + dx, y, S.l - 6, h);
      }
      // neige de télé
      for (let y = y0 + 3; y < 0; y++)
        for (let x = x0 + 3; x < x1 - 3; x++) {
          if (Math.random() > pres * 0.85) continue;
          const v = Math.floor(30 + Math.random() * 215);
          ctx.globalAlpha = pres * (0.3 + 0.55 * Math.random());
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(x, y, 1, 1);
        }
      ctx.globalAlpha = 1;
    }
    // Le ruban de masquage bleu, 2 px de large, posé à la main : deux
    // montants qui descendent jusqu'au sol, une traverse collée par-dessus
    // qui dépasse des deux côtés (et les montants qui dépassent un peu
    // au-dessus d'elle) ; un montant fait un petit écart, la traverse
    // penche d'un pixel ; là où deux morceaux se chevauchent, plus sombre
    const h = (k) => hacher(Math.round(S.x), k, 41);
    const pose = new Set();
    const px = (x, y, c) => {
      const cle = x * 1000 + y;
      ctx.fillStyle = pose.has(cle) ? sombre : c;
      pose.add(cle);
      ctx.fillRect(x, y, 1, 1);
    };
    const montant = (xa, haut, k) => {
      const ecart = h(k) < 0.6 ? Math.round(-haut * (0.25 + 0.5 * h(k + 1))) : 1;
      const sens = h(k + 2) < 0.5 ? -1 : 1;
      for (let y = -haut; y < 0; y++) {
        const dx = y > ecart && ecart < 0 ? sens : 0;
        px(xa + dx, y, clair);
        px(xa + dx + 1, y, moyen);
      }
    };
    montant(x0, S.h + 1 + Math.floor(h(5) * 2), 10);
    montant(x1 - 2, S.h + 1 + Math.floor(h(6) * 3), 20);
    const D = P.depasse;
    const penche = Math.floor(h(7) * (S.l + 2 * D));
    for (let x = x0 - D; x < x1 + D; x++) {
      const dy = x - (x0 - D) > penche ? (h(8) < 0.5 ? 1 : -1) : 0;
      px(x, y0 + dy, clair);
      px(x, y0 + dy + 1, moyen);
    }
  }

  // Le brouillage plein écran du passage (m.glitch) : il monte jusqu'à la
  // chute, puis s'estompe dans les Backrooms. Rangées déchirées, neige,
  // une bande claire qui défile.
  let neige = null;
  function brouiller(m) {
    const P = cfg.backrooms.porte;
    const t = m.glitch.t;
    const a = t < P.brouillage ? Math.pow(t / P.brouillage, 1.4) : Math.max(0, 1 - (t - P.brouillage) / P.apres);
    if (a <= 0) return;
    const L = toile.width;
    const H = toile.height;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (let k = 0; k < 2 + a * 14; k++) {
      const y = Math.floor(Math.random() * H);
      const h = 1 + Math.floor(Math.random() * 8 * a);
      const dx = Math.round((Math.random() - 0.5) * 40 * a);
      ctx.drawImage(toile, 0, y, L, h, dx, y, L, h);
    }
    const nl = Math.ceil(L / 2);
    const nh = Math.ceil(H / 2);
    if (!neige || neige.width !== nl || neige.height !== nh) {
      neige = document.createElement('canvas');
      neige.width = nl;
      neige.height = nh;
    }
    const g = neige.getContext('2d');
    const im = g.createImageData(nl, nh);
    const d = new Uint32Array(im.data.buffer);
    for (let i = 0; i < d.length; i++) {
      const v = (Math.random() * 255) | 0;
      d[i] = 0xff000000 | (v << 16) | (v << 8) | v;
    }
    g.putImageData(im, 0, 0);
    ctx.globalAlpha = Math.min(0.92, a * 0.95);
    ctx.drawImage(neige, 0, 0, nl * 2, nh * 2);
    const yb = ((m.temps * 140) % (H + 40)) - 20;
    ctx.globalAlpha = a * 0.25;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, Math.round(yb), L, 6);
    ctx.restore();
  }

  // Nouvelle salle : son sol (graine = où on la prend dans le pré infini) et
  // ses murs, selon sa forme (masque de jeu/forme.js) ; la planque est un
  // bureau (rendu/bureau.js : dalles, murs du pack), une salle en ruine une
  // rue (rendu/sol-ruine.js, murs de briques : jeu/ruine.js)
  function nouvelleSalle(graine, masque, enBureau = false, lesPortes = null) {
    portes.taille(masque.nx * S.tuile, masque.ny * S.tuile);
    const ruine = masque.decor === 'ruine';
    // (un service de la tour de bureaux : ses dalles et ses murs)
    const service = img.bureau3d.services[masque.decor];
    if (service) {
      // (le casino peint son sol lui-même : rendu/casino.js)
      sol = service.sol ? service.sol(masque, graine, S.tuile) : bureau.sol(masque.nx, masque.ny, S.tuile, graine, service.dalles, masque);
      // (le casino : les murs autour du rectangle entier, le dehors étant son salon)
      const vu = service.masqueVu ? service.masqueVu(masque) : masque;
      murs = construireMurs(cfg, service.mursDe?.(masque) ?? service.murs, vu); // (le casino : les murs de la zone)
      service.poserAppliques?.(murs, vu, S.tuile, lesPortes); // (le casino)
      murs.tables = sol.tables ?? []; // (les tables du salon : leurs lumières)
      return;
    }
    sol = enBureau ? bureau.sol(masque.nx, masque.ny, S.tuile, graine) : ruine ? creerSolRuine(cfg, img.ruine, masque, graine) : creerSolSalle(cfg.sol, img.sol, masque.nx, masque.ny, graine, masque, cfg.ecran.fond, lesPortes);
    murs = enBureau ? bureau.murs(masque) : construireMurs(cfg, ruine ? img.ruine.murs : img.murs, masque, ruine ? null : { graine, portes: lesPortes });
  }

  const pieds = [];


  // Numéro d'image à l'avancement u (0 → 1) d'une animation jouée une fois,
  // chaque image durant selon `poids` (à parts égales sans poids).
  function imageSelonPoids(pl, u) {
    const p = pl.poids;
    if (!p) return Math.min(pl.images - 1, Math.floor(u * pl.images));
    const total = p.reduce((a, b) => a + b, 0);
    let x = u * total;
    for (let i = 0; i < p.length; i++) {
      x -= p[i];
      if (x < 0) return i;
    }
    return p.length - 1;
  }

  // Image du héros : planche (CONFIG.joueur.planches), colonne, ligne et
  // miroir. Directions : face, dos, gauche, droite ; une planche sans
  // « gauche » retourne sa ligne « droite ».
  function imageJoueur(j) {
    const P = cfg.joueur;
    const L = P.planches;
    const d = j.cote === 'profil' ? (j.miroir ? 'gauche' : 'droite') : j.cote;
    let pl;
    let col;
    if (j.roulade && L.roulade) {
      pl = L.roulade;
      col = imageSelonPoids(pl, Math.min(1, j.roulade.t / P.roulade.duree));
    } else if (j.bouge || j.roulade) {
      pl = L.marche;
      col = Math.floor(j.tAnim * pl.fps) % pl.images;
    } else if (L.repos.lignes[d] !== undefined || (d === 'gauche' && L.repos.lignes.droite !== undefined)) {
      pl = L.repos;
      col = Math.floor(j.tAnim * pl.fps) % pl.images;
    } else {
      pl = L.marche; // pas de repos dans cette direction : 1re image de la marche
      col = 0;
    }
    let ligne = pl.lignes[d];
    let miroir = false;
    if (ligne === undefined && d === 'gauche' && pl.lignes.droite !== undefined) {
      ligne = pl.lignes.droite;
      miroir = true;
    }
    // (sa tenue, choisie au porte-manteau : rendu/skins.js)
    return { image: (j.skin && img.tenues?.[j.skin]?.[pl.image]) || img[pl.image], col, ligne: ligne ?? 0, miroir, bob: P.bob ? (col % 2) * P.echelle : 0, repos: pl === L.repos };
  }

  function dessinerJoueur(j, im) {
    const P = cfg.joueur;
    const s = P.echelle;
    const C = P.case;
    ctx.save();
    ctx.translate(Math.round(j.x), Math.round(j.y - j.z));
    if (j.roulade && !P.planches.roulade) {
      const milieu = Math.round(7 * s);
      ctx.translate(0, -milieu);
      ctx.rotate(j.tour);
      ctx.translate(0, milieu);
    }
    if (im.miroir) ctx.scale(-1, 1);
    ctx.drawImage(im.image, im.col * C, im.ligne * C, C, C, -P.pied[0] * s, -P.pied[1] * s, C * s, C * s);
    ctx.restore();
  }

  // Image de l'arme en main : [colonne, ligne] dans sa planche.
  function imageArme(A, a, temps) {
    const I = A.images;
    if (!I) return [0, 0];
    if (a.etat === 'tir' && I.tir) return [Math.min(I.tir[1] - 1, Math.floor(a.tEtat * I.tir[2])), I.tir[0]];
    if (a.etat === 'recharge' && I.recharge) return [Math.min(I.recharge[1] - 1, Math.floor((1 - a.recharge / A.recharge) * I.recharge[1])), I.recharge[0]];
    if (I.repos) return [Math.floor(temps * I.repos[2]) % I.repos[1], I.repos[0]];
    return [0, 0];
  }

  function dessinerArme(m, a, bob) {
    if (a.visible <= 0) return;
    const A = cfg.armes[a.choix];
    const G = cfg.maniement;
    const [col, ligne] = imageArme(A, a, m.temps);
    const [cl, ch] = A.case;
    // Rangée / sortie : elle rétrécit vers la main et s'efface ; en sortant,
    // elle grandit avec un petit rebond.
    const v = a.visible;
    let taille = v;
    if (a.sortie > 0 && a.sortie < 1) taille = 1 - Math.pow(1 - v, 3) + G.rebond * Math.sin(Math.PI * v);
    // Arme sans animation de recharge : elle se lève un peu, en douceur,
    // reste levée, puis redescend (CONFIG.maniement.recharge).
    let leve = 0;
    let baisse = 0;
    if (a.etat === 'recharge' && !A.images?.recharge) {
      const R = G.recharge;
      const p = 1 - a.recharge / A.recharge;
      const doux = (t) => t * t * (3 - 2 * t);
      const env = doux(Math.min(1, p / R.monte)) * doux(Math.min(1, (1 - p) / R.descend));
      leve = env * R.angle;
      baisse = env * R.baisse;
    }
    ctx.save();
    ctx.globalAlpha = Math.min(1, v * 1.6);
    ctx.translate(Math.round(a.pivot.x), Math.round(a.pivot.y + bob + baisse));
    // Idle : balancement doux, qui s'installe progressivement
    const I = G.idle;
    const calme = a.calme - I.attente;
    const balance = calme > 0 ? Math.sin((calme * 2 * Math.PI) / I.balance.periode) * I.balance.angle * Math.min(1, calme / 0.6) : 0;
    ctx.rotate(a.angle + (a.retourne ? leve - balance : balance - leve));
    ctx.scale(taille, a.retourne ? -taille : taille);
    // Avec ses accessoires visibles (pieces-arme.js) : une planche recomposée, aux cases plus grandes
    const P = cfg.maniement.piecesEnMain ? plancheAvecPieces(img.armes[a.choix], A, accessoiresArme(m, a.choix), cfg.maniement.couleurs['#000000'], cfg.maniement.contour) : null;
    const planche = P ? P.image : img.armes[a.choix];
    const [pl, ph] = P ? [P.cl, P.ch] : [cl, ch];
    const [mx, my] = P ? [P.dx, P.dy] : [0, 0];
    ctx.drawImage(imageAvecReflet(planche, col * pl, ligne * ph, pl, ph, a), 0, 0, pl, ph, -A.pivot[0] - mx - Math.round(a.recul), -A.pivot[1] - my, pl, ph);
    ctx.restore();
    // Étincelle au bout du canon, juste après le passage du reflet
    if (calme > 0) {
      const R = I.reflet;
      const e = (calme % R.periode) - R.duree * 0.8;
      if (e > 0 && e < I.etincelle.duree) {
        const u = e / I.etincelle.duree;
        const r = u < 0.25 || u > 0.75 ? 1 : 2; // petite, grande, petite
        // bout du canon, balancement compris
        const allonge = cfg.maniement.piecesEnMain && accessoiresArme(m, a.choix).bouche === 'silencieux' ? ALLONGE_SILENCIEUX / (A.taille ?? 1) : 0;
        const b = pointArme(A, { ...a, angle: a.angle + (a.retourne ? -balance : balance) }, A.bouche[0] + allonge, A.bouche[1]);
        const x = Math.round(b.x);
        const y = Math.round(b.y + bob) - 2;
        ctx.fillStyle = I.etincelle.couleur;
        ctx.fillRect(x - r, y, 2 * r + 1, 1);
        ctx.fillRect(x, y - r, 1, 2 * r + 1);
      }
    }
  }

  // Reflet de l'idle : une bande claire en biais qui traverse le métal, posée
  // seulement sur les pixels de l'arme (le contour blanc et les mains restent blancs).
  const toileReflet = document.createElement('canvas');
  const gr = toileReflet.getContext('2d');
  function imageAvecReflet(planche, sx, sy, cl, ch, a) {
    const I = cfg.maniement.idle;
    const R = I.reflet;
    if (toileReflet.width < cl || toileReflet.height < ch) {
      toileReflet.width = Math.max(toileReflet.width, cl);
      toileReflet.height = Math.max(toileReflet.height, ch);
    }
    gr.clearRect(0, 0, toileReflet.width, toileReflet.height);
    gr.globalCompositeOperation = 'source-over';
    gr.drawImage(planche, sx, sy, cl, ch, 0, 0, cl, ch);
    const t = a.calme - I.attente;
    const u = t > 0 ? (t % R.periode) / R.duree : 1;
    if (u < 1) {
      gr.globalCompositeOperation = 'source-atop';
      gr.fillStyle = R.couleur;
      const debut = -ch * R.pente - R.largeur;
      const x0 = debut + u * (cl - debut);
      for (let y = 0; y < ch; y++) gr.fillRect(Math.round(x0 + (ch - y) * R.pente), y, R.largeur, 1);
    }
    return toileReflet;
  }


  function dessinerMannequin(m, mq) {
    const C = cfg.mannequin;
    const [nom, f] = imageMannequin(mq, cfg, m.temps);
    const [cl, ch] = C.case;
    const [px, py] = C.pied;
    const dx = mq.secoue > 0 ? mq.sens : 0;
    // Tourné vers le héros : de face s'il est devant ou derrière, de plus en
    // plus de profil quand il passe sur le côté
    const vx = m.joueur.x - mq.x;
    const vy = m.joueur.y - mq.y;
    const cote = Math.abs(vx) / (Math.hypot(vx, vy) || 1);
    const tour = cote < 0.45 ? 0 : cote < 0.8 ? 1 : 2;
    const planche = img.mannequin[mq.flash > 0 ? nom + 'Flash' : nom][tour];
    ctx.drawImage(planche, f * cl, 0, cl, ch, Math.round(mq.x + dx - px), Math.round(mq.y - py), cl, ch);
  }

  // Ombre portée du mannequin : sa silhouette couchée au sol, étirée à
  // l'opposé de la lampe de la pièce (le ventilateur de la planque)
  function ombreMannequin(m, mq) {
    const C = cfg.mannequin;
    const O = C.ombrePortee;
    const [nom, f] = imageMannequin(mq, cfg, m.temps);
    const [cl, ch] = C.case;
    const [px, py] = C.pied;
    const lampe = planque.lampe(m) ?? { x: mq.x + 60, y: mq.y + 60 };
    let ux = mq.x - lampe.x;
    let uy = mq.y - lampe.y;
    const n = Math.hypot(ux, uy) || 1;
    ux /= n;
    uy /= n;
    ctx.save();
    ctx.globalAlpha = O.force;
    // (x, y) de l'image, y compté depuis les pieds (négatif vers le haut) →
    // sol : chaque px de hauteur recule de `longueur` px loin de la lampe
    ctx.translate(Math.round(mq.x), Math.round(mq.y));
    // (jamais tout à fait à plat : au moins `epaisseur` px par px de hauteur vers le haut)
    ctx.transform(1, 0, -O.longueur * ux, Math.max(O.epaisseur, -O.longueur * uy), 0, 0);
    ctx.drawImage(img.mannequin[nom + 'Ombre'][0], f * cl, 0, cl, ch, -px, -py, cl, ch);
    ctx.restore();
  }

  function dessinerEffet(e) {
    const E = cfg.effets[e.sorte];
    const [cl, ch] = E.case;
    const f = Math.min(E.images - 1, Math.floor(e.t * E.fps));
    ctx.save();
    ctx.globalAlpha = e.opacite;
    ctx.translate(e.x, e.y);
    if (e.miroir) ctx.scale(-1, 1);
    ctx.drawImage(img.effets[e.sorte], f * cl, 0, cl, ch, -E.ancre[0], -E.ancre[1], cl, ch);
    ctx.restore();
  }

  // Ennemi : apparition (cercle au sol puis silhouette qui clignote), marche,
  // flash quand il est touché ou va tirer, mort.
  function dessinerEnnemi(m, e) {
    const E = cfg.ennemis[e.sorte];
    const C = E.case;
    const P = E.planches;
    if (e.etat === 'apparait') {
      if (e.t < 0) return;
      const u = e.t / cfg.apparition;
      const r = Math.round(3 + E.rayon * 1.4 * u);
      ctx.fillStyle = e.elite ? couleurElite(e) : '#b48ee0';
      ctx.globalAlpha = 0.9;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2 + u * 3;
        ctx.fillRect(Math.round(e.x + Math.cos(a) * r), Math.round(e.y + Math.sin(a) * r * 0.45), 1, 1);
      }
      ctx.globalAlpha = 1;
      if (u < 0.5 || Math.floor(e.t * 20) % 2) return;
    }
    signesAuSol(m, e, E);
    // Bandit manchot : la machine à sous de la planque, en 3D
    if (E.modele) {
      const previent = ennemiPrevient(m, e);
      const blanc = e.etat === 'apparait' || e.flash > 0 || (previent && Math.floor(m.temps * 14) % 2 === 0);
      if (e.etat === 'meurt') ctx.globalAlpha = Math.max(0, 1 - e.t / 0.9);
      const tremble = previent ? Math.round(Math.sin(m.temps * 60) * 1.2) : 0;
      const R = planque.imageMeuble(E.modele, { flash: blanc ? 1 : 0, echelle: e.taille ?? 1 });
      const x = Math.round(e.x - R.ox) + tremble;
      const y = Math.round(e.y - R.oy);
      // (le moteur la cerne de noir ; l'anneau blanc des sprites autour, et
      // le liseré d'une élite encore autour)
      if (e.elite) {
        const rouge = silhouetteCouleur(R.image, couleurElite(e));
        const a = ctx.globalAlpha;
        ctx.globalAlpha = a * (0.75 + 0.25 * Math.sin(m.temps * 8));
        for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, -1], [-1, 1], [1, 1]]) ctx.drawImage(rouge, x + dx, y + dy);
        ctx.globalAlpha = a;
      }
      if (!blanc && E.contour !== null) {
        const bord = anneau(R.image, '#ffffff');
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(bord, x + dx, y + dy);
      }
      ctx.drawImage(R.image, x, y);
      ctx.globalAlpha = 1;
      signesEnHaut(m, e, E);
      return;
    }
    let nom = 'marche';
    let f = 0;
    if (e.etat === 'meurt' && P.mort) {
      nom = 'mort';
      f = Math.min(P.mort.images - 1, Math.floor(e.t * P.mort.fps));
    } else if (e.b?.anim && P[e.b.anim.nom] && e.etat === 'actif') {
      // Boss : la planche que son attaque impose, à l'avancée `u` (0 → 1 ;
      // le crapaud qui se ramasse, saute, ouvre la bouche)
      nom = e.b.anim.nom;
      f = Math.max(0, Math.min(P[nom].images - 1, Math.floor(e.b.anim.u * P[nom].images)));
    } else if (P.frappe && e.frappe && (e.frappe.phase === 'prepare' || m.temps - (e.frappe.coup ?? -9) < P.frappe.apres)) {
      // Golem : il lève les bras pendant le préavis, frappe, puis se relève
      nom = 'frappe';
      const Q = P.frappe;
      if (e.frappe.phase === 'prepare') f = Math.min(Q.leve - 1, Math.floor((1 - e.frappe.t / (e.frappe.preavis ?? E.frappe.preavis)) * Q.leve));
      else f = Math.min(Q.images - 1, Q.leve + Math.floor(((m.temps - e.frappe.coup) / Q.apres) * (Q.images - Q.leve)));
    } else if (P.tir && E.laser && e.laser && (e.laser.phase === 'vise' || e.laser.phase === 'fige' || m.temps - (e.laser.coup ?? -9) < 0.2)) {
      // Crapaud : il se gonfle en visant, ouvre la bouche en crachant
      nom = 'tir';
      const n = P.tir.images - 1;
      if (e.laser.phase === 'vise') f = Math.min(n - 1, Math.floor((1 - e.laser.t / E.laser.vise) * n));
      else f = e.laser.phase === 'fige' ? n - 1 : n;
    } else if (e.anim && P[e.anim]) {
      // Visée du squelette : son épée se lève sur la durée ; ruée : en boucle
      nom = e.anim;
      const Q = P[nom];
      f = Q.fps ? Math.floor(e.tAnim * Q.fps) % Q.images : Math.min(Q.images - 1, Math.floor((1 - e.ch.t / E.charge.preparation) * Q.images));
    } else if (P.tir && E.tir && e.tir < E.tir.preavis && e.etat === 'actif') {
      // Zombie : il se penche et ouvre la bouche avant de cracher
      nom = 'tir';
      const suite = P.tir.suite ?? [...Array(P.tir.images).keys()]; // (sans le coup de griffe blanc)
      f = suite[Math.min(suite.length - 1, Math.floor((1 - e.tir / E.tir.preavis) * suite.length))];
    } else if (P.repos && Math.hypot(e.vx, e.vy) < 10) {
      nom = 'repos';
      f = Math.floor(e.tAnim * P.repos.fps) % P.repos.images;
    } else f = Math.floor(e.tAnim * P.marche.fps) % P.marche.images;
    // Blanc : touché (ou qui apparaît, ou qui meurt). Le préavis du boss
    // clignote aussi ; celui des tireurs est une bulle qui gonfle (plus bas).
    const previent = ennemiPrevient(m, e);
    const clignote = e.b || e.chef || E.frappe || E.explosion || E.laser; // (préavis : il clignote en blanc ; la bombe, de plus en plus vite)
    const vitesseClignote = E.explosion && e.meche != null ? 10 + 30 * (1 - e.meche / E.explosion.meche) : 14;
    const blanc = e.etat === 'apparait' || e.flash > 0 || (clignote && previent && Math.floor(m.temps * vitesseClignote) % 2 === 0) || (e.etat === 'meurt' && !P.mort && Math.floor(e.t * 16) % 2 === 0);
    if (e.etat === 'meurt' && !P.mort) ctx.globalAlpha = Math.max(0, 1 - e.t / 0.9);
    if (e.etat === 'meurt' && P.mort) ctx.globalAlpha = Math.max(0, Math.min(1, (P.mort.images / P.mort.fps + 0.25 - e.t) / 0.25));
    const vise = (e.b?.attaque === 'ruee' && e.b.sous === 'vise') || e.ch?.phase === 'vise';
    const dir = e.ch ? e.ch.dir : e.b?.dir;
    if (e.cache) ctx.globalAlpha = E.spectre.min; // fantôme effacé
    const charge = !e.b && previent && E.tir && e.tir < E.tir.preavis ? 1 - e.tir / E.tir.preavis : 0; // tireur qui va tirer (0 → 1)
    const tremble = vise || e.b?.colere > 0 ? Math.round(Math.sin(m.temps * 60) * 1.5) : charge > 0.5 ? Math.round(Math.sin(m.temps * 70) * 0.6) : 0;
    // Ruée du boss : ligne rouge au sol dans la direction où il va foncer
    if (vise) {
      ctx.fillStyle = '#e0566c';
      const a0 = ctx.globalAlpha;
      ctx.globalAlpha = 1;
      for (let d = 20; d < 150; d += 6) if (Math.floor(m.temps * 12 + d / 6) % 2) ctx.fillRect(Math.round(e.x + dir[0] * d), Math.round(e.y - 4 + dir[1] * d), 2, 2);
      ctx.globalAlpha = a0;
    }
    // Variantes (le soldat) : ses propres planches (suffixe), et son arme
    const V = E.variantes?.[e.variante ?? 0];
    if (V?.suffixe && P[nom + V.suffixe]) nom += V.suffixe;
    const visee = V && e.etat !== 'meurt' ? angleArme(m, e) : null;
    const planche = img.ennemis[e.sorte][blanc ? nom + 'Flash' : nom];
    // Mini-boss : dessiné `taille` fois plus grand, depuis ses pieds
    const k = e.taille ?? 1;
    if (k !== 1) {
      ctx.save();
      ctx.translate(Math.round(e.x), Math.round(e.y));
      ctx.scale(k, k);
      ctx.translate(-Math.round(e.x), -Math.round(e.y));
    }
    const px = Math.round(e.x - E.pied[0]) + tremble;
    const py = Math.round(e.y - E.pied[1] - (e.z ?? 0) / k); // (en l'air : le crapaud qui saute)
    // Garde : son bouclier, derrière lui quand il pare vers le haut
    const bouclier = e.garde != null && e.etat !== 'meurt' && img.ennemis[e.sorte].bouclier;
    const derriere = bouclier && Math.sin(e.garde) < -0.4;
    if (derriere) dessinerBouclier(m, e, E, blanc, tremble);
    // Retourné quand il marche à l'opposé du sens de son sprite
    const miroir = E.regard && e.face !== E.regard;
    if (miroir) {
      ctx.save();
      ctx.translate(Math.round(e.x) * 2 + tremble * 2, 0);
      ctx.scale(-1, 1);
    }
    // Élite : liseré d'un pixel (qui palpite un peu), rouge, ou de la couleur
    // de son affixe
    if (e.elite) {
      const rouge = e.affixe ? silhouetteCouleur(img.ennemis[e.sorte][nom], couleurElite(e)) : img.ennemis[e.sorte][nom + 'Rouge'];
      const a = ctx.globalAlpha;
      ctx.globalAlpha = a * (0.75 + 0.25 * Math.sin(m.temps * 8));
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) ctx.drawImage(rouge, f * C, 0, C, C, px + dx, py + dy, C, C);
      ctx.globalAlpha = a;
    }
    ctx.drawImage(planche, f * C, 0, C, C, px, py, C, C);
    if (E.dore && !blanc && e.etat !== 'meurt') eclatDore(m, e, img.ennemis[e.sorte][nom], f, C, px, py); // (le Crapaud doré)
    if (miroir) ctx.restore();
    if (bouclier && !derriere) dessinerBouclier(m, e, E, blanc, tremble);
    if (k !== 1) ctx.restore();
    if (visee != null) dessinerArmeEnnemi(m, e, visee, blanc, tremble); // (toujours devant lui)
    ctx.globalAlpha = 1;
    // Préavis de tir : une bulle gonfle au goulot, de plus en plus vite
    if (charge > 0 && e.etat === 'actif') {
      const r = Math.max(1, Math.round(E.tir.rayon * (0.35 + 0.65 * charge)));
      const b = tirs.imageBulle(r, 0);
      ctx.drawImage(b, Math.round(e.x - b.width / 2) + tremble, Math.round(e.y + E.corps[1] - b.height / 2 + 1));
    }
    signesEnHaut(m, e, E);
  }

  // Le monde déjà dessiné, agrandi `k` fois autour de (x, y) (coordonnées du
  // monde) : recopié à part, puis reposé en plus grand, pixels nets
  let toileZoom = null;
  function zoomer(Z, ox, oy, L, Hh) {
    if (!toileZoom || toileZoom.width !== L || toileZoom.height !== Hh) {
      toileZoom = document.createElement('canvas');
      toileZoom.width = L;
      toileZoom.height = Hh;
    }
    const g = toileZoom.getContext('2d');
    g.clearRect(0, 0, L, Hh);
    g.drawImage(toile, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (vide) ctx.clearRect(0, 0, L, Hh);
    else {
      ctx.fillStyle = cfg.ecran.fond;
      ctx.fillRect(0, 0, L, Hh);
    }
    const fx = Z.x + ox;
    const fy = Z.y + oy;
    ctx.setTransform(Z.k, 0, 0, Z.k, fx - fx * Z.k, fy - fy * Z.k);
    ctx.drawImage(toileZoom, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // Le bouclier du garde, tenu du côté où il pare (e.garde) : devant son
  // corps, décalé de `ecart` ; il recule d'un pixel et flashe quand il pare
  function dessinerBouclier(m, e, E, blanc, tremble) {
    const I = img.ennemis[e.sorte];
    const choc = m.temps - (e.pare ?? -9) < 0.09;
    const b = blanc || choc ? I.bouclierFlash : I.bouclier;
    const [ex, ey] = E.bouclier.ecart;
    const r = choc ? 1 : 0;
    const cx = e.x + Math.cos(e.garde) * (ex - r);
    const cy = e.y + E.corps[1] * 0.42 + Math.sin(e.garde) * (ey - r);
    ctx.drawImage(b, Math.round(cx - b.width / 2) + tremble, Math.round(cy - b.height / 2));
  }

  // Où vise un ennemi armé : son laser s'il vise, sinon le héros le plus proche
  function angleArme(m, e) {
    const l = e.laser;
    if (l && (l.phase === 'vise' || l.phase === 'fige' || m.temps - (l.coup ?? -9) < 0.25) && l.angle != null) return l.angle;
    const [x, y] = prise(cfg, e);
    let cible = null;
    for (const P of m.joueurs) if (!P.aTerre && (!cible || Math.hypot(P.joueur.x - e.x, P.joueur.y - e.y) < Math.hypot(cible.x - e.x, cible.y - e.y))) cible = P.joueur;
    cible ??= m.joueur;
    return Math.atan2(cible.y - 10 - y, cible.x - x);
  }
  // Son arme (le soldat) : tenue à `prise`, tournée vers `angle` (retournée à
  // gauche), cernée de blanc ; elle recule un instant quand il tire. Le chef
  // tient une arme du héros (son icône, déjà cernée, décalée d'un pixel).
  function dessinerArmeEnnemi(m, e, angle, blanc, tremble) {
    const V = armeTenue(cfg, e);
    let im;
    let bord = 0;
    if (e.chef && cfg.ennemis[e.sorte].armeChef) {
      im = img.icones[cfg.armes.findIndex((A) => A.nom === V.nom)];
      bord = 1;
    } else im = img.ennemis[e.sorte].armes?.[e.variante ?? 0]?.im;
    if (!V || !im) return;
    const k = V.echelle;
    const [x, y] = prise(cfg, e, angle);
    const recul = Math.max(0, 1 - (m.temps - (e.laser?.coup ?? -9)) / 0.12) * 3;
    ctx.save();
    ctx.translate(Math.round(x) + tremble, Math.round(y));
    ctx.rotate(angle);
    ctx.scale(k, Math.cos(angle) < 0 ? -k : k);
    ctx.translate(-V.prise[0] - bord - Math.round(recul), -V.prise[1] - bord);
    const b = silhouetteCouleur(im, '#ffffff');
    if (!bord) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(b, dx, dy);
    ctx.drawImage(blanc ? b : im, 0, 0);
    ctx.restore();
  }

  // Silhouette d'une image dans une couleur (gardée)
  const silhouettes = new Map();
  function silhouetteCouleur(im, couleur) {
    const cle = couleur;
    let parIm = silhouettes.get(im);
    if (!parIm) silhouettes.set(im, (parIm = new Map()));
    if (parIm.has(cle)) return parIm.get(cle);
    const c = document.createElement('canvas');
    c.width = im.width;
    c.height = im.height;
    const g = c.getContext('2d');
    g.drawImage(im, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = couleur;
    g.fillRect(0, 0, c.width, c.height);
    parIm.set(cle, c);
    return c;
  }

  // Sous l'ennemi (au sol, avant lui) : le cercle de frappe du golem, qui grandit
  function signesAuSol(m, e, E) {
    if (e.etat !== 'actif') return;
    if (e.frappe?.phase === 'prepare') {
      const F = E.frappe;
      const k = e.taille ?? 1;
      const u = 1 - Math.max(0, e.frappe.t) / (e.frappe.preavis ?? F.preavis);
      const r = e.frappe.rayon ?? F.rayon * k; // (le Videur : celui de son attaque)
      ctx.fillStyle = '#e0566c';
      for (const [rr, alpha] of [[r, 0.55], [r * u, 0.95]]) {
        ctx.globalAlpha = alpha;
        const n = Math.max(12, Math.round(rr * 0.9));
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          ctx.fillRect(Math.round(e.x + Math.cos(a) * rr), Math.round(e.y + Math.sin(a) * rr * 0.77), 1, 1);
        }
      }
      ctx.globalAlpha = 0.18 * u;
      ctx.beginPath();
      ctx.ellipse(e.x, e.y, r * u, r * u * 0.77, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // Au-dessus de l'ennemi : laser du tireur, lien du soigneur, bulle d'une
  // élite (le bouclier du garde : dessinerBouclier)
  let enOmbre = false; // (la passe des ombres portées dessine les ennemis)
  function signesEnHaut(m, e, E) {
    if (e.etat !== 'actif' || enOmbre) return;
    const G = gabarit(cfg, e);
    // Tireur : le laser jusqu'au premier mur (il suit, puis se fige et clignote)
    const l = e.laser;
    if (l && (l.phase === 'vise' || l.phase === 'fige')) {
      const [x0, y0] = armeTenue(cfg, e) ? canon(cfg, e, l.angle) : [e.x + Math.cos(l.angle) * 8, e.y + G.corps[1] * 0.6 + Math.sin(l.angle) * 8];
      let d = 0;
      const dans = (x, y) => x > 0 && y > 0 && x < m.salle.W && y < m.salle.H; // (pas à travers une porte)
      while (d < 420 && dans(x0 + Math.cos(l.angle) * d, y0 + Math.sin(l.angle) * d) && !murEn(m, x0 + Math.cos(l.angle) * d, y0 + Math.sin(l.angle) * d + 8)) d += 3;
      if (l.phase === 'vise' || Math.floor(m.temps * 24) % 2 === 0) {
        ctx.globalAlpha = l.phase === 'vise' ? 0.55 : 1;
        dessinerLaser(x0, y0, x0 + Math.cos(l.angle) * d, y0 + Math.sin(l.angle) * d, m.temps);
        ctx.globalAlpha = 1;
      }
    }
    // Soigneur : un trait vert jusqu'à celui qu'il soigne
    if (e.lien && e.lien.t > 0) {
      const c = m.ennemis.find((o) => o.id === e.lien.id);
      if (c) {
        const x0 = e.x;
        const y0 = e.y - 14;
        const x1 = c.x;
        const y1 = c.y + gabarit(cfg, c).corps[1] / 2;
        const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 3));
        ctx.globalAlpha = Math.min(1, e.lien.t * 4);
        for (let i = 0; i <= n; i++) {
          ctx.fillStyle = (i + Math.floor(m.temps * 20)) % 3 ? '#3dff7f' : '#ffffff';
          ctx.fillRect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), 1, 1);
        }
        ctx.globalAlpha = 1;
      }
    }
    // Crapaud doré : sa langue (pointillée quand il vise, puis qui claque)
    if (e.b?.langue) dessinerLangue(m, e);
    // Jackpot : ses trois rouleaux au-dessus de lui
    if (e.b?.symboles) dessinerRouleaux(m, e, G);
    // Élite : bulle du bouclier
    if (e.bulle > 0) {
      const r = Math.max(G.corps[2], -G.corps[1]) * 0.62;
      const cy = e.y + G.corps[1] / 2;
      ctx.fillStyle = cfg.ennemis.elite.affixes.bouclier.couleur;
      ctx.globalAlpha = 0.35 + 0.5 * (e.bulle / e.bulleMax);
      const n = Math.round(r * 4);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + m.temps;
        if (i % 4 === 3) continue;
        ctx.fillRect(Math.round(e.x + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1);
      }
      ctx.globalAlpha = 1;
    }
  }

  // La langue du crapaud : en visée, une ligne pointillée rose qui clignote
  // jusqu'à sa portée ; quand elle claque, un trait épais (bord sombre, cœur
  // rose, reflet clair) et le bout rond
  function dessinerLangue(m, e) {
    const L = e.b.langue;
    const [x0, y0] = boucheCrapaud(e);
    const cx = Math.cos(L.a);
    const cy = Math.sin(L.a);
    if (L.vise) {
      const portee = cfg.ennemis[e.sorte].attaques.langue.portee;
      ctx.fillStyle = '#e86a8a';
      for (let d = 6; d < portee; d += 5) if (Math.floor(m.temps * 14 + d / 5) % 2) ctx.fillRect(Math.round(x0 + cx * d), Math.round(y0 + cy * d), 2, 2);
      return;
    }
    const n = Math.max(1, Math.round(L.l));
    for (const [ep, coul] of [[6, '#5e1830'], [4, '#e86a8a'], [2, '#ffb0c4']]) {
      ctx.fillStyle = coul;
      for (let i = 0; i <= n; i++) ctx.fillRect(Math.round(x0 + cx * i - ep / 2), Math.round(y0 + cy * i - ep / 2), ep, ep);
    }
    const bx = Math.round(x0 + cx * n);
    const by = Math.round(y0 + cy * n);
    ctx.fillStyle = '#5e1830';
    ctx.fillRect(bx - 5, by - 4, 10, 8);
    ctx.fillRect(bx - 4, by - 5, 8, 10);
    ctx.fillStyle = '#e86a8a';
    ctx.fillRect(bx - 4, by - 3, 8, 6);
    ctx.fillRect(bx - 3, by - 4, 6, 8);
    ctx.fillStyle = '#ffd1dc';
    ctx.fillRect(bx - 3, by - 3, 3, 2);
  }

  // Les symboles des rouleaux du Jackpot (7 × 7, une lettre par couleur)
  const SYMBOLES = {
    sept: ['RRRRRRR', 'RRRRRRR', '....RR.', '...RR..', '..RR...', '..RR...', '..RR...'],
    cerise: ['....GG.', '...G.G.', '..G..G.', '.G...G.', 'RR..RR.', 'RRR.RRR', '.R...R.'],
    cloche: ['...O...', '..OOO..', '.OOOOO.', '.OOWOO.', '.OOOOO.', 'OOOOOOO', '...D...'],
    bar: ['.......', 'KKKKKKK', 'KWWWWWK', 'KKKKKKK', 'KWWWWWK', 'KKKKKKK', '.......'],
    diamant: ['...C...', '..CWC..', '.CCWCC.', 'CCCCCCC', '.CCCCC.', '..CCC..', '...C...'],
    jeton: ['..RRR..', '.RWRWR.', 'RRRRRRR', 'RWRRRWR', 'RRRRRRR', '.RWRWR.', '..RRR..'],
  };
  const TONS = { R: '#e0283f', G: '#3dbb5a', O: '#f4b83d', D: '#8a5a14', K: '#2a2230', W: '#ffffff', C: '#6fd3ff' };
  function dessinerRouleaux(m, e, G) {
    const noms = Object.keys(SYMBOLES);
    const k = 2;
    const c = 11; // (une case : 7 px et un cadre)
    const l = (c * 3 + 2) * k;
    const x0 = Math.round(e.x - l / 2);
    const y0 = Math.round(e.y + G.corps[1] - c * k - 8);
    ctx.fillStyle = '#0a070d';
    ctx.fillRect(x0 - 2, y0 - 2, l + 4, c * k + 4);
    ctx.fillStyle = '#f4d58d';
    ctx.fillRect(x0 - 1, y0 - 1, l + 2, c * k + 2);
    for (let i = 0; i < 3; i++) {
      const bx = x0 + i * (c + 1) * k;
      ctx.fillStyle = '#fff6e0';
      ctx.fillRect(bx, y0, c * k, c * k);
      // (un rouleau qui tourne : les symboles défilent, flous)
      const s = e.b.symboles[i] ?? noms[Math.floor(m.temps * 18 + i * 2) % noms.length];
      const tourne = e.b.symboles[i] == null;
      const dy = tourne ? Math.floor((m.temps * 120) % (c * k)) - (c * k) / 2 : 0;
      const motif = SYMBOLES[s] ?? SYMBOLES.sept;
      ctx.save();
      ctx.beginPath();
      ctx.rect(bx, y0, c * k, c * k);
      ctx.clip();
      ctx.globalAlpha = tourne ? 0.55 : 1;
      for (let v = 0; v < 7; v++)
        for (let u = 0; u < 7; u++) {
          const t = motif[v][u];
          if (t === '.') continue;
          ctx.fillStyle = TONS[t];
          ctx.fillRect(bx + (2 + u) * k, y0 + (2 + v) * k + dy, k, k);
        }
      ctx.restore();
    }
    // (trois pareils : le cadre clignote)
    const S = e.b.symboles;
    if (S[0] && S[0] === S[1] && S[1] === S[2] && Math.floor(m.temps * 8) % 2) {
      ctx.fillStyle = '#ff4d5e';
      ctx.fillRect(x0 - 2, y0 - 2, l + 4, 1);
      ctx.fillRect(x0 - 2, y0 + c * k + 1, l + 4, 1);
    }
  }

  // Les cercles au sol de ce qui va tomber (m.alertes : rochers du Videur,
  // pièces du Jackpot, l'ombre où retombe le crapaud) : un pointillé rouge,
  // un disque qui grandit à l'intérieur
  function dessinerAlertes(m) {
    for (const a of m.alertes ?? []) {
      const u = Math.min(1, a.t / a.duree);
      ctx.fillStyle = a.genre === 'piece' ? '#f4b83d' : '#e0566c';
      for (const [rr, alpha] of [[a.r, 0.6], [a.r * u, 0.95]]) {
        ctx.globalAlpha = alpha;
        const n = Math.max(10, Math.round(rr * 0.9));
        for (let i = 0; i < n; i++) {
          const an = (i / n) * Math.PI * 2;
          ctx.fillRect(Math.round(a.x + Math.cos(an) * rr), Math.round(a.y + Math.sin(an) * rr * 0.77), 1, 1);
        }
      }
      ctx.globalAlpha = 0.16 + 0.14 * u;
      ctx.beginPath();
      ctx.ellipse(a.x, a.y, a.r * u, a.r * u * 0.77, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  // … et ce qui tombe (par-dessus tout le monde) : un rocher, une pièce d'or qui tourne
  function dessinerChutes(m) {
    for (const a of m.alertes ?? []) {
      if (a.genre !== 'rocher' && a.genre !== 'piece') continue;
      const u = a.t / a.duree;
      if (u < 0.55) continue;
      const h = Math.pow(1 - (u - 0.55) / 0.45, 2) * 150;
      const x = Math.round(a.x);
      const y = Math.round(a.y - 6 - h);
      if (a.genre === 'rocher') {
        ctx.fillStyle = '#0a070d';
        ctx.fillRect(x - 6, y - 4, 12, 9);
        ctx.fillRect(x - 5, y - 5, 10, 11);
        ctx.fillStyle = '#6b5d52';
        ctx.fillRect(x - 5, y - 3, 10, 7);
        ctx.fillRect(x - 4, y - 4, 8, 9);
        ctx.fillStyle = '#9a8a78';
        ctx.fillRect(x - 4, y - 3, 5, 3);
        ctx.fillStyle = '#4a3f36';
        ctx.fillRect(x + 1, y + 2, 3, 2);
      } else {
        const w = Math.max(1, Math.round(Math.abs(Math.cos(a.t * 14)) * 4));
        ctx.fillStyle = '#0a070d';
        ctx.fillRect(x - w - 1, y - 5, w * 2 + 2, 10);
        ctx.fillStyle = '#b07a2c';
        ctx.fillRect(x - w, y - 4, w * 2, 8);
        ctx.fillStyle = '#f4d58d';
        ctx.fillRect(x - w, y - 4, Math.max(1, w * 2 - 1), 7);
        ctx.fillStyle = '#fff6d8';
        ctx.fillRect(x - w + 1, y - 3, 1, 2);
      }
    }
  }

  // L'or d'un ennemi doré (CONFIG.ennemis[…].dore) : une bande claire qui
  // le balaie en biais toutes les 2,4 s (seulement sur ses pixels), et des
  // étincelles en croix qui s'allument sur lui. Dessiné juste après son
  // image, dans le même repère (agrandi, retourné).
  const toileDore = document.createElement('canvas');
  function eclatDore(m, e, planche, f, C, px, py) {
    if (enOmbre) return;
    const t = m.temps + (e.id % 7) * 0.31;
    const u = (t % 2.4) / 0.5;
    if (u < 1) {
      toileDore.width = toileDore.height = C;
      const g = toileDore.getContext('2d');
      g.fillStyle = '#fffbe0';
      const x0 = -C + u * (C * 2 + 8);
      for (let yy = 0; yy < C; yy++) {
        const xs = Math.round(x0 + (C - yy) * 0.6);
        g.fillRect(xs, yy, 5, 1);
        g.fillRect(xs + 8, yy, 2, 1);
      }
      g.globalCompositeOperation = 'destination-in';
      g.drawImage(planche, f * C, 0, C, C, 0, 0, C, C);
      const a = ctx.globalAlpha;
      ctx.globalAlpha = a * 0.75;
      ctx.drawImage(toileDore, px, py);
      ctx.globalAlpha = a;
    }
    // (deux étincelles, chacune à une nouvelle place à chaque fois, sur le corps)
    const G = cfg.ennemis[e.sorte];
    for (let k = 0; k < 2; k++) {
      const v = ((t * 1.1 + k * 0.55) % 1.3) / 0.45;
      if (v >= 1) continue;
      const n = Math.floor((t * 1.1 + k * 0.55) / 1.3) * 7 + k * 3;
      const hx = ((Math.sin(n * 12.9898 + e.id) * 43758.5453) % 1 + 1) % 1;
      const hy = ((Math.sin(n * 78.233 + e.id) * 12345.678) % 1 + 1) % 1;
      const sx = Math.round(px + G.pied[0] + G.corps[0] * 0.8 + G.corps[2] * 0.8 * hx);
      const sy = Math.round(py + G.pied[1] + G.corps[1] * 0.85 + -G.corps[1] * 0.6 * hy);
      const bras = v < 0.5 ? (v < 0.2 ? 1 : 2) : v < 0.8 ? 1 : 0;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx, sy, 1, 1);
      if (!bras) continue;
      ctx.fillStyle = '#fff1c1';
      ctx.fillRect(sx - bras, sy, bras, 1);
      ctx.fillRect(sx + 1, sy, bras, 1);
      ctx.fillRect(sx, sy - bras, 1, bras);
      ctx.fillRect(sx, sy + 1, 1, bras);
    }
  }

  // Couleur du liseré d'une élite : celle de son affixe, sinon le rouge des élites
  function couleurElite(e) {
    return cfg.ennemis.elite.affixes[e.affixe]?.couleur ?? cfg.ennemis.elite.couleur;
  }
  // '#rrggbb' → [r, g, b] de 0 à 1 (lumières)
  function rvb(h) {
    return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  }

  // Nuages toxiques (Carabine toxique) : une nappe verte au sol qui ondule
  function dessinerNuages(m) {
    for (const n of m.nuages ?? []) {
      const u = Math.min(1, n.t / 0.25) * Math.min(1, (n.duree - n.t) / 0.6);
      for (let k = 0; k < 3; k++) {
        const a = n.t * (0.8 + k * 0.4) + k * 2.1;
        const r = n.r * (0.55 + 0.12 * k);
        ctx.globalAlpha = 0.28 * u;
        ctx.fillStyle = k === 1 ? '#3fae2a' : '#7dff3a';
        ctx.beginPath();
        ctx.ellipse(Math.round(n.x + Math.cos(a) * n.r * 0.3), Math.round(n.y + Math.sin(a) * n.r * 0.15), r, r * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  // Singularités (Aimant) : un cœur noir cerclé de violet qui tourne
  function dessinerSingularites(m) {
    for (const S of m.singularites ?? []) {
      const u = S.t / S.duree;
      const r = Math.round(3 + 3 * Math.sin(Math.min(1, u * 4) * Math.PI * 0.5) - (u > 0.85 ? (u - 0.85) * 20 : 0));
      if (r <= 0) continue;
      ctx.fillStyle = '#b06bff';
      const n = 10;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + S.t * 9;
        ctx.fillRect(Math.round(S.x + Math.cos(a) * (r + 2)), Math.round(S.y + Math.sin(a) * (r + 2) * 0.7), 1, 1);
      }
      ctx.fillStyle = '#12051f';
      ctx.beginPath();
      ctx.ellipse(S.x, S.y, r, r * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Cible désignée (Designateur) : quatre coins rouges qui battent autour d'elle
  function dessinerDesignes(m) {
    for (const e of m.ennemis) {
      if (e.designe == null || e.etat === 'meurt') continue;
      const C = gabarit(cfg, e).corps;
      const p = Math.round(2 + Math.sin(m.temps * 10) * 1.5);
      const x0 = Math.round(e.x + C[0]) - p;
      const y0 = Math.round(e.y + C[1]) - p;
      const x1 = Math.round(e.x + C[0] + C[2]) + p;
      const y1 = Math.round(e.y + C[1] + C[3]) + p;
      for (const [c, d] of [['#0a070d', 1], ['#ff3b4f', 0]]) {
        ctx.fillStyle = c;
        for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
          ctx.fillRect(Math.min(x, x + sx * 4) + d, y + d, 5, 1);
          ctx.fillRect(x + d, Math.min(y, y + sy * 4) + d, 1, 5);
        }
      }
    }
  }

  // Flaques toxiques des élites (au sol)
  function dessinerFlaques(m) {
    const C = cfg.ennemis.elite.affixes.toxique.couleur;
    for (const f of m.flaques ?? []) {
      const u = Math.min(1, f.t / 0.3) * Math.min(1, (f.duree - f.t) / 0.6);
      ctx.globalAlpha = 0.45 * u;
      ctx.fillStyle = C;
      ctx.beginPath();
      ctx.ellipse(Math.round(f.x), Math.round(f.y), f.r, f.r * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.8 * u;
      ctx.fillStyle = '#d8ff9a';
      const n = 3;
      for (let i = 0; i < n; i++) {
        const a = f.t * 1.5 + i * 2.1;
        ctx.fillRect(Math.round(f.x + Math.cos(a) * f.r * 0.5), Math.round(f.y + Math.sin(a) * f.r * 0.3), 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  function ombre(x, y, l, h, alpha = 1) {
    ctx.globalAlpha = alpha;
    ctx.drawImage(img.ombre, 10, 21, 12, 4, Math.round(x - l / 2), Math.round(y - h / 2), l, h);
    ctx.globalAlpha = 1;
  }

  function texte(t, x, y, couleur, contour) {
    const c = texteNet(t, couleur, contour);
    ctx.drawImage(c, Math.round(x - c.width / 2), Math.round(y - c.height / 2));
  }

  // Trait du laser, pixel par pixel (un peu transparent, qui scintille), et
  // son point plus vif au bout
  function dessinerLaser(x0, y0, x1, y1, t) {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0)));
    ctx.fillStyle = '#ff2a3a';
    for (let i = 2; i <= n; i++) {
      ctx.globalAlpha = 0.55 + 0.3 * Math.sin(i * 0.4 - t * 18) ** 2;
      ctx.fillRect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), 1, 1);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ff6b75';
    ctx.fillRect(Math.round(x1) - 1, Math.round(y1), 3, 1);
    ctx.fillRect(Math.round(x1), Math.round(y1) - 1, 1, 3);
    ctx.fillStyle = '#ffe3e6';
    ctx.fillRect(Math.round(x1), Math.round(y1), 1, 1);
  }

  function dessiner(m, cam, souris, options) {
    if (panneaux) for (const p of Object.values(panneaux)) p.vu = false; // (redessinés plus bas, avec le HUD)
    const L = toile.width;
    const Hh = toile.height;
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (vide) ctx.clearRect(0, 0, L, Hh); // transparent : le vide (vide.js)
    else {
      ctx.fillStyle = cfg.ecran.fond;
      ctx.fillRect(0, 0, L, Hh);
    }
    const sx = m.secousse ? Math.round((Math.random() * 2 - 1) * m.secousse) : 0;
    const sy = m.secousse ? Math.round((Math.random() * 2 - 1) * m.secousse) : 0;
    const ox = Math.round(L / 2 - cam.x) + sx;
    const oy = Math.round(Hh / 2 - cam.y) + sy;
    // j, a : le héros et l'arme dessinés (le joueur local, puis chacun à son tour)
    let j = m.joueur;
    let a = m.arme;
    const moi = m.P;
    const dessinerChacun = (P, f) => {
      contexte(m, P);
      j = m.joueur;
      a = m.arme;
      f(P);
      contexte(m, moi);
      j = m.joueur;
      a = m.arme;
    };

    // Ombres portées (CONFIG.ombres) : avant tout le reste, la silhouette de
    // chaque personnage, monstre, carton… couchée au sol depuis ses pieds, dans
    // le sens de la lumière des rayons, dessinée seule dans la toile puis
    // recopiée à part ; le shader des rayons s'en sert pour couper le
    // faisceau (rendu/lumiere.js) : une ombre ne se voit que là où il tombe.
    // Avec CONFIG.trait.sprites, ces silhouettes font aussi une ombre franche
    // et tramée sur le sol, partout (sous les murs, dessinée après le sol).
    ciel.silhouettes = null;
    const Om = cfg.ombres;
    const Ts = cfg.trait?.sprites;
    const rayonsLa = Om?.force > 0 && lumiere.pret && ciel.rayons?.force > 0 && !m.etage.planque;
    let ombresFranches = false;
    if (rayonsLa || Ts) {
      ctx.clearRect(0, 0, L, Hh);
      const an = ((rayonsLa ? ciel.rayons.angle : Ts.angle) * Math.PI) / 180;
      const lg = Ts?.longueur ?? Om.longueur;
      const cx = -lg * Math.cos(an);
      const cy = -lg * Math.sin(an);
      const coucher = (fx, fy, f) => {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, ox, oy);
        ctx.translate(fx, fy);
        // (un pixel à h px au-dessus des pieds tombe à h × longueur px au sol, vers le soleil couchant)
        ctx.transform(1, 0, cx, cy, 0, 0);
        ctx.translate(-fx, -fy);
        f();
        ctx.restore();
      };
      for (const mq of m.mannequins) coucher(mq.x, mq.y, () => dessinerMannequin(m, mq));
      enOmbre = true; // (sans langue ni rouleaux : signesEnHaut)
      for (const e of m.ennemis) if (!(e.z > 2)) coucher(e.x, e.y, () => dessinerEnnemi(m, e)); // (en l'air : juste l'ombre ronde)
      enOmbre = false;
      for (const it of planque.scene(m)) if (it.ombre) coucher(it.ombre[0], it.ombre[1], it.sil ?? it.f);
      for (const P of m.joueurs) if (!P.aTerre && !champ(m, P, 'descente')) coucher(P.joueur.x, P.joueur.y, () => dessinerChacun(P, () => dessinerHeros()));
      if (!toileSil || toileSil.width !== L || toileSil.height !== Hh) {
        toileSil = document.createElement('canvas');
        toileSil.width = L;
        toileSil.height = Hh;
      }
      const gs = toileSil.getContext('2d');
      gs.clearRect(0, 0, L, Hh);
      gs.drawImage(toile, 0, 0);
      if (rayonsLa) ciel.silhouettes = { toile: toileSil, force: Om.force };
      ombresFranches = !!Ts;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (vide) ctx.clearRect(0, 0, L, Hh);
      else {
        ctx.fillStyle = cfg.ecran.fond;
        ctx.fillRect(0, 0, L, Hh);
      }
    }

    // Sol et touffes (coordonnées d'écran)
    if (sol) {
      ctx.drawImage(sol.fond, ox, oy);
      pieds.length = 0;
      if (!j.roulade || j.z < 3) pieds.push(j.x, j.y, 12);
      for (const mq of m.mannequins) pieds.push(mq.x, mq.y, 14);
      sol.prairie?.dessinerBrins(ctx, ox, oy, m.temps, pieds);
      sol.dessinerHerbe(ctx, ox, oy, m.temps, pieds, L, Hh);
      if (!lumiere.pret) sol.prairie?.dessinerNuages(ctx, ox, oy, m.temps); // sinon : le shader
    }

    if (ombresFranches) ombresTramees(Ts, ox, oy);
    ctx.setTransform(1, 0, 0, 1, ox, oy);
    if (murs) ctx.drawImage(murs.toile, murs.x, murs.y);
    if (m.salle.masque?.scotch) dessinerScotch(m, m.salle.masque.scotch, ox, oy);
    for (const p of m.salle.portes ?? []) portes.dessinerPorte(p, m.temps);
    planque.dessinerSol(m); // tapis, ligne de tir, trappe

    dessinerFlaques(m);
    dessinerNuages(m);
    dessinerAlertes(m); // (les cercles au sol des attaques des boss)
    // Ombres
    for (const mq of m.mannequins) {
      if (!ombresFranches) ombreMannequin(m, mq); // (sinon : couché avec le reste)
      ombre(mq.x, mq.y - 1, cfg.mannequin.ombre[0], cfg.mannequin.ombre[1], 0.8);
    }
    for (const e of m.ennemis) {
      if (e.etat !== 'actif' && !(e.etat === 'meurt' && e.t < 0.3)) continue;
      const h = 1 - Math.min(0.5, (e.z ?? 0) / 140); // (plus petite sous le crapaud qui saute)
      ombre(e.x, e.y - 1, gabarit(cfg, e).rayon * 2.8 * h, Math.max(4, gabarit(cfg, e).rayon * 0.9) * h, 0.8);
    }
    for (const P of m.joueurs) {
      const q = P.joueur;
      const hauteur = Math.min(1, q.z / 10);
      if (!champ(m, P, 'descente')) ombre(q.x, q.y, P.aTerre ? 22 : 18 - 6 * hauteur, 6 - 2 * hauteur);
    }

    // Douilles (au sol ou en l'air)
    for (const d of m.douilles) {
      if (d.sorte) {
        ctx.globalAlpha = Math.max(0, d.t > 10 ? 1 - (d.t - 10) / 2 : 1);
        tirs.douille(ctx, d); // (fléchette en mousse, cartouche de fusil à pompe)
        ctx.globalAlpha = 1;
        continue;
      }
      const debout = d.posee ? d.sens : Math.floor(d.t * 20) % 2 === 0;
      const x = Math.round(d.x);
      const y = Math.round(d.y - d.z);
      const fondu = d.t > 10 ? 1 - (d.t - 10) / 2 : 1;
      ctx.globalAlpha = Math.max(0, fondu);
      ctx.fillStyle = '#d9a441';
      if (debout) ctx.fillRect(x, y - 1, 1, 2);
      else ctx.fillRect(x, y, 2, 1);
      ctx.fillStyle = '#7a5214';
      if (debout) ctx.fillRect(x, y, 1, 1);
      else ctx.fillRect(x + 1, y, 1, 1);
      ctx.globalAlpha = 1;
    }

    // Personnages et fumées, triés par leurs pieds (une fumée passe derrière
    // ce qui est posé à la même hauteur)
    const scene = [...m.effets.map((e) => ({ y: e.y - 0.5, f: () => dessinerEffet(e) })), ...m.mannequins.map((mq) => ({ y: mq.y, f: () => dessinerMannequin(m, mq) })), ...m.ennemis.map((e) => ({ y: e.y, f: () => dessinerEnnemi(m, e) })), ...m.objets.map((o) => ({ y: o.y + (o.sorte === 'atout' && m.aPortee === o ? 0.5 : 0), f: () => (o.sorte === 'atout' ? dessinerAtout(m, o) : OBJETS3D.has(o.sorte) ? dessinerObjet3D(m, o) : BUTIN.has(o.sorte) ? dessinerButin(m, o) : portes.dessinerObjet(o)) })), ...(m.billets ?? []).map((b) => ({ y: b.y, f: () => dessinerBillet(b) })), ...(m.flammes ?? []).map((fl) => ({ y: fl.y - 0.2, f: () => dessinerFlamme(m, fl) })), ...m.joueurs.flatMap((P) => (P.joueur.jetons ?? []).map((J) => ({ y: J.y + 9 + (P.joueur.z ?? 0), f: () => dessinerJeton(m, J) }))), ...planque.scene(m), ...m.joueurs.filter((P) => !P.joueur.cache).map((P) => ({ y: P.joueur.y, f: () => dessinerChacun(P, () => (P.aTerre ? dessinerATerre(P) : dessinerHeros())) }))];
    scene.sort((p, q) => p.y - q.y);
    // Héros à terre : couché sur le côté, il clignote doucement
    function dessinerATerre(P) {
      const im = imageJoueur(j);
      if (Math.floor(P.aTerre.t * 3) % 2 === 1) ctx.globalAlpha = 0.65;
      ctx.save();
      ctx.translate(Math.round(j.x), Math.round(j.y - 3));
      ctx.rotate(j.miroir ? Math.PI / 2 : -Math.PI / 2);
      ctx.translate(-Math.round(j.x), -Math.round(j.y));
      dessinerJoueur(j, im);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    function dessinerHeros() {
      if (j.blesse > 0 && Math.floor(j.blesse * 18) % 2 === 1) return; // clignote après un coup
      const im = imageJoueur(j);
      const armeDerriere = j.cote === 'dos';
      // Descente par la trappe : ce qui est passé sous le bord avant du trou disparaît
      const D = m.descente;
      if (D) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(j.x - 60, j.y - 120, 120, 120 + (D.trappe.y + 9 - j.y));
        ctx.clip();
      }
      // Idle : l'arme respire avec le héros (sa tête descend d'un pixel sur certaines images du repos)
      const bob = im.bob + (im.repos && a.calme > cfg.maniement.idle.attente ? (img.respiration[im.col] ?? 0) : 0);
      if (armeDerriere) dessinerArme(m, a, bob);
      dessinerJoueur(j, im);
      if (!armeDerriere) dessinerArme(m, a, bob);
      // Le coup de couteau (jeu/couteau.js) : la lame balaie l'arc
      const Ku = m.P?.couteau;
      if (Ku?.t != null) tirs.couteauEnMain(ctx, j.x, j.y - 10 - (j.z ?? 0), Ku);
      if (D) ctx.restore();
    }
    for (const e of scene) e.f();
    planque.dessinerPlafond(m); // ventilateur (au-dessus de tout le monde)

    // Tirs (rendu/tirs.js) : bulles des ennemis, balles du héros, impacts
    for (const p of m.projectiles) tirs.bulle(ctx, p, m.temps);
    dessinerChutes(m); // (rochers et pièces des boss)
    dessinerSingularites(m);
    tirs.arcs(ctx, m.balles, m.temps); // (Ioniseur : un arc entre deux balles)
    for (const b of m.balles) tirs.balle(ctx, b, m.temps);
    for (const r of m.rayons ?? []) tirs.rayon(ctx, r, cfg.tirs.rayon);
    dessinerDesignes(m);
    for (const i of m.impacts ?? []) tirs.impact(ctx, i);
    // Laser monté sur l'arme en main : un trait rouge de la bouche au viseur
    if (souris.dansFenetre && !m.perdu && accessoiresArme(m, a.choix).dessous === 'laser') dessinerLaser(a.bouche.x, a.bouche.y, souris.x - ox, souris.y - oy, m.temps);
    // Éclairs de bouche
    for (const e of m.eclairs) tirs.eclair(ctx, e);
    // Ondes de choc : un anneau qui s'ouvre vite et s'éteint (blanc, puis la
    // couleur de l'ennemi)
    for (const o of m.ondes) {
      const u = o.t / 0.3;
      const r = o.r * (1 - (1 - u) ** 3);
      ctx.globalAlpha = (1 - u) * 0.9;
      ctx.fillStyle = u < 0.25 ? '#ffffff' : o.couleur;
      const n = Math.max(8, Math.round(r * 5));
      const ep = u < 0.5 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        ctx.fillRect(Math.round(o.x + Math.cos(a) * r), Math.round(o.y + Math.sin(a) * r * 0.6), ep, ep);
      }
    }
    ctx.globalAlpha = 1;
    for (const p of m.particules) {
      ctx.fillStyle = p.couleur;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.taille, p.taille);
    }


    // Lumière, nuages et post-traitement sur le monde (ce qui suit reste net)
    if (lumiere.pret) eclairer(m, ox, oy);
    if (lumiere.pret && m.etage.decor === 'backrooms' && m.salle.masque?.scotch) {
      ctx.globalAlpha = cfg.backrooms.porte.reprise;
      dessinerScotch(m, m.salle.masque.scotch, ox, oy, true);
      ctx.globalAlpha = 1;
    }
    if (m.glitch) brouiller(m);
    ctx.setTransform(1, 0, 0, 1, ox, oy);

    // Coop : le nom des autres joueurs au-dessus d'eux, et la jauge de qui est à terre
    for (const P of m.joueurs) {
      const q = P.joueur;
      if (P !== moi) texte(P.nom, q.x, q.y - q.z - 40, P.couleur);
      const A = P.aTerre;
      if (!A) continue;
      const l = 24;
      const x = Math.round(q.x - l / 2);
      const y = Math.round(q.y - 30);
      ctx.fillStyle = '#0a070d';
      ctx.fillRect(x - 1, y - 1, l + 2, 5);
      ctx.fillStyle = '#3b2f46';
      ctx.fillRect(x, y, l, 3);
      ctx.fillStyle = cfg.interface.vert;
      ctx.fillRect(x, y, Math.round(l * A.releve), 3);
      if (!A.aide && Math.floor(m.temps * 3) % 2 === 0) texte('A L AIDE !', q.x, q.y - 40, '#ff6b75');
    }

    // Barre de vie et DPS des mannequins
    for (const mq of m.mannequins) {
      if (mq.barre > 0 && mq.etat !== 'casse' && mq.etat !== 'remonte') {
        const l = 26;
        const x = Math.round(mq.x - l / 2);
        const y = Math.round(mq.y - cfg.mannequin.hauteur - 8);
        ctx.fillStyle = '#0a070d';
        ctx.fillRect(x - 1, y - 1, l + 2, 5);
        ctx.fillStyle = '#3b2f46';
        ctx.fillRect(x, y, l, 3);
        ctx.fillStyle = '#e0566c';
        ctx.fillRect(x, y, Math.ceil((l * mq.pv) / cfg.mannequin.pv), 3);
        ctx.fillStyle = '#ff9aa8';
        ctx.fillRect(x, y, Math.ceil((l * mq.pv) / cfg.mannequin.pv), 1);
      }
      const d = dpsMannequin(m, mq);
      if (d) texte(`${Math.round(d.dps)} DPS`, mq.x, mq.y + 10, '#f4d58d');
      if (mq.etat === 'casse') texte(cfg.mannequin.mort, mq.x, mq.y - 22, '#e0566c');
    }
    // Chiffres de dégâts
    for (const n of m.nombres) {
      const u = n.t / 0.8;
      const y = n.y - 22 * (1 - (1 - u) * (1 - u));
      if (u > 0.75) ctx.globalAlpha = (1 - u) * 4;
      texte(n.texte, n.x, y, n.couleur);
      ctx.globalAlpha = 1;
    }
    // Barre de recharge au-dessus de la tête
    if (a.recharge > 0) {
      const l = 24;
      const x = Math.round(j.x - l / 2);
      const y = Math.round(j.y - j.z - 36);
      const p = 1 - a.recharge / (a.rechargeTotale || statsArme(m, a.choix).recharge);
      ctx.fillStyle = '#0a070d';
      ctx.fillRect(x - 1, y - 1, l + 2, 3);
      ctx.fillStyle = '#f1e6cf';
      ctx.fillRect(x, y, l, 1);
      ctx.fillStyle = '#0a070d';
      ctx.fillRect(x + Math.round(p * (l - 2)) - 1, y - 3, 4, 7);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + Math.round(p * (l - 2)), y - 2, 2, 5);
    }

    if (options.debug) dessinerBoites(m);
    if (m.aPortee && !m.perdu) dessinerInvite(m, m.aPortee, options.cleMallette);
    if (m.interactif && !m.perdu) planque.dessinerInvite(m, m.interactif, { action: options.cleMallette, ...options.clesPresentoir, couteau: options.cleCouteau, recharge: options.cleRecharge }, HUD);

    // Passage d'une salle à l'autre : le monde zoomé autour du héros
    if (options.zoom && options.zoom.k > 1.001) zoomer(options.zoom, ox, oy, L, Hh);

    // Interface (coordonnées d'écran)
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    dessinerReperes(m, ox, oy, L, Hh);
    dessinerHud(m, a, L, Hh, souris); // (l'arme, la vie, l'argent, les atouts : inclinés ou à plat)
    // (pendant l'entrée en jeu, jeu/intro.js : ni carte, ni nom de salle, ni viseur)
    if (options.cinema) return;
    if (!m.etage.planque) dessinerMinimap(ctx, m, L, 22, m.temps);
    dessinerSalle(m, L, Hh);
    dessinerMise(m, L, options.cleMallette);
    dessinerAnnonce(m, L, Hh);
    if (options.fps) texte(`${options.fps} i/s`, L - 24, 10, '#9a90a8');
    // Partie en ligne : son code et le nombre de joueurs, en bas
    if (options.reseau) texte(options.reseau, L / 2, Hh - 10, cfg.interface.vert);
    if (options.message) {
      ctx.globalAlpha = Math.min(1, options.message.t * 3);
      texte(options.message.texte, L / 2, 16, '#f1e6cf');
      ctx.globalAlpha = 1;
    }
    if (souris.dansFenetre) ctx.drawImage(VISEUR, Math.floor(souris.x) - 5, Math.floor(souris.y) - 5);
  }

  // Repères des ennemis hors de l'écran (les salles sont plus grandes que
  // lui) : une flèche rouge au bord, dans sa direction, plus pâle s'il est
  // loin ; blanche et clignotante quand il s'apprête à frapper (tir, ruée).
  // Huit directions dessinées au pixel (droite et diagonale, tournées).
  const tourner = (l) => [...l[0]].map((_, x) => l.map((r) => r[x]).reverse().join('')); // quart de tour horaire
  const FLECHE_DROITE = ['##.......', '#o##.....', '#ooo##...', '#ooooo##.', '#ooooooo#', '#ooooo##.', '#ooo##...', '#o##.....', '##.......'];
  const FLECHE_DIAG = ['........#', '.......##', '......#o#', '.....#oo#', '....#ooo#', '...#oooo#', '..#ooooo#', '.#oooooo#', '#########']; // vers le bas à droite
  const flechesDe = (o) => {
    const f = [];
    let d = FLECHE_DROITE;
    let g = FLECHE_DIAG;
    for (let i = 0; i < 4; i++) {
      f[i * 2] = motif(d, { '#': '#0a070d', o });
      f[i * 2 + 1] = motif(g, { '#': '#0a070d', o });
      d = tourner(d);
      g = tourner(g);
    }
    return f; // [droite, bas-droite, bas, bas-gauche, gauche, haut-gauche, haut, haut-droite]
  };
  const FLECHES = { rouge: flechesDe('#ff4d5e'), elite: flechesDe('#ff2e4c'), blanc: flechesDe('#ffffff') };
  function dessinerReperes(m, ox, oy, L, Hh) {
    if (m.perdu) return;
    const M = 9; // marge au bord de l'écran
    for (const e of m.ennemis) {
      if (e.etat === 'meurt' || e.cache) continue;
      const x = e.x + ox;
      const y = e.y - 12 + oy;
      if (x > -4 && x < L + 4 && y > -10 && y < Hh + 4) continue; // visible
      const cx = L / 2;
      const cy = Hh / 2;
      const dx = x - cx;
      const dy = y - cy;
      const k = Math.min((cx - M) / Math.abs(dx || 1e-6), (cy - M) / Math.abs(dy || 1e-6));
      const px = Math.round(cx + dx * k);
      const py = Math.round(cy + dy * k);
      const dir = ((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8;
      const previent = ennemiPrevient(m, e);
      const jeu = previent && Math.floor(m.temps * 10) % 2 ? FLECHES.blanc : e.elite ? FLECHES.elite : FLECHES.rouge;
      const loin = Math.hypot(x - px, y - py);
      ctx.globalAlpha = e.etat === 'apparait' ? 0.5 : Math.max(0.45, 1 - loin / 400);
      const f = jeu[dir];
      ctx.drawImage(f, px - (f.width >> 1), py - (f.height >> 1));
    }
    ctx.globalAlpha = 1;
  }

  // ----- Le bloc en haut à gauche -----
  // Dans le langage de la carte de l'arme, en miroir (ses cartes penchent
  // dans l'autre sens) : une carte noire en biais avec son filet vert et son
  // ombre de couleur, le nom du héros sur un ruban à cheval sur son bord
  // haut ; dedans, la vie en crans penchés (un par cœur ; un cran perdu
  // flashe puis rougit et s'éteint ; au dernier, l'ombre rougit et le cran
  // clignote) et la ligne de la mallette (rendu/mallette.js : la petite
  // mallette en 3D, ses cases, les cases libres). Dessous, décalée, une
  // petite carte de l'argent : la liasse en 3D, la somme en gros chiffres
  // penchés qui débordent, les clés. Puis les atouts.
  // place : la grille de la grande carte, reprise par la ligne de la
  // mallette : x de la colonne de gauche, x et largeur des barres, haut des
  // crans de vie, haut de la ligne de la mallette
  const BLOC = { x: 12, y: 11, pente: -0.25, h: 68, cran: 12, pas: 14, col: 34 }; // (trois rangées : vie, mallette, couteau)
  const vieHud = { pv: null, pertes: [], avant: 0, place: { x: 11, bx: 36, l: 44, yVie: 17, y: 27 }, bas: 0 };
  function dessinerVie(m) {
    const j = m.joueur;
    const V = vieHud;
    const B = BLOC;
    const dt = Math.min(0.1, Math.max(0, m.temps - V.avant));
    V.avant = m.temps;
    if (V.pv === null || j.pv > V.pv) V.pv = j.pv;
    while (V.pv > j.pv) V.pertes.push({ i: --V.pv, t: 0 });
    V.pertes = V.pertes.filter((p) => (p.t += dt) < 0.6);
    const dernier = j.pv === 1;
    const clign = Math.floor(m.temps * 4) % 2 === 0;
    const x = B.x;
    const y = B.y;
    const bx = x + B.col;
    const yVie = y + 7;
    const lv = j.pvMax * B.pas - 2;
    const Q = V.place;
    Object.assign(Q, { x: x + 1, bx, l: Math.max(44, lv), yVie, y: y + 27 });
    const l = bx - x + Q.l + 10;
    // La carte
    surFond(() => plaque(ctx, x, y, l, B.h, B.pente, { accent: dernier ? HUD.rouge : HUD.vert, filet: HUD.vert }));
    V.boite = [x + Math.round((B.h - 1) * B.pente), y, l - Math.round((B.h - 1) * B.pente), B.h];
    V.bas = y + B.h;
    V.largeur = l;
    Q.pente = B.pente; // (rendu/mallette.js : le socle de la petite mallette)
    // Les trois socles (cœur, mallette, couteau) : même taille, même écart,
    // et chaque rangée décalée le long de la pente de la carte (la rangée de
    // la mallette au milieu ne bouge pas ; rendu/mallette.js lit Q.socle)
    Q.socle = { cy: y + 34, l: 26, h: 16 };
    const decal = (cyR) => Math.round((cyR - Q.socle.cy) * -B.pente);
    // (plus de ruban du nom : le cœur dit déjà que c'est la vie, et le coin
    // était le plus chargé de l'écran)
    // Le cœur qui bat, sur son socle (à la place de « LIFE ») : il bat plus
    // vite quand la vie baisse, s'emballe au dernier cran (comme l'ECG de
    // Resident Evil), flashe quand on perd un cran ; il se tourne et se
    // balance avec la mallette et la liasse (Q.lacet, rendu/mallette.js)
    const T = dernier ? 0.36 : 0.45 + 0.55 * Math.max(0, Math.min(1, (j.pv - 1) / Math.max(1, j.pvMax - 1)));
    V.bat = ((V.bat ?? 0) + dt / T) % 1;
    const bosse = (p, a, d) => (p > a && p < a + d ? Math.sin(((p - a) / d) * Math.PI) : 0);
    const pouls = 0.2 * bosse(V.bat, 0, 0.14) + 0.12 * bosse(V.bat, 0.2, 0.14); // (toc-toc)
    const flash = V.pertes.some((p) => p.t < 0.1) ? 1 : 0;
    const e = Math.round((1.05 + pouls) * 40) / 40;
    // (vert néon comme le HUD ; rouge au dernier cran, comme l'accent de la carte)
    const modele = dernier ? objets3d.coeur : objets3d.coeurVert;
    const R = modele({ lacet: -(Q.lacet ?? cfg.mallette.hud.lacet), echelle: e, flash }); // (tourné comme la petite mallette et la liasse)
    const cy = y + 10;
    const dv = decal(cy);
    const cx = Math.round((Q.x + bx - 3) / 2);
    socle(ctx, cx + dv, cy, Q.socle.l, Q.socle.h, B.pente);
    // (le moteur grandit depuis la base : on garde le milieu du cœur au repos en place, qu'il batte sur place)
    const repos = objets3d.coeur({ echelle: 1.05 });
    const [hcx, hcy] = boiteOpaque(repos.image);
    const k = e / 1.05;
    ctx.drawImage(R.image, Math.round(cx + dv - (hcx - repos.ox) * k - R.ox), Math.round(cy - (hcy - repos.oy) * k - R.oy));
    // Les crans
    for (let i = 0; i < j.pvMax; i++) {
      const cx = bx + dv + i * B.pas;
      const perte = V.pertes.find((p) => p.i === i);
      let c = i < j.pv ? (dernier && clign ? HUD.rouge : HUD.vert) : HUD.vide;
      if (perte) c = perte.t < 0.08 ? '#ffffff' : HUD.rouge;
      ctx.globalAlpha = perte ? Math.max(0.25, 1 - perte.t / 0.6) : 1;
      biais(ctx, cx + 1, yVie + 1, B.cran, 6, -0.5, HUD.ombre);
      biais(ctx, cx, yVie, B.cran, 6, -0.5, c);
      if (i < j.pv || perte) {
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fillRect(cx - 2, yVie, B.cran, 1);
      }
      ctx.globalAlpha = 1;
    }
    const dk = decal(y + 58);
    dessinerCouteauHud(m, cx + dk, y + 51, y + 58, bx + dk, Q.l, clign);
  }

  // La 3e rangée de la grande carte : le couteau (jeu/couteau.js), en 3D sur
  // son socle, tourné avec la mallette ; sa barre d'usure en biais (verte,
  // puis or, puis rouge), et dessous COUTEAU, PARADE (juste après une
  // parade), ou CASSE qui clignote (la lame cassée net)
  function dessinerCouteauHud(m, cx, yK, cy, bx, lb, clign) {
    const C = m.P?.couteau;
    const K = cfg.couteau;
    const usure = C ? C.usure : K.usure.max;
    const part = usure / K.usure.max;
    const casse = usure <= 0;
    const lacet = -(vieHud.place.lacet ?? cfg.mallette.hud.lacet);
    const pare = C && m.temps - C.pare < 0.5;
    const R = objets3d.couteau({ lacet, echelle: 1, flash: pare && m.temps - C.pare < 0.08 ? 1 : 0 }, casse);
    socle(ctx, cx, cy, vieHud.place.socle.l, vieHud.place.socle.h, BLOC.pente);
    const [kcx, kcy] = boiteOpaque(objets3d.couteau({ lacet, echelle: 1 }, casse).image);
    const tremble = C?.refus > 0 ? Math.round(Math.sin(C.refus * 40) * 2 * C.refus) : 0;
    ctx.drawImage(R.image, Math.round(cx - kcx) + tremble, Math.round(cy - kcy));
    // La barre d'usure
    const couleur = casse ? HUD.rouge : part > 0.5 ? HUD.vert : part > 0.25 ? HUD.or : HUD.rouge;
    biais(ctx, bx + 1, yK + 1, lb, 5, -0.5, HUD.ombre);
    biais(ctx, bx, yK, lb, 5, -0.5, HUD.vide);
    const lp = Math.round(lb * part);
    if (lp > 0) {
      biais(ctx, bx, yK, lp, 5, -0.5, pare ? '#ffffff' : couleur);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(bx - 2, yK, Math.max(1, lp - 1), 1);
    }
    ctx.fillStyle = HUD.ombre;
    for (let k = 1; k < 4; k++) ctx.fillRect(bx + Math.round((lb * k) / 4), yK + 2, 1, 3); // (un quart d'usure)
    const mot = casse ? (clign ? texteNet('CASSE', HUD.rouge, HUD.ombre, 'hud') : null) : pare ? texteNet('PARADE', '#ffffff', HUD.ombre, 'hud') : texteNet('COUTEAU', HUD.terne, HUD.ombre, 'hud');
    if (mot) ctx.drawImage(mot, bx, yK + 8);
  }

  // La petite carte de l'argent (jeu/argent.js), sous la grande, décalée :
  // la liasse en 3D (le modèle de la boutique) tournée et balancée comme la
  // petite mallette (Q.lacet, posé par rendu/mallette.js), la somme en gros
  // chiffres penchés qui débordent par le bas ; quand elle change, elle
  // saute et flashe. Les clés de l'équipe (salle au coffre) à droite.
  const argentHud = { avant: null, saut: 0, t: 0 };
  function dessinerArgent(m) {
    const A = argentHud;
    const B = BLOC;
    const dt = Math.min(0.1, Math.max(0, m.temps - A.t));
    A.t = m.temps;
    if (A.avant !== null && m.argent !== A.avant) A.saut = 1;
    A.avant = m.argent;
    A.saut = Math.max(0, A.saut - dt * 4);
    const Q = vieHud.place;
    const h = 22;
    const x = B.x + 18;
    const y = vieHud.bas + 9;
    const somme = texteNet(String(m.argent ?? 0), A.saut > 0.5 ? '#ffffff' : '#ffffff', HUD.ombre, 'munitions');
    const ombreSomme = texteNet(String(m.argent ?? 0), HUD.vert, HUD.vert, 'munitions');
    const dollar = texteNet('$', HUD.vert, HUD.ombre, 'hud');
    const cles = m.etage?.cles ?? 0;
    const fois = cles > 1 ? texteNet(`X${cles}`, HUD.vert, HUD.ombre, 'hud') : null;
    const kg = 2;
    const largCles = cles > 0 && portes.cle ? portes.cle.width + (fois ? fois.width + 1 : 0) + 6 : 0;
    const l = 34 + somme.width * kg + 3 + dollar.width + 8 + largCles;
    surFond(() => plaque(ctx, x, y, l, h, B.pente, { accent: HUD.vert, filet: HUD.vert, ombre: [3, 3] }));
    vieHud.basArgent = y + h + 5; // (les chiffres débordent)
    // La liasse
    const lacet = -(Q.lacet ?? cfg.mallette.hud.lacet);
    const R = planque.imageMeuble('liasses', { lacet, echelle: 1 });
    const saut = Math.round(Math.sin(A.saut * Math.PI) * 2);
    // (centrée, sur un socle un peu clair à gauche de la carte, qu'on la voie sur le noir)
    const [bcx, bcy] = boiteOpaque(R.image);
    const cx = x + 14;
    const cy = y + h / 2;
    socle(ctx, cx, cy, 24, h - 6, B.pente);
    ctx.drawImage(R.image, Math.round(cx - bcx), Math.round(cy - bcy) - saut);
    // La somme, penchée, qui déborde par le bas
    const sx = x + 32;
    const by = y + h + 2 - saut;
    const sw = somme.width * kg;
    const sh = somme.height * kg;
    ctx.save();
    ctx.setTransform(1, 0, -0.2, 1, 0.2 * by, 0); // (italique : le bas reste en place)
    ctx.drawImage(ombreSomme, sx + 2, by - sh + 2, sw, sh);
    ctx.drawImage(somme, sx, by - sh, sw, sh);
    ctx.restore();
    ctx.drawImage(dollar, sx + sw + 3, by - dollar.height - 3);
    // Les clés
    if (largCles) {
      const kx = sx + sw + 3 + dollar.width + 6;
      const ky = y + Math.round((h - portes.cle.height) / 2);
      ctx.drawImage(portes.cle, kx, ky);
      if (fois) ctx.drawImage(fois, kx + portes.cle.width + 1, ky + portes.cle.height - fois.height);
    }
  }

  // Un billet (jeu/argent.js), en 3D : une vraie coupure. En l'air (lancé,
  // ou attiré vers un héros), il tournoie et bascule ; posé, il reste à plat,
  // tourné comme il est tombé. Son ombre au sol, plus petite quand il monte
  function dessinerBillet(b) {
    const x = Math.round(b.x);
    const y = Math.round(b.y);
    const vol = b.z > 0.3 || b.vz !== 0;
    if (vol) b.pose = null;
    else b.pose ??= quantTour(b.tour * 0.7);
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = '#0a070d';
    const lo = Math.max(3, 8 - Math.round(b.z / 4));
    ctx.fillRect(x - (lo >> 1), y, lo, 2);
    ctx.globalAlpha = 1;
    const pose = vol ? { lacet: quantTour(b.tour * 0.7), penche: Math.round((Math.sin(b.tour) * 0.9) / 0.15) * 0.15 } : { lacet: b.pose };
    const R = objets3d.billet(pose);
    ctx.drawImage(R.image, Math.round(x - R.ox), Math.round(y - R.oy - b.z) - 1);
  }

  // Nom de la salle (gros en arrivant), barre du boss, écran de défaite
  function dessinerSalle(m, L, Hh) {
    const B = m.banniere;
    if (B) {
      const t = texteNet(B.titre, '#f1e6cf');
      ctx.globalAlpha = B.t < 2.5 ? Math.min(1, B.t * 4) : 0.45;
      ctx.drawImage(t, Math.round(L / 2 - t.width / 2), 5);
      if (B.sous && B.t < 2.6) {
        const s = texteNet(B.sous, B.boss ? '#b48ee0' : '#f4d58d');
        const u = Math.min(1, B.t * 3);
        ctx.globalAlpha = Math.min(u, (2.6 - B.t) * 2);
        ctx.drawImage(s, Math.round(L / 2 - s.width), Math.round(Hh * 0.22 + (1 - u) * 6), s.width * 2, s.height * 2);
      }
      ctx.globalAlpha = 1;
    }
    // Barre de vie du boss (violette, avec ses seuils de phase) ou du
    // mini-boss (rouge)
    const boss = m.ennemis.find((e) => (e.b || e.chef) && e.etat !== 'apparait' && e.pv > 0);
    if (boss) {
      const chef = !!boss.chef;
      const l = Math.round(L * (chef ? 0.3 : 0.4));
      const x = Math.round(L / 2 - l / 2);
      const y = Hh - 12; // en bas, loin de l'aide et de la minimap
      const n = texteNet(chef ? cfg.salles.chef.noms[boss.sorte] ?? 'CHEF' : cfg.ennemis[boss.sorte].nom, chef ? '#ffb0a0' : '#d9c8ef');
      ctx.drawImage(n, Math.round(L / 2 - n.width / 2), y - n.height - 1);
      ctx.fillStyle = '#0a070d';
      ctx.fillRect(x - 1, y - 1, l + 2, 6);
      ctx.fillStyle = '#3b2f46';
      ctx.fillRect(x, y, l, 4);
      ctx.fillStyle = chef ? '#d8283f' : '#8b5fbf';
      ctx.fillRect(x, y, Math.ceil((l * boss.pv) / boss.pvMax), 4);
      ctx.fillStyle = chef ? '#ffb0a0' : '#d9c8ef';
      ctx.fillRect(x, y, Math.ceil((l * boss.pv) / boss.pvMax), 1);
      // Seuils de phase
      ctx.fillStyle = '#0a070d';
      if (!chef) for (const f of cfg.ennemis[boss.sorte].phases ?? []) ctx.fillRect(x + Math.round(l * f), y - 1, 1, 6);
    }
    // Défi : le temps qui reste, en gros sous le nom de l'étage
    const S = m.salle;
    if (S.etat === 'defi' && S.chrono != null) {
      const r = Math.max(0, Math.ceil(S.chrono));
      const presque = r <= 5;
      const c = texteNet(`${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`, presque && Math.floor(m.temps * 4) % 2 ? '#ffffff' : '#ffb347');
      const k = 2;
      ctx.drawImage(c, Math.round(L / 2 - (c.width * k) / 2), 20, c.width * k, c.height * k);
      const sv = texteNet('SURVIS', '#f1e6cf');
      ctx.drawImage(sv, Math.round(L / 2 - sv.width / 2), 22 + c.height * k);
    }
    if (m.perdu) {
      const t = m.perdu.t;
      ctx.globalAlpha = Math.min(0.78, t * 1.2);
      ctx.fillStyle = '#0a070d';
      ctx.fillRect(0, 0, L, Hh);
      const u = Math.min(1, Math.max(0, (t - 0.3) / 0.4));
      if (u > 0) {
        const p = texteNet('PERDU', '#e0566c');
        const k = 3;
        ctx.globalAlpha = u;
        ctx.drawImage(p, Math.round(L / 2 - (p.width * k) / 2), Math.round(Hh * 0.36 - (1 - u) * 10), p.width * k, p.height * k);
        const vues = [...m.etage.salles.values()].filter((x) => x.visitee).length;
        const s = texteNet(`Étage ${m.etage.numero} · ${vues} salle${vues > 1 ? 's' : ''} visitée${vues > 1 ? 's' : ''}`, '#f1e6cf');
        ctx.drawImage(s, Math.round(L / 2 - s.width / 2), Math.round(Hh * 0.36 + p.height * k + 6));
        const St = m.stats;
        if (St) {
          const c = texteNet(`${St.abattus ?? 0} ennemis abattus · ${chrono(m)}`, '#b9b0a3');
          ctx.drawImage(c, Math.round(L / 2 - c.width / 2), Math.round(Hh * 0.36 + p.height * k + 8 + s.height));
        }
      }
      if (t > 1.2) {
        const r = texteNet('Entrée ou clic : recommencer', '#f4d58d');
        ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 4);
        ctx.drawImage(r, Math.round(L / 2 - r.width / 2), Math.round(Hh * 0.62));
      }
      ctx.globalAlpha = 1;
    }
    if (m.victoire) dessinerVictoire(m, L, Hh);
  }

  // Le temps de la partie (depuis la planque du 1er étage), en m:ss
  function chrono(m) {
    const St = m.stats ?? {};
    const s = Math.max(0, Math.floor((St.fin ?? m.temps) - (St.debut ?? 0)));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  // La partie gagnée (le boss du dernier étage) : le fond s'assombrit, des
  // pièces d'or tombent, VICTOIRE en grand, « la banque a sauté », puis les
  // chiffres de la partie, une ligne après l'autre
  function dessinerVictoire(m, L, Hh) {
    const t = m.victoire.t;
    const St = m.stats ?? {};
    ctx.globalAlpha = Math.min(0.8, t * 0.9);
    ctx.fillStyle = '#0a070d';
    ctx.fillRect(0, 0, L, Hh);
    // (la pluie de pièces : des positions tirées du temps, sans état)
    for (let i = 0; i < 40; i++) {
      const v = 40 + ((i * 37) % 50);
      const y = ((t * v + i * 61) % (Hh + 20)) - 10;
      const x = (i * 97 + Math.sin(t + i) * 6) % L;
      const w = Math.max(1, Math.round(Math.abs(Math.cos(t * 6 + i)) * 3));
      ctx.globalAlpha = Math.min(1, t * 0.8) * 0.85;
      ctx.fillStyle = '#b07a2c';
      ctx.fillRect(Math.round(x - w), Math.round(y - 3), w * 2, 6);
      ctx.fillStyle = '#f4d58d';
      ctx.fillRect(Math.round(x - w), Math.round(y - 3), Math.max(1, w * 2 - 1), 5);
    }
    const u = Math.min(1, Math.max(0, (t - 0.3) / 0.5));
    if (u <= 0) {
      ctx.globalAlpha = 1;
      return;
    }
    const p = texteNet('VICTOIRE', '#f4d58d');
    const k = 3;
    ctx.globalAlpha = u;
    const y0 = Math.round(Hh * 0.2 - (1 - u) * 10);
    ctx.drawImage(p, Math.round(L / 2 - (p.width * k) / 2), y0, p.width * k, p.height * k);
    const sous = texteNet('La banque a sauté !', '#ff7aa2');
    let y = y0 + p.height * k + 6;
    ctx.drawImage(sous, Math.round(L / 2 - sous.width / 2), y);
    y += sous.height + 12;
    const noms = (St.boss ?? []).map((b) => cfg.ennemis[b]?.nom ?? b);
    const lignes = [
      ['Temps', chrono(m)],
      ['Ennemis abattus', String(St.abattus ?? 0)],
      ['$ ramassés', String(St.argent ?? 0)],
      ['Boss vaincus', String(noms.length)],
    ];
    lignes.forEach(([g, d], i) => {
      const a = Math.min(1, Math.max(0, (t - 0.9 - i * 0.25) / 0.3));
      if (a <= 0) return;
      ctx.globalAlpha = a;
      const tg = texteNet(g, '#b9b0a3');
      const td = texteNet(d, '#ffffff');
      ctx.drawImage(tg, Math.round(L / 2 - 6 - tg.width), y);
      ctx.drawImage(td, Math.round(L / 2 + 6), y);
      y += tg.height + 3;
    });
    // (les boss, par lignes de deux)
    const a = Math.min(1, Math.max(0, (t - 1.9) / 0.4));
    if (a > 0) {
      ctx.globalAlpha = a;
      y += 3;
      for (let i = 0; i < noms.length; i += 2) {
        const tb = texteNet(noms.slice(i, i + 2).join(' · '), '#b48ee0');
        ctx.drawImage(tb, Math.round(L / 2 - tb.width / 2), y);
        y += tb.height + 2;
      }
    }
    if (t > 2.5) {
      const r = texteNet('Entrée ou clic : rejouer', '#f4d58d');
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 4);
      ctx.drawImage(r, Math.round(L / 2 - r.width / 2), Math.round(Hh * 0.86));
    }
    ctx.globalAlpha = 1;
  }

  // Les petits objets en 3D (rendu/objets3d.js) : cœur, cœur max (en or),
  // recharge du dé (un dé blanc), extension de mallette. Ils flottent et
  // tournent (ou se balancent) au-dessus de leur ombre, cernés de noir (le moteur) puis de
  // blanc comme les sprites ; de vert à portée
  const objets3d = creerObjets3D();
  const OBJETS3D = new Set(['coeur', 'coeurMax', 'jauge', 'extension', 'munitions', 'munitionsDemi']);
  const PAS_TOUR = (Math.PI * 2) / 32; // (32 poses par tour : le cache du moteur)
  const quantTour = (a) => Math.round(a / PAS_TOUR) * PAS_TOUR;
  const blancs3d = new WeakMap(); // (les images tournent : gardées tant qu'elles vivent)
  function anneau(im, couleur) {
    let parIm = blancs3d.get(im);
    if (!parIm) blancs3d.set(im, (parIm = {}));
    if (parIm[couleur]) return parIm[couleur];
    const c = document.createElement('canvas');
    c.width = im.width;
    c.height = im.height;
    const g = c.getContext('2d');
    g.drawImage(im, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = couleur;
    g.fillRect(0, 0, c.width, c.height);
    return (parIm[couleur] = c);
  }
  // Jeton garde (atout « orbite », jeu/effets-tir.js) : un jeton de casino
  // vu de biais (7 × 5 px), cerné de noir, ses encoches blanches qui
  // tournent ; transparent pendant qu'il se recharge
  function dessinerJeton(m, J) {
    const C = cfg.atouts.liste.orbite.couleur;
    const x = Math.round(J.x);
    const y = Math.round(J.y);
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = '#0a070d';
    ctx.fillRect(x - 2, y + 9, 5, 1);
    ctx.globalAlpha = J.repos > 0 ? 0.25 + 0.15 * (Math.floor(m.temps * 10) % 2) : 1;
    const LIGNES = [[-2, 2], [-3, 3], [-3, 3], [-3, 3], [-2, 2]];
    ctx.fillStyle = '#1a0a10';
    LIGNES.forEach(([a, b], k) => ctx.fillRect(x + a - 1, y - 2 + k, b - a + 3, 1));
    ctx.fillRect(x - 2, y - 3, 5, 1);
    ctx.fillRect(x - 2, y + 3, 5, 1);
    LIGNES.forEach(([a, b], k) => {
      ctx.fillStyle = k === 4 ? '#2a6f9f' : C;
      ctx.fillRect(x + a, y - 2 + k, b - a + 1, 1);
    });
    // les encoches blanches, qui tournent avec le temps
    ctx.fillStyle = '#ffffff';
    const t = Math.floor(m.temps * 8) % 4;
    for (const [dx, dy] of [[[-3, 0], [3, 0]], [[-2, -2], [2, 2]], [[0, -2], [0, 2]], [[2, -2], [-2, 2]]][t]) ctx.fillRect(x + dx, y + dy, 1, 1);
    ctx.fillRect(x, y, 1, 1);
    ctx.globalAlpha = 1;
  }

  // Flamme du tapis de feu (atout « tapis ») : une petite flamme qui danse
  // et rapetisse en s'éteignant
  function dessinerFlamme(m, fl) {
    const u = 1 - fl.t / fl.duree;
    const h = Math.max(1, Math.round((3 + ((Math.floor(m.temps * 14 + fl.x) % 3) - 1)) * Math.min(1, u * 2.5)));
    const x = Math.round(fl.x);
    const y = Math.round(fl.y);
    ctx.globalAlpha = 0.35 * Math.min(1, u * 3);
    ctx.fillStyle = '#ff8a2e';
    ctx.fillRect(x - 2, y, 5, 1);
    ctx.globalAlpha = Math.min(1, u * 3);
    for (let k = 0; k < h; k++) {
      const l = Math.max(1, 3 - k);
      ctx.fillStyle = k === 0 ? '#d2401e' : k === h - 1 ? '#fff3b0' : '#ffb347';
      ctx.fillRect(x - Math.floor(l / 2), y - k - 1, l, 1);
    }
    ctx.globalAlpha = 1;
  }

  // Boîte de munitions (pack « Free guns pixel art »), posée comme un objet
  // 3D : la caisse pleine fait défiler toutes les boîtes (rendu/boites.js),
  // la demi-caisse montre un lot
  const boite = creerBoites(img, cfg);
  function boiteMunitions(m, o) {
    const im = o.sorte === 'munitionsDemi' ? img.munitions.toutes : boite(o.t);
    return { image: im, ox: Math.round(im.width / 2), oy: im.height };
  }

  function dessinerObjet3D(m, o) {
    const z = 5 + Math.round(Math.sin(o.t * 3) * 2 + (o.haut ?? 0));
    const balance = Math.round(Math.sin(o.t * 1.8) * 10) * 0.05; // (les cœurs se balancent, de face)
    const R =
      o.sorte === 'coeur'
        ? objets3d.coeur({ lacet: balance })
        : o.sorte === 'coeurMax'
          ? objets3d.coeurOr({ lacet: balance, echelle: 1.3 })
          : o.sorte === 'jauge'
            ? objets3d.de({ lacet: 0.6 + balance * 0.5 })
            : o.sorte === 'munitions' || o.sorte === 'munitionsDemi'
              ? boiteMunitions(m, o)
              : objets3d.extension({ lacet: Math.round(Math.sin(o.t * 1.4) * 10) * 0.05 });
    const l = Math.max(6, R.image.width - 6);
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = '#0a070d';
    ctx.fillRect(Math.round(o.x - l / 2), Math.round(o.y), l, 2);
    ctx.fillRect(Math.round(o.x - l / 2) + 1, Math.round(o.y) - 1, l - 2, 4);
    ctx.globalAlpha = 1;
    const x = Math.round(o.x - R.ox);
    const y = Math.round(o.y - R.oy - z);
    const bord = anneau(R.image, m.aPortee === o ? cfg.interface.vert : '#ffffff');
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(bord, x + dx, y + dy);
    ctx.drawImage(R.image, x, y);
  }

  // Armes, soins et extensions posés au sol : ils flottent au-dessus de leur
  // ombre ; l'arme à portée est cernée de vert
  const BUTIN = new Set(['arme', 'soin', 'extension', 'accessoire']);
  function dessinerButin(m, o) {
    if (o.sorte === 'soin' && img.soins3d?.a(o.ref)) return dessinerSoin3D(m, o);
    const im = o.sorte === 'arme' ? iconeArme(o.ref) : o.sorte === 'soin' || o.sorte === 'accessoire' ? IMAGES_SOINS[o.ref] : IMAGE_EXTENSION;
    const z = 4 + Math.round(Math.sin(o.t * 2.6) * 2 + (o.haut ?? 0)); // (o.haut : il saute hors d’un carton)
    const l = Math.min(22, Math.max(8, im.width * 0.6));
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = '#0a070d';
    ctx.fillRect(Math.round(o.x - l / 2), Math.round(o.y), Math.round(l), 2);
    ctx.fillRect(Math.round(o.x - l / 2) + 1, Math.round(o.y) - 1, Math.round(l) - 2, 4);
    ctx.globalAlpha = 1;
    const x = Math.round(o.x - im.width / 2);
    const y = Math.round(o.y - z - im.height);
    if (m.aPortee === o) {
      const vert = silhouetteVerte(im);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(vert, x + dx, y + dy);
    }
    ctx.drawImage(im, x, y);
    // Reflet qui passe de temps en temps
    const r = (o.t * 0.7) % 2.2;
    if (r < 0.3) {
      ctx.fillStyle = '#ffffff';
      const px = Math.round(x + (r / 0.3) * im.width);
      ctx.fillRect(px, y + 1, 1, Math.max(2, im.height - 3));
    }
  }
  // Carte d'atout : elle flotte en tournant doucement (elle s'amincit de
  // profil), un halo de sa couleur au sol ; cernée de vert à portée
  function dessinerAtout(m, o) {
    const C = cfg.atouts.liste[o.ref].couleur;
    // À portée, on la « prend en main » : elle grandit (×2, pleine
    // résolution) en 0,15 s, et rapetisse quand on s'éloigne
    const dt = Math.max(0, Math.min(0.1, m.temps - (o.vu ?? m.temps)));
    o.vu = m.temps;
    o.gros = Math.max(0, Math.min(1, (o.gros ?? 0) + (m.aPortee === o ? dt : -dt) / 0.15));
    const u = o.gros * o.gros * (3 - 2 * o.gros);
    const petite = atouts.carte(o.ref);
    const im = u > 0 ? atouts.grande(o.ref) : petite;
    const lh = Math.round(petite.width + (im.width - petite.width) * u);
    const hh = Math.round(petite.height + (im.height - petite.height) * u);
    const z = 7 + Math.round(Math.sin(o.t * 2.4) * 2 + (o.haut ?? 0));
    ctx.globalAlpha = 0.35 + 0.1 * Math.sin(o.t * 3);
    ctx.fillStyle = C;
    ctx.beginPath();
    ctx.ellipse(o.x, o.y + 1, 10, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = '#0a070d';
    ctx.fillRect(Math.round(o.x - 5), Math.round(o.y), 10, 2);
    ctx.globalAlpha = 1;
    // Face visible, qui se balance ; toutes les 4 s, un tour complet (on voit son dos)
    const cycle = (o.t + (o.ref.length % 4)) % 4;
    const tour = cycle < 0.7 ? Math.cos((cycle / 0.7) * Math.PI * 2) : 0.86 + 0.14 * Math.cos(o.t * 2.2);
    const l = Math.max(2, Math.round(lh * (0.35 + 0.65 * Math.abs(tour))));
    const x = Math.round(o.x - l / 2);
    const y = Math.round(o.y - z - hh - 6 * u);
    const face = tour > 0 ? im : atouts.dos(u > 0);
    if (m.aPortee === o) {
      const vert = silhouetteVerte(face);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(vert, x + dx, y + dy, l, hh);
    } else {
      // (contour noir puis blanc, comme les autres sprites du jeu)
      const blanc = silhouetteCouleur(face, '#ffffff');
      for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, -1], [-1, 1], [1, 1]]) ctx.drawImage(blanc, x + dx, y + dy, l, hh);
      const noir = silhouetteCouleur(face, '#0a070d');
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(noir, x + dx, y + dy, l, hh);
    }
    ctx.drawImage(face, x, y, l, hh);
  }

  // Soin en 3D, vraiment posé au sol (il ne flotte pas) ; cerné de vert à portée
  function dessinerSoin3D(m, o) {
    const R = img.soins3d.sol(o.ref);
    const r = img.soins3d.rayon(o.ref);
    const z = Math.round(o.haut ?? 0);
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = '#0a070d';
    ctx.fillRect(Math.round(o.x - r * 0.9), Math.round(o.y + r * 0.3), Math.round(r * 1.8), 2);
    ctx.fillRect(Math.round(o.x - r * 0.7), Math.round(o.y + r * 0.3) - 1, Math.round(r * 1.4), 4);
    ctx.globalAlpha = 1;
    const x = Math.round(o.x - R.ox);
    const y = Math.round(o.y - R.oy - z);
    if (m.aPortee === o) {
      const vert = silhouetteVerte(R.image);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(vert, x + dx, y + dy);
    }
    ctx.drawImage(R.image, x, y);
  }
  const verts = new Map();
  function silhouetteVerte(im) {
    if (verts.has(im)) return verts.get(im);
    const c = document.createElement('canvas');
    c.width = im.width;
    c.height = im.height;
    const g = c.getContext('2d');
    g.drawImage(im, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = cfg.interface.vert;
    g.fillRect(0, 0, c.width, c.height);
    verts.set(im, c);
    return c;
  }
  // Au-dessus de l'objet à portée : sa touche, PRENDRE, et son nom
  function dessinerInvite(m, o, cle) {
    if (o.sorte === 'atout') return inviteAtout(m, o, cle);
    const F = o.sorte === 'arme' || o.sorte === 'soin' || o.sorte === 'accessoire' ? fiche(cfg, o) : null;
    if (!F) return;
    const t = texteNet('PRENDRE', HUD.vert, HUD.ombre, 'hud');
    const n = texteNet(F.nom, HUD.texte, HUD.ombre, 'hud');
    const lc = cle ? cle.width + 3 : 0;
    const y = Math.round(o.y - 34 - Math.max(t.height, cle ? cle.height : 0));
    const x = Math.round(o.x - (lc + t.width) / 2);
    if (cle) ctx.drawImage(cle, x, y);
    ctx.drawImage(t, x + lc, y + Math.round(((cle ? cle.height : t.height) - t.height) / 2));
    ctx.drawImage(n, Math.round(o.x - n.width / 2), y + Math.max(t.height, cle ? cle.height : 0) + 2);
  }

  // Carte d'atout à portée : [touche] PRENDRE, son nom (et son niveau), ce qu'elle fait
  function inviteAtout(m, o, cle) {
    const A = cfg.atouts.liste[o.ref];
    const n = m.atouts?.[o.ref] ?? 0;
    const t = texteNet('PRENDRE', HUD.vert, HUD.ombre, 'hud');
    const nom = texteNet(A.max > 1 ? `${A.nom}  ${n + 1}/${A.max}` : A.nom, A.couleur, HUD.ombre, 'hud');
    const desc = texteNet(A.desc.toUpperCase(), HUD.texte, HUD.ombre, 'hud');
    // (si elle améliore la main de poker de l'équipe : laquelle)
    const avant = mainEquipe(m);
    const apres = mainPoker(cfg, { ...(m.atouts ?? {}), [o.ref]: n + 1 });
    const mieux = apres && (apres.rang > (avant?.rang ?? 0) || apres.nom !== avant?.nom) ? texteNet(`> ${apres.nom} : ${bonusMain(apres)}`, '#f4d58d', HUD.ombre, 'hud') : null;
    const hm = mieux ? mieux.height + 2 : 0;
    const lc = cle ? cle.width + 3 : 0;
    const h1 = Math.max(t.height, cle ? cle.height : 0);
    const bas = Math.round(o.y - 7 - 64 - 12); // (au-dessus de la carte en grand)
    const y = bas - h1 - nom.height - desc.height - 6 - hm;
    const x = Math.round(o.x - (lc + t.width) / 2);
    // (fond sombre derrière le texte : on doit pouvoir le lire en combat)
    const L = Math.max(lc + t.width, nom.width, desc.width, mieux?.width ?? 0) + 6;
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = '#0a070d';
    ctx.fillRect(Math.round(o.x - L / 2), y - 3, L, bas - y + 4);
    ctx.globalAlpha = 1;
    if (cle) ctx.drawImage(cle, x, y);
    ctx.drawImage(t, x + lc, y + Math.round((h1 - t.height) / 2));
    ctx.drawImage(nom, Math.round(o.x - nom.width / 2), y + h1 + 2);
    ctx.drawImage(desc, Math.round(o.x - desc.width / 2), y + h1 + nom.height + 4);
    if (mieux) ctx.drawImage(mieux, Math.round(o.x - mieux.width / 2), y + h1 + nom.height + desc.height + 6);
  }

  // Atouts de l'équipe sous la carte de l'argent : chaque carte entière,
  // réduite (la même qu'au sol), un peu en quinconce, et son niveau dans le
  // coin s'il y en a plusieurs. Les cartes de la main de poker
  // (jeu/atouts.js) sont levées et liserées d'or ; le nom de la main est
  // sur un ruban d'or dessous, son bonus à côté.
  function dessinerAtoutsHud(m) {
    const liste = Object.entries(m.atouts ?? {}).filter(([, n]) => n > 0);
    if (!liste.length) return;
    const main = mainEquipe(m);
    let x = BLOC.x + 2;
    const y = (vieHud.basArgent ?? vieHud.bas + 36) + 10;
    let bas = y;
    liste.forEach(([ref, n], k) => {
      const im = atouts.carte(ref);
      const dedans = main?.refs.includes(ref);
      const cy = dedans ? y - 3 : y + (k % 2);
      if (dedans) {
        ctx.fillStyle = HUD.or;
        ctx.fillRect(x - 1, cy - 1, im.width + 2, im.height + 2);
      }
      ctx.drawImage(im, x, cy);
      if (n > 1) {
        const t = texteNet(`X${n}`, cfg.interface.vert, HUD.ombre, 'hud');
        ctx.drawImage(t, x + im.width - t.width + 1, cy + im.height - t.height + 2);
      }
      bas = Math.max(bas, cy + im.height);
      x += im.width + 3;
    });
    if (main) {
      const t = texteNet(main.nom, HUD.ombre, HUD.or, 'hud');
      const ry = bas + 7;
      biais(ctx, BLOC.x + 3, ry + 1, t.width + 10, t.height + 3, -0.6, HUD.ombre);
      biais(ctx, BLOC.x + 2, ry, t.width + 10, t.height + 3, -0.6, HUD.or);
      ctx.drawImage(t, BLOC.x + 4, ry + 1);
      const b = texteNet(bonusMain(main), HUD.terne, HUD.ombre, 'hud');
      ctx.drawImage(b, BLOC.x + t.width + 16, ry + 1);
    }
  }

  // La mise (jeu/mise.js), sous le nom de l'étage : proposée ([touche]
  // MISER 40 $ · le défi · → 80 $, et le temps qui reste pour accepter), ou
  // en cours (le défi, le chrono)
  function dessinerMise(m, L, cle) {
    const M = m.salle.mise;
    if (!M || (M.etat !== 'offerte' && M.etat !== 'engagee')) return;
    const y0 = 20;
    const defi = texteDefi(cfg, M);
    const morceaux = [];
    // (encore un appui possible : accepter, ou monter d'un palier)
    const relance = M.etat === 'engagee' && peutMiser(m);
    if (M.etat === 'offerte') {
      if (cle) morceaux.push(cle);
      morceaux.push(texteNet(`MISER ${M.montant} $`, HUD.vert, HUD.ombre, 'hud'), texteNet(`· ${defi} ·`, '#f1e6cf', HUD.ombre, 'hud'), texteNet(`GAIN ${gainMise(cfg, M, 1)} $`, '#f4d58d', HUD.ombre, 'hud'));
    } else {
      const reste = M.defi === 'chrono' ? Math.max(0, Math.ceil(M.limite - (m.salle.t - M.debut))) : null;
      // (le chrono : le temps qui reste à la place de la consigne)
      morceaux.push(texteNet(`MISE x${M.fois} ${M.montant * M.fois} $`, '#f4d58d', HUD.ombre, 'hud'), texteNet(reste != null ? '· CHRONO' : `· ${defi}`, '#f1e6cf', HUD.ombre, 'hud'));
      if (reste != null) morceaux.push(texteNet(`${reste} S`, reste <= 3 && Math.floor(m.temps * 4) % 2 ? '#ffffff' : '#ffb347', HUD.ombre, 'hud'));
      if (relance) {
        morceaux.push(texteNet('·', '#f1e6cf', HUD.ombre, 'hud'));
        if (cle) morceaux.push(cle);
        morceaux.push(texteNet(`x${M.fois + 1} : GAIN ${gainMise(cfg, M, M.fois + 1)} $`, HUD.vert, HUD.ombre, 'hud'));
      }
    }
    const h = Math.max(...morceaux.map((t) => t.height));
    const l = morceaux.reduce((a, t) => a + t.width, 0) + (morceaux.length - 1) * 4;
    let x = Math.round(L / 2 - l / 2);
    const barre = M.etat === 'offerte' || relance;
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = '#0a070d';
    ctx.fillRect(x - 4, y0 - 3, l + 8, h + 6 + (barre ? 3 : 0));
    ctx.globalAlpha = 1;
    for (const t of morceaux) {
      ctx.drawImage(t, x, y0 + Math.round((h - t.height) / 2));
      x += t.width + 4;
    }
    // (le temps qui reste pour accepter, ou pour monter : une barre qui fond)
    if (barre) {
      const u = M.etat === 'offerte' ? Math.max(0, 1 - M.t / cfg.mise.fenetre) : M.relance / cfg.mise.relance;
      ctx.fillStyle = M.etat === 'offerte' ? '#f4d58d' : HUD.vert;
      ctx.fillRect(Math.round(L / 2 - (l / 2) * u), y0 + h + 2, Math.round(l * u), 1);
    }
  }



  // L'annonce d'une mise gagnée ou perdue, d'une nouvelle main de poker
  // (m.annonce, ~3 s) : une carte dans le langage de celle de l'arme, qui
  // arrive de la droite de l'écran (avec un petit dépassement), tient, puis
  // repart. Le titre sur un ruban de sa couleur, à cheval sur le bord haut.
  // Une mise : le montant en gros chiffres penchés qui débordent par le bas
  // (le défi sur une étiquette dessous) ; une main : ses cartes en éventail qui débordent par
  // le haut, son nom, son bonus.
  function dessinerAnnonce(m, L, Hh) {
    const A = m.annonce;
    if (!A) return;
    const t = A.t ?? 0;
    const N = HUD.ombre;
    const acc = A.couleur ?? HUD.or;
    const pente = 0.25;
    const h = 30;
    const dec = Math.round((h - 1) * pente);
    const ruban = texteNet(A.genre === 'main' ? 'MAIN DE POKER' : A.titre, N, acc, 'hud');
    const petit = A.genre === 'mise' ? A.defi : A.sous;
    const pt = petit ? texteNet(petit, HUD.terne, N, 'hud') : null;
    // Le contenu, et la largeur qu'il demande
    let l;
    let contenu;
    if (A.genre === 'mise' && A.montant != null) {
      const kg = 3;
      const chiffres = texteNet(String(Math.abs(A.montant)), '#ffffff', N, 'munitions');
      const ombre = texteNet(String(Math.abs(A.montant)), acc, acc, 'munitions');
      const signe = texteNet(A.montant < 0 ? '-' : '+', acc, N, 'hud');
      const dollar = texteNet('$', acc, N, 'hud');
      const cw = chiffres.width * kg;
      l = Math.max(ruban.width + 30, cw + signe.width * 2 + dollar.width * 2 + 30);
      contenu = (x, y) => {
        // (le défi sur une étiquette noire sous la carte, à gauche)
        if (pt) {
          biais(ctx, x - 2, y + h + 3, pt.width + 10, pt.height + 3, 0.6, N);
          ctx.drawImage(pt, x + 3, y + h + 4);
        }
        const bx = x + l - 8 - dollar.width * 2;
        const by = y + h + 2;
        ctx.drawImage(dollar, bx + 2, by - dollar.height * 2 - 3, dollar.width * 2, dollar.height * 2);
        ctx.save();
        ctx.setTransform(1, 0, -0.2, 1, 0.2 * by, 0);
        ctx.drawImage(ombre, bx - cw + 2, by - chiffres.height * kg + 2, cw, chiffres.height * kg);
        ctx.drawImage(chiffres, bx - cw, by - chiffres.height * kg, cw, chiffres.height * kg);
        ctx.restore();
        ctx.drawImage(signe, bx - cw - signe.width * 2 - 3, by - chiffres.height * kg + 2, signe.width * 2, signe.height * 2);
      };
    } else {
      const cartes = (A.refs ?? []).map((ref) => atouts.carte(ref)).filter(Boolean);
      const larg = cartes.reduce((s, c) => s + c.width - 3, cartes.length ? 6 : 0);
      const nom = texteNet(A.genre === 'main' ? A.titre : A.genre === 'synergie' ? A.nom : A.sous ?? '', '#ffffff', N, 'hud');
      const pt2 = A.genre === 'main' || A.genre === 'synergie' ? pt : null; // (synergie : son effet sous son nom)
      l = Math.max(ruban.width + 30, larg + Math.max(nom.width * 2, pt2?.width ?? 0) + 22);
      contenu = (x, y) => {
        let cx = x + dec / 2 + 6;
        cartes.forEach((c, i) => {
          ctx.drawImage(c, Math.round(cx), Math.round(y + h / 2 - c.height / 2 - 4 + (i % 2 ? 2 : -1)));
          cx += c.width - 3;
        });
        const nx = Math.round(x + dec / 2 + 6 + larg + 4);
        ctx.drawImage(nom, nx, y + 7, nom.width * 2, nom.height * 2);
        if (pt2) ctx.drawImage(pt2, nx, y + 9 + nom.height * 2);
      };
    }
    // Où elle est : elle entre (petit dépassement), tient, repart
    const e = Math.min(1, t / 0.28);
    const rebond = 1 + 2.70158 * Math.pow(e - 1, 3) + 1.70158 * Math.pow(e - 1, 2);
    const s = Math.max(0, Math.min(1, (t - 2.6) / 0.35));
    const fin = L - 12 - dec - l;
    const depart = L + 8;
    const x = Math.round(depart + (fin - depart) * rebond + (depart - fin) * s * s);
    const y = Math.round(Hh * 0.3);
    plaque(ctx, x, y, l, h, pente, { accent: acc, filet: t < 0.12 ? '#ffffff' : acc });
    contenu(x, y);
    biais(ctx, x + dec - 4, y - 6, ruban.width + 10, ruban.height + 3, 0.6, acc);
    ctx.drawImage(ruban, x + dec, y - 5);
  }

  // Icône d'une arme : son dessin sans les mains (CONFIG.armes[i].icone), ou à
  // défaut son image de repos telle qu'en jeu, recadrée au plus juste.
  const icones = new Map();
  function iconeArme(i) {
    if (img.icones?.[i]) return img.icones[i]; // sans les mains
    if (icones.has(i)) return icones.get(i);
    const A = cfg.armes[i];
    const [col, ligne] = A.images?.repos ? [0, A.images.repos[0]] : [0, 0];
    const [cl, ch] = A.case;
    const c = document.createElement('canvas');
    c.width = cl;
    c.height = ch;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img.armes[i], col * cl, ligne * ch, cl, ch, 0, 0, cl, ch);
    const d = g.getImageData(0, 0, cl, ch).data;
    let [x0, y0, x1, y1] = [cl, ch, -1, -1];
    for (let y = 0; y < ch; y++)
      for (let x = 0; x < cl; x++)
        if (d[(y * cl + x) * 4 + 3]) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
    const r = document.createElement('canvas');
    r.width = Math.max(1, x1 - x0 + 1);
    r.height = Math.max(1, y1 - y0 + 1);
    r.getContext('2d').drawImage(c, -x0, -y0);
    icones.set(i, r);
    return r;
  }
  const hudArme = { choix: -1, glisse: 0, balles: 0, recul: 0, avant: 0, douilles: [], pop: 0, pret: 0, recharge: false, tremble: 0, reflet: false, boite: null };
  // Couleurs de l'interface « agent secret » (polices MGS1, voir texte.js)
  const HUD = { texte: '#e9eef0', terne: '#7f8b90', cadre: '#c5ced1', ombre: '#0a070d', fond: 'rgba(8, 11, 13, 0.78)', plein: cfg.interface.vert, vide: '#2c3438', rouge: '#ff4d5e', or: '#f4d58d', vert: cfg.interface.vert };
  const deux = (n) => String(Math.max(0, n)).padStart(2, '0');

  // Boîte d'objet : fond d'écran projeté (un peu transparent), filet clair
  // d'un pixel, coins coupés, cerné de noir (rendu/projection.js)
  const cadre = (x, y, l, h, bord) => cadreProjete(ctx, x, y, l, h, bord, cfg.interface.projection);

  // ----- Panneaux inclinés (CONFIG.interface.incline) -----
  // Chaque panneau est dessiné à plat dans ses propres toiles (en pixels du
  // jeu, son coin comme celui de l'écran), posées par-dessus le jeu au même
  // endroit et tournées en 3D par le navigateur : chaque pixel du jeu y
  // devient un petit trapèze, à la résolution de l'écran ; le texte reste
  // net. Trois plans dans un même espace 3D (preserve-3d) : la tranche (des
  // copies sombres de la plaque, empilées derrière elle), la plaque (le
  // cadre ; un reflet passe dessus) et ce qui est écrit dessus, décollé
  // devant : quand le panneau tourne, ces plans glissent l'un sur l'autre.
  // Les deux panneaux tiennent sur une même visière, retenue par un ressort
  // (majVisiere). main.js règle leur opacité (panneauOpacite : cachés sous
  // la pause, la carte, la mallette, le fondu des passages).
  const INC = cfg.interface.incline;
  const visiere = { t: null, dt: 0, yaw: 0, vyaw: 0, pitch: 0, vpitch: 0, dx: 0, vdx: 0, dy: 0, vdy: 0, sx: null, sy: null };
  function creerPanneau(P, cote) {
    const [W0, H0] = P.toile;
    const nouvelle = () => {
      const c = document.createElement('canvas');
      c.width = W0;
      c.height = H0;
      c.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;image-rendering:pixelated;pointer-events:none;opacity:0';
      return c;
    };
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;transform-style:preserve-3d';
    const tranches = Array.from({ length: INC.epaisseur }, nouvelle);
    const fond = nouvelle();
    const devant = nouvelle();
    const couches = [...tranches, fond, devant];
    for (const c of couches) el.appendChild(c);
    const menu = document.getElementById('menu');
    (menu?.parentNode ?? document.body).insertBefore(el, menu);
    // (coin : 'basDroite', 'hautGauche' ou 'basGauche' de l'écran)
    return { P, droite: cote.endsWith('Droite'), bas: cote.startsWith('bas'), W0, H0, el, tranches, fond, devant, couches, vu: false, style: '', echelle: 0, reflet: 0, boite: null };
  }
  const panneaux = INC ? { arme: creerPanneau(INC.arme, 'basDroite'), bloc: creerPanneau(INC.bloc, 'hautGauche'), de: creerPanneau(INC.de, 'basGauche') } : null;
  let fondCourant = null; // (la plaque du panneau en cours : surFond)


  // Dessine f() dans la toile `c` à la place de l'écran
  function dans(c, f) {
    const garde = ctx;
    ctx = c.getContext('2d');
    try {
      f();
    } finally {
      ctx = garde;
    }
  }
  // Ce qui fait la plaque du panneau (son cadre) : dans sa toile à elle s'il y en a une
  const surFond = (f) => (fondCourant ? dans(fondCourant, f) : f());

  function commencerPanneau(p) {
    for (const c of [p.fond, p.devant]) {
      const g = c.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, p.W0, p.H0);
      g.imageSmoothingEnabled = false;
    }
    p.boite = null;
    p.vu = true;
  }

  // La visière : un ressort que poussent les pas du héros et la visée ;
  // les panneaux traînent un peu derrière, puis reviennent
  function majVisiere(m, souris) {
    const V = visiere;
    const dt = V.t == null ? 0 : Math.min(1 / 20, Math.max(0, m.temps - V.t));
    V.t = m.temps;
    V.dt = dt;
    if (!INC || dt <= 0) return;
    const R = INC.ressort;
    const j = m.joueur;
    const vmax = cfg.joueur.vitesse;
    const borne = (v, b) => Math.max(-b, Math.min(b, v));
    const ux = borne((j.vx || 0) / vmax, 1.5);
    const uy = borne((j.vy || 0) / vmax, 1.5);
    if (V.sx != null && souris.dansFenetre) {
      V.vyaw += borne(souris.x - V.sx, 60) * R.visee;
      V.vpitch -= borne(souris.y - V.sy, 60) * R.visee * 0.6;
    }
    V.sx = souris.x;
    V.sy = souris.y;
    const ressort = (x, v, cible) => {
      const nv = v + (R.raideur * (cible - x) - R.amorti * v) * dt;
      return [x + nv * dt, nv];
    };
    [V.yaw, V.vyaw] = ressort(V.yaw, V.vyaw, -ux * R.pas);
    [V.pitch, V.vpitch] = ressort(V.pitch, V.vpitch, uy * R.pas * 0.6);
    [V.dx, V.vdx] = ressort(V.dx, V.vdx, -ux * R.decal);
    [V.dy, V.vdy] = ressort(V.dy, V.vdy, -uy * R.decal);
    V.yaw = borne(V.yaw, R.max);
    V.pitch = borne(V.pitch, R.max);
  }

  // La tranche (copies sombres de la plaque), le reflet qui passe sur la
  // plaque, puis la place et l'inclinaison du panneau (angle : autour de son
  // bord d'écran ; decal : px du jeu en plus)
  function finirPanneau(p, m, L, Hh, angle, decal = [0, 0]) {
    const E = p.tranches.length;
    p.tranches.forEach((c, k) => {
      const g = c.getContext('2d');
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, p.W0, p.H0);
      g.drawImage(p.fond, 0, 0);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = k === E - 1 ? '#1b3a28' : k === 0 ? '#05080a' : '#0c1912'; // (la plus proche de la plaque, un peu éclairée)
      g.fillRect(0, 0, p.W0, p.H0);
      g.globalCompositeOperation = 'source-over';
    });
    // Le reflet : deux bandes penchées, en marches d'un pixel, qui traversent la plaque
    const R = INC.reflet;
    p.reflet += visiere.dt;
    if (p.reflet > R.periode) p.reflet = 0;
    const u = p.reflet / R.duree;
    if (u < 1 && p.boite) {
      const [bx, by, bl, bh] = p.boite;
      const g = p.fond.getContext('2d');
      g.save();
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = '#ffffff';
      const x0 = bx - R.largeur - bh + u * (bl + R.largeur * 2 + bh);
      for (let y = 0; y < bh; y++) {
        const xs = Math.round(x0 + (bh - y) * 0.7);
        g.globalAlpha = R.force;
        g.fillRect(xs, by + y, R.largeur, 1);
        g.globalAlpha = R.force * 0.6;
        g.fillRect(xs + R.largeur + 3, by + y, 2, 1);
      }
      g.restore();
    }
    // Place et inclinaison
    const P = p.P;
    const r = toile.getBoundingClientRect();
    const px = r.width / L;
    const V = visiere;
    const souffle = INC.souffle;
    const yaw = V.yaw + souffle * Math.sin(m.temps * 0.9);
    const pitch = V.pitch + souffle * 0.6 * Math.sin(m.temps * 0.7 + 1);
    const left = r.left + ((p.droite ? L - p.W0 : 0) + V.dx + decal[0]) * px;
    const top = r.top + ((p.bas ? Hh - p.H0 : 0) + V.dy + decal[1]) * px;
    const ry = (p.droite ? -angle : angle) + yaw;
    const rx = (p.bas ? P.pente : -P.pente) + pitch;
    const origine = `${p.droite ? 100 : 0}% ${((p.bas ? (p.H0 - P.axe) / p.H0 : P.axe / p.H0) * 100).toFixed(1)}%`;
    const style = [
      'position:fixed;left:0;top:0;pointer-events:none;transform-style:preserve-3d',
      `width:${(p.W0 * px).toFixed(2)}px`,
      `height:${(p.H0 * px).toFixed(2)}px`,
      `transform-origin:${origine}`,
      // (le déplacement d'abord, en px d'écran : l'origine reste au bord du panneau)
      `transform:translate(${left.toFixed(2)}px,${top.toFixed(2)}px) perspective(${(INC.focale * px).toFixed(1)}px) rotateY(${ry.toFixed(4)}rad) rotateX(${rx.toFixed(4)}rad)`,
    ].join(';');
    if (style !== p.style) {
      p.style = style;
      p.el.style.cssText = style;
    }
    // Les plans en profondeur, et l'ombre portée sous le plus profond (à chaque changement de zoom)
    if (px !== p.echelle) {
      p.echelle = px;
      p.tranches.forEach((c, k) => (c.style.transform = `translateZ(${(-(E - k) * INC.pas * px).toFixed(2)}px)`));
      p.devant.style.transform = `translateZ(${(INC.relief * px).toFixed(2)}px)`;
      const O = P.ombre;
      p.couches[0].style.filter = `drop-shadow(${(O[0] * px).toFixed(1)}px ${(O[1] * px).toFixed(1)}px 0 rgba(10,7,13,${O[2]}))`;
    }
  }

  function dessinerHud(m, a, L, Hh, souris) {
    majVisiere(m, souris);
    if (!panneaux) {
      dessinerMunitions(m, a, L, Hh);
      dessinerVie(m);
      dessinerArgent(m);
      dessinerAtoutsHud(m);
      dessinerPlaqueDe(m, Hh);
      return;
    }
    // L'arme, en bas à droite
    const pa = panneaux.arme;
    commencerPanneau(pa);
    fondCourant = pa.fond;
    try {
      dans(pa.devant, () => dessinerMunitions(m, a, pa.W0, pa.H0));
    } finally {
      fondCourant = null;
    }
    pa.boite = hudArme.boite;
    if (hudArme.reflet) {
      hudArme.reflet = false;
      pa.reflet = 0;
    }
    const tr = hudArme.tremble * INC.tremble;
    finirPanneau(pa, m, L, Hh, INC.arme.angle + hudArme.recul * INC.recul, [tr * Math.sin(m.temps * 47), tr * Math.cos(m.temps * 41)]);
    // Le bloc, en haut à gauche (ses cartes sur la plaque, le reste devant)
    const pb = panneaux.bloc;
    commencerPanneau(pb);
    fondCourant = pb.fond;
    try {
      dans(pb.devant, () => {
        dessinerVie(m);
        dessinerArgent(m);
        dessinerAtoutsHud(m);
      });
    } finally {
      fondCourant = null;
    }
    pb.boite = vieHud.boite;
    finirPanneau(pb, m, L, Hh, INC.bloc.angle);
    // Le dé, en bas à gauche (sa plaque ici ; rendu/de.js y pose le dé, son ruban, sa jauge : deCible)
    const pd = panneaux.de;
    commencerPanneau(pd);
    fondCourant = pd.fond;
    try {
      dans(pd.devant, () => dessinerPlaqueDe(m, pd.H0));
    } finally {
      fondCourant = null;
    }
    pd.boite = deHud.boite;
    finirPanneau(pd, m, L, Hh, INC.de.angle);
  }
  // (main.js) L'opacité des panneaux inclinés : 0 sous un menu, le fondu des passages
  function panneauOpacite(o) {
    if (!panneaux) return;
    for (const p of Object.values(panneaux)) {
      const v = p.vu ? String(Math.max(0, Math.min(1, o))) : '0';
      for (const c of p.couches) if (c.style.opacity !== v) c.style.opacity = v;
    }
  }
  // (main.js → rendu/mallette.js) Où dessiner la ligne de la mallette : dans le bloc incliné
  const hudCible = () => (panneaux ? panneaux.bloc.devant.getContext('2d') : null);
  // (main.js → rendu/de.js) Où dessiner le dé de l'interface : dans son panneau
  // (ou à l'écran), et la place de sa carte (deHud)
  const deCible = () => (panneaux ? panneaux.de.devant.getContext('2d') : null);

  // La carte du dé, en bas à gauche, en miroir de celle de l'arme : sa
  // plaque (l'ombre or quand le dé est prêt, de la couleur de l'effet en
  // cours). Le dé en 3D, le ruban (DE, DE PRET ou le nom de l'effet), la
  // jauge et la durée de l'effet : rendu/de.js, à la même place (deHud).
  // H : hauteur de la toile où elle est (son bas est celui de l'écran)
  const deHud = { x: 14, l: 100, h: 20, pente: -0.25, y: 0, H: 0, boite: null, col: 24 };
  function dessinerPlaqueDe(m, H) {
    const P = deHud;
    P.H = H;
    P.y = H - 10 - P.h;
    const pret = m.charge >= cfg.de.charge;
    const c = m.chance;
    surFond(() => plaque(ctx, P.x, P.y, P.l, P.h, P.pente, { accent: c ? c.couleur : pret ? HUD.or : HUD.vert, filet: pret ? HUD.or : HUD.vert, ombre: [-3, 3] }));
    const dec = Math.round((P.h - 1) * P.pente);
    P.boite = [P.x + dec, P.y, P.l - dec, P.h];
  }

  // La carte de l'arme, en bas à droite : une plaque noire en biais (son
  // ombre de couleur décalée derrière, un filet vert autour), le nom sur un
  // ruban vert à cheval sur son bord haut (la touche de l'arme dans une case
  // noire), l'arme en grand qui déborde par le haut (recul à chaque tir), le
  // compte en gros chiffres penchés qui débordent par le bas, « /08 » à
  // côté, les balles en crans en bas de la carte. Au-dessus à droite : une case
  // par arme de la mallette, celle en main allumée. En changeant d'arme, la
  // carte arrive de la droite (son tour flashe) ; à chaque tir le compte
  // grossit ; quand il reste peu, l'ombre et le compte rougissent (à vide :
  // un ruban VIDE clignote) ; pendant la recharge, une bande à rayures RELOAD
  // barre la carte. INF aux munitions infinies.
  function dessinerMunitions(m, a, L, Hh) {
    const portees = armesDe(m);
    const n = portees.length;
    const A = statsArme(m, a.choix); // (grand chargeur compris)
    const balles = a.chargeurs[a.choix];
    const infini = bonusChance(m).infini;
    const H = hudArme;
    const dt = Math.min(0.1, Math.max(0, m.temps - H.avant));
    H.avant = m.temps;
    if (H.choix !== a.choix) {
      if (H.choix >= 0) {
        H.glisse = 1;
        H.reflet = true; // (un reflet passe sur le panneau incliné)
      }
      H.choix = a.choix;
      H.balles = balles;
      H.trait = 2.4; // (le trait de l'arme s'affiche un moment)
    }
    H.trait = Math.max(0, (H.trait ?? 0) - dt);
    if (balles < H.balles) {
      H.recul = 1;
      H.pop = 1;
      H.douilles.push({ x: 0, y: 0, vx: 20 + Math.random() * 25, vy: -60 - Math.random() * 30, t: 0 });
      if (INC) visiere.vpitch += INC.hoche; // (la visière hoche)
    }
    H.balles = balles;
    H.glisse = Math.max(0, H.glisse - dt * 5);
    H.recul = Math.max(0, H.recul - dt * 12);
    H.pop = Math.max(0, H.pop - dt * 7);
    H.pret = Math.max(0, H.pret - dt * 3);

    const enRecharge = a.recharge > 0;
    // Recharge finie : le tour flashe, un reflet passe
    if (H.recharge && !enRecharge) {
      H.pret = 1;
      H.reflet = true;
    }
    H.recharge = enRecharge;
    const prog = enRecharge ? 1 - a.recharge / (a.rechargeTotale || 1) : 1;
    const peu = !infini && !enRecharge && balles <= Math.max(1, Math.floor(A.chargeur * 0.25));
    const vide = !infini && !enRecharge && balles <= 0;
    // Munitions limitées (jeu/munitions.js) : la réserve ; à sec, plus rien
    const res = reserve(m, a.choix);
    const sec = vide && res <= 0;
    const resPeu = res !== Infinity && res <= A.chargeur;
    const clign = Math.floor(m.temps * 5) % 2 === 0;
    H.tremble = vide ? 2 : peu ? 1 : 0; // (le panneau incliné tremble : dessinerHud)
    const V = HUD.vert;
    const N = HUD.ombre;
    const accent = peu ? HUD.rouge : V;

    // Textes
    const niv = niveauArme(m, a.choix); // (l'établi : +1, +2…)
    const essai = m.essai === a.choix; // (arme d'un présentoir de la planque)
    const couleurRuban = essai || niv > 1 ? HUD.or : V;
    const nom = texteNet(essai ? 'ESSAI' : niv > 1 ? `${A.nom} +${niv - 1}` : A.nom, N, couleurRuban, 'hud');
    const num = texteNet(String(portees.indexOf(a.choix) + 1), V, N, 'hud');
    const vu = enRecharge ? Math.floor(prog * A.chargeur) : balles;
    const chiffres = infini ? 'INF' : deux(vu);
    const police = infini ? 'codec' : 'munitions';
    const couleurCompte = H.pop > 0.6 ? '#ffffff' : infini ? HUD.or : peu && clign ? HUD.rouge : enRecharge ? HUD.terne : '#ffffff';
    const gros = texteNet(chiffres, couleurCompte, N, police);
    const ombreCompte = texteNet(chiffres, accent, accent, police);
    const max = texteNet('/' + deux(A.chargeur), HUD.terne, N, 'hud');
    const resT = texteNet(res === Infinity ? 'INF' : `+${res}`, res === Infinity ? HUD.or : resPeu ? HUD.rouge : HUD.terne, N, 'hud');
    const ic = cfg.maniement.piecesEnMain ? avecPieces(iconeArme(a.choix), accessoiresArme(m, a.choix)) : iconeArme(a.choix); // (avec ses accessoires)
    const k = Math.max(1, Math.min(Math.floor(56 / ic.width), Math.floor(24 / ic.height)));
    const kg = 3; // gros chiffres triplés

    // La carte : l × h, son haut décalé de `dec` px vers la droite
    const pente = 0.25;
    const h = 30;
    const dec = Math.round((h - 1) * pente);
    const zoneIc = Math.max(44, ic.width * k + 8);
    const largMax = Math.max(max.width, resT.width); // (« /08 » et la réserve dessus)
    const largCompte = gros.width * kg + 4 + largMax;
    const l = Math.max(122, zoneIc + largCompte + 20, num.width + nom.width + 34);
    const gl = Math.round(H.glisse * H.glisse * 40); // (arrive de la droite)
    const x = L - 10 - dec - l + gl;
    const y = Hh - 12 - h;
    const flash = (H.glisse > 0 && Math.floor(H.glisse * 8) % 2) || (H.pret > 0 && Math.floor(H.pret * 6) % 2);

    // La plaque (son ombre de couleur, le noir rayé de lignes, le filet)
    surFond(() => {
      biais(ctx, x + 4, y + 4, l, h, pente, accent);
      biais(ctx, x, y, l, h, pente, N);
      for (let r = 1; r < h - 1; r += 2) {
        ctx.fillStyle = '#10171a';
        ctx.fillRect(Math.round(x + (h - 1 - r) * pente) + 1, y + r, l - 2, 1);
      }
      const filet = flash ? '#ffffff' : V;
      ctx.fillStyle = filet;
      ctx.fillRect(x + dec, y, l, 1);
      ctx.fillRect(x, y + h - 1, l, 1);
      for (let r = 0; r < h; r++) {
        const rx = Math.round(x + (h - 1 - r) * pente);
        ctx.fillRect(rx, y + r, 1, 1);
        ctx.fillRect(rx + l - 1, y + r, 1, 1);
      }
    });
    H.boite = [x, y, l + dec, h];

    // Le ruban du nom, à cheval sur le bord haut, la touche dans une case noire
    const rl = num.width + nom.width + 14;
    const ry = y - 6;
    biais(ctx, x + dec - 4, ry, rl, nom.height + 3, 0.6, couleurRuban);
    ctx.fillStyle = N;
    ctx.fillRect(x + dec, ry + 1, num.width + 4, nom.height + 1);
    ctx.drawImage(num, x + dec + 2, ry + 2);
    ctx.drawImage(nom, x + dec + num.width + 8, ry + 2);

    // Les cases des armes, à droite au-dessus de la carte
    for (let i = 0; i < n; i++) {
      const cx = x + dec + l - 4 - (n - i) * 7;
      biais(ctx, cx, ry, 5, 5, 0.4, N);
      biais(ctx, cx + 1, ry + 1, 3, 3, 0.4, portees[i] === a.choix ? V : aSec(m, portees[i]) ? HUD.rouge : HUD.vide); // (rouge : à sec)
    }

    // Roulade armée (atout) : prête (vert), ou la jauge qui se remplit
    if (niveauAtout(m, 'roulade')) {
      const att = cfg.atouts.liste.roulade.attente || 1;
      const reste = m.joueur.rouladeArmee ?? 0;
      const t = texteNet('ROULADE ARMEE', reste > 0 ? HUD.terne : V, N, 'hud');
      const ty = ry - 3 - t.height - (reste > 0 ? 2 : 0);
      ctx.drawImage(t, x + dec, ty);
      if (reste > 0) {
        ctx.fillStyle = N;
        ctx.fillRect(x + dec, ty + t.height, t.width, 3);
        ctx.fillStyle = HUD.vide;
        ctx.fillRect(x + dec + 1, ty + t.height + 1, t.width - 2, 1);
        ctx.fillStyle = V;
        ctx.fillRect(x + dec + 1, ty + t.height + 1, Math.round((t.width - 2) * (1 - reste / att)), 1);
      }
    }

    // Le trait de l'arme (CONFIG.traits), un moment après l'avoir prise en main
    const trait = traitArme(cfg, a.choix).texte;
    if (trait && H.trait > 0) {
      const t = texteNet(trait, HUD.or, N, 'hud');
      const ty = ry - 4 - t.height - (niveauAtout(m, 'roulade') ? 12 : 0);
      ctx.globalAlpha = Math.min(1, H.trait * 2);
      biais(ctx, x + dec - 4, ty - 2, t.width + 10, t.height + 3, 0.6, N);
      ctx.drawImage(t, x + dec, ty);
      ctx.globalAlpha = 1;
    }

    // L'arme, en grand : elle déborde par le haut, recule à chaque tir
    const icw = ic.width * k;
    const ich = ic.height * k;
    const rc = Math.round(H.recul * 3);
    const ix = Math.round(x + Math.round((h / 2) * pente) + 6 + (zoneIc - icw) / 2) - rc;
    const iy = Math.round(y + h / 2 - ich / 2 - 3) - Math.round(H.recul * 2);
    ctx.globalAlpha = 1 - H.glisse * 0.6;
    ctx.drawImage(ic, ix, iy, icw, ich);
    ctx.globalAlpha = 1;

    // Le compte : gros chiffres penchés (son ombre de couleur décalée), qui
    // débordent par le bas ; il grossit à chaque tir (son coin bas droit ne
    // bouge pas) ; « /08 » à sa droite
    const bx = x + l - 6 - largMax - 3;
    const by = y + h + 2;
    const kp = kg * (1 + (INC?.compte ?? 0.35) * H.pop);
    const gw = Math.round(gros.width * kp);
    const gh = Math.round(gros.height * kp);
    ctx.save();
    ctx.setTransform(1, 0, -0.2, 1, 0.2 * by, 0); // (italique : le bas reste en place)
    ctx.drawImage(ombreCompte, bx - gw + 2, by - gh + 2, gw, gh);
    ctx.drawImage(gros, bx - gw, by - gh, gw, gh);
    ctx.restore();
    ctx.drawImage(max, bx + 3, by - max.height - 3);
    ctx.drawImage(resT, bx + 3, by - max.height - resT.height - 5); // (la réserve, au-dessus)

    // Les balles, en crans penchés en bas de la carte, sous l'arme (ou une
    // barre pour les gros chargeurs)
    const jx = x + 5;
    const jy = y + h - 6;
    const pleins = enRecharge ? Math.floor(prog * A.chargeur) : infini ? A.chargeur : balles;
    const place = l - largCompte - 16;
    if (A.chargeur * 3 - 1 <= place) {
      for (let i = 0; i < A.chargeur; i++) {
        const c = i < pleins ? (peu && clign ? HUD.rouge : enRecharge && i === pleins - 1 ? '#ffffff' : infini ? HUD.or : V) : HUD.vide;
        biais(ctx, jx + i * 3, jy, 2, 4, 0.5, c);
      }
    } else {
      const lj = Math.max(20, place);
      biais(ctx, jx, jy, lj, 3, 0.5, HUD.vide);
      biais(ctx, jx, jy, Math.round((lj * pleins) / A.chargeur), 3, 0.5, peu && clign ? HUD.rouge : infini ? HUD.or : V);
    }

    // Recharge : une bande à rayures qui défilent barre la carte, RELOAD au milieu
    if (enRecharge) {
      const bh = 9;
      const by0 = Math.round(y + h / 2 - bh / 2);
      const decal = Math.floor(m.temps * 24);
      for (let r = 0; r < bh; r++) {
        const rx = Math.round(x + (h - 1 - (by0 - y + r)) * pente);
        for (let c = 0; c < l; c++) {
          ctx.fillStyle = Math.floor((c + r + decal) / 4) % 2 ? V : N;
          ctx.fillRect(rx + c, by0 + r, 1, 1);
        }
      }
      const t = texteNet('RELOAD', N, V, 'hud');
      const tx = Math.round(x + dec / 2 + l / 2 - t.width / 2);
      ctx.fillStyle = V;
      ctx.fillRect(tx - 3, by0, t.width + 6, bh);
      ctx.drawImage(t, tx, by0 + Math.round((bh - t.height) / 2));
    }

    // À vide : un ruban rouge VIDE clignote au milieu de la carte
    if (vide && clign) {
      const t = texteNet(sec ? 'A SEC' : 'VIDE', N, HUD.rouge, 'hud');
      const tx = Math.round(x + dec / 2 + l / 2 - t.width / 2);
      const ty = Math.round(y + h / 2 - t.height / 2);
      biais(ctx, tx - 6, ty - 2, t.width + 12, t.height + 4, 0.5, HUD.rouge);
      ctx.drawImage(t, tx, ty);
    }

    // Douilles éjectées à chaque tir (sautent hors de l'arme, puis tombent)
    const ox = ix + icw / 2;
    const oy = iy + ich / 2 - 2;
    H.douilles = H.douilles.filter((d) => (d.t += dt) < 0.5);
    for (const d of H.douilles) {
      d.vy += 260 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      ctx.globalAlpha = Math.min(1, (0.5 - d.t) * 5);
      ctx.fillStyle = HUD.or;
      ctx.fillRect(Math.round(ox + d.x), Math.round(oy + d.y), 2, 1);
    }
    ctx.globalAlpha = 1;
  }

  function dessinerBoites(m) {
    const j = m.joueur;
    ctx.lineWidth = 1;
    ctx.strokeStyle = j.invincible ? '#4dd2ff' : '#7dff8a';
    ctx.beginPath();
    ctx.arc(j.x, j.y, cfg.joueur.rayon, 0, Math.PI * 2);
    ctx.stroke();
    const B = cfg.mannequin.corps;
    for (const mq of m.mannequins) {
      ctx.strokeStyle = '#ff5a6e';
      ctx.strokeRect(mq.x + B[0] + 0.5, mq.y + B[1] + 0.5, B[2] - 1, B[3] - 1);
      ctx.strokeStyle = '#ffd34d';
      ctx.beginPath();
      ctx.arc(mq.x, mq.y, cfg.mannequin.rayon, 0, Math.PI * 2);
      ctx.stroke();
    }
    const a = m.arme;
    ctx.fillStyle = '#4dd2ff';
    ctx.fillRect(Math.round(a.pivot.x), Math.round(a.pivot.y), 1, 1);
    ctx.fillStyle = '#ff5a6e';
    ctx.fillRect(Math.round(a.bouche.x), Math.round(a.bouche.y), 1, 1);
    texte(j.invincible ? 'invincible' : j.roulade ? 'roulade' : '', j.x, j.y + 12, '#4dd2ff');
  }

  return { dessiner, nouvelleSalle, iconeArme, placeHud: () => vieHud.place, panneauOpacite, hudCible, deCible, placeDe: () => deHud };
}
