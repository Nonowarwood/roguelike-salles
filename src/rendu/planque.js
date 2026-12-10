// Les meubles (jeu/planque.js) : la ligne du stand de tir (au sol), la
// trappe (au sol, ses deux battants glissent sous le cadre et laissent voir
// l'échelle et la lueur verte du fond), puis, trié avec les personnages, le
// présentoir d'armes et le comptoir de la boutique (son article qui flotte,
// son prix ; l'enseigne néon au mur). Au-dessus du meuble à portée : sa
// touche, ce qu'on y fait, son nom (et les touches pour changer d'article).

import { texteNet, enAscii } from './texte.js';
import { PLAN, BOUTIQUE, prixNiveau } from '../jeu/planque.js';
import { prixReparation } from '../jeu/couteau.js';
import { PORTE } from '../jeu/intro.js';
import { niveauArme } from '../jeu/mallette.js';
import { creerModele3D } from './modele3d.js';
import { creerRenduRuine } from './ruine.js';
import { creerRenduInterieurs } from './mobilier.js';
import { deplierModeles } from './meubles-boutique.js';
import { IMAGES_SOINS, IMAGE_EXTENSION } from './objets.js';
import { creerBoites } from './boites.js';
import { COEURS } from './portes.js';
import { creerRenduCarton } from './carton.js';
import { poseCarton, TAILLES, rayonCarton, hautCarton } from '../jeu/carton.js';
import { miseMachine } from '../jeu/machine.js';
import { cartesEquipe, donneEnCours, prixTable, nomCarte } from '../jeu/croupier.js';
import { mainEquipe } from '../jeu/atouts.js';
import { dessinerRouleaux } from './rouleaux.js';
import { creerRenduPiece } from './piece.js';

const NOIR = '#0a070d';
const VERT = '#3dff7f';
const OR = '#f4d58d';

// Hachage de deux entiers (usure de la peinture, toujours la même)
const bruit = (x, y) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// atouts : les cartes (rendu/atouts.js), pour la table du croupier
export function creerRenduPlanque(ctx, cfg, img, iconeArme, bureau, atouts) {
  const cartons = creerRenduCarton(img.cartons.texture, img.cartons.donnees);
  // Meubles de la boutique (public/sprites/boutique) : leur propre palette
  const moteurBoutique = creerModele3D(img.boutique.palette);
  const modelesBoutique = deplierModeles(img.boutique.donnees);
  // Obstacles des salles en ruine (jeu/ruine.js)
  // (et des services de la tour de bureaux : leur pack, M.pack)
  const packs = { ruine: creerRenduRuine(img.ruine), bureau3d: creerRenduRuine(img.bureau3d, 'bureau3d'), interieurs: creerRenduInterieurs(img.interieurs) };
  const imageMeuble = (nom, pose = {}) => (BOUTIQUE.has(nom) ? moteurBoutique.image(modelesBoutique[nom].faces, nom, pose) : bureau.image(nom, pose));
  // La chambre de rêve (rendu/piece.js), si ses images sont chargées (main.js)
  const piece = img.piece ? creerRenduPiece(ctx, cfg, img.piece) : null;

  // Carton : son ombre, puis le modèle 3D posé (cerné de vert à portée). En
  // tombant du plafond : son ombre au sol grandit à mesure qu'il approche
  function dessinerCarton(K, ici) {
    const r = rayonCarton(K);
    const z = K.z ?? 0;
    if (z > 0) {
      const u = Math.max(0.25, 1 - z / 260);
      ombreMeuble([K.x - r * u, K.y - r * 0.45 * u, K.x + r * u, K.y + r * 0.45 * u]);
    } else {
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = NOIR;
      ctx.fillRect(Math.round(K.x - r * 0.9), Math.round(K.y + r * 0.35), Math.round(r * 1.8), 3);
      ctx.globalAlpha = 1;
    }
    const P = poseCarton(K);
    const R = cartons.image(K.modele, P.modele, P);
    const x = Math.round(K.x - R.ox);
    const y = Math.round(K.y - R.oy - z);
    if (ici) {
      const v = vertDe(R.image);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(v, x + dx, y + dy);
    }
    ctx.drawImage(R.image, x, y);
    if (P.dore && K.etat !== 'casse') eclatOr(K, R.image, x, y);
  }

  // L'or d'un carton à récompense, vivant : de temps en temps un éclat
  // blanc le balaie en diagonale (sur sa silhouette seulement), et deux
  // étincelles en croix s'allument et s'éteignent à sa surface ; chaque
  // carton à son rythme (décalé par sa place)
  const toileEclat = document.createElement('canvas');
  function eclatOr(K, im, x, y) {
    const t = performance.now() / 1000 + ((K.x * 0.37 + K.y * 0.11) % 7);
    const W = im.width;
    const H = im.height;
    // L'éclat : 0,45 s toutes les 3,2 s
    const u = (t % 3.2) / 0.45;
    if (u < 1) {
      if (toileEclat.width < W || toileEclat.height < H) {
        toileEclat.width = Math.max(toileEclat.width, W);
        toileEclat.height = Math.max(toileEclat.height, H);
      }
      const g = toileEclat.getContext('2d');
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, toileEclat.width, toileEclat.height);
      g.fillStyle = '#fffbe0';
      const x0 = -H + u * (W + H + 8);
      for (let yy = 0; yy < H; yy++) {
        const xs = Math.round(x0 + (H - yy) * 0.6);
        g.fillRect(xs, yy, 4, 1);
        g.fillRect(xs + 6, yy, 1, 1);
      }
      // (la bande seulement là où il y a le carton, contour sombre compris)
      g.globalCompositeOperation = 'destination-in';
      g.drawImage(im, 0, 0);
      g.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.85;
      ctx.drawImage(toileEclat, 0, 0, W, H, x, y, W, H);
      ctx.globalAlpha = 1;
    }
    // Les étincelles : une croix de 5 px (le cœur blanc), qui grandit puis s'éteint
    for (let k = 0; k < 2; k++) {
      const v = ((t * 0.9 + k * 0.5) % 1.6) / 0.5;
      if (v >= 1) continue;
      const n = Math.floor((t * 0.9 + k * 0.5) / 1.6) * 7 + k * 3; // (une nouvelle place à chaque fois)
      const hx = ((Math.sin(n * 12.9898 + K.x) * 43758.5453) % 1 + 1) % 1;
      const hy = ((Math.sin(n * 78.233 + K.y) * 12345.678) % 1 + 1) % 1;
      const sx = Math.round(x + W * (0.25 + 0.5 * hx));
      const sy = Math.round(y + H * (0.2 + 0.45 * hy));
      const bras = v < 0.5 ? (v < 0.2 ? 1 : 2) : v < 0.8 ? 1 : 0;
      ctx.fillStyle = '#ffeb94';
      if (bras) {
        ctx.fillRect(sx - bras, sy, bras * 2 + 1, 1);
        ctx.fillRect(sx, sy - bras, 1, bras * 2 + 1);
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx, sy, 1, 1);
    }
  }
  // Silhouette verte d'une image (contour de ce qui est à portée)
  const verts = new WeakMap();
  function vertDe(im) {
    let c = verts.get(im);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = im.width;
    c.height = im.height;
    const g = c.getContext('2d');
    g.drawImage(im, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = VERT;
    g.fillRect(0, 0, c.width, c.height);
    verts.set(im, c);
    return c;
  }

  // Le cadre de la trappe (fixe) : bord sombre, bande jaune et noire, coins coupés
  const TL = 38;
  const TH = 28;
  const cadre = (() => {
    const c = document.createElement('canvas');
    c.width = TL;
    c.height = TH;
    const g = c.getContext('2d');
    for (let y = 0; y < TH; y++)
      for (let x = 0; x < TL; x++) {
        const bord = Math.min(x, y, TL - 1 - x, TH - 1 - y);
        if ((x === 0 || x === TL - 1) && (y === 0 || y === TH - 1)) continue;
        let coul = NOIR;
        if (bord >= 1 && bord <= 3) coul = ((x + y) >> 2) % 2 ? OR : '#2a2226';
        if (bord >= 1 && bord <= 3 && bruit(x, y) < 0.12) coul = '#7d6a4a'; // usure
        if (bord === 4) coul = '#1a1519';
        if (bord > 4) continue; // le trou (dessiné à part)
        g.fillStyle = coul;
        g.fillRect(x, y, 1, 1);
      }
    return c;
  })();

  function dessinerTrappe(T, temps) {
    const a = T.apparition;
    if (a <= 0) return;
    const x0 = Math.round(T.x - TL / 2);
    const y0 = Math.round(T.y - TH / 2);
    ctx.globalAlpha = Math.min(1, a * 1.4);
    // Le trou : noir, la lueur verte qui monte du fond, l'échelle sur la paroi du fond
    const ix = x0 + 5;
    const iy = y0 + 5;
    const il = TL - 10;
    const ih = TH - 10;
    ctx.fillStyle = '#050308';
    ctx.fillRect(ix, iy, il, ih);
    const lueur = 0.25 + 0.75 * T.ouverture;
    for (let k = 0; k < ih; k++) {
      ctx.globalAlpha = Math.min(1, a * 1.4) * lueur * Math.pow(k / ih, 1.6) * 0.55;
      ctx.fillStyle = '#1f7a45';
      ctx.fillRect(ix, iy + k, il, 1);
    }
    ctx.globalAlpha = Math.min(1, a * 1.4);
    ctx.fillStyle = '#39444a';
    ctx.fillRect(T.x - 6, iy, 1, ih - 4);
    ctx.fillRect(T.x + 5, iy, 1, ih - 4);
    for (let k = 1; k < ih - 5; k += 3) ctx.fillRect(T.x - 5, iy + k, 10, 1);
    // Les battants : ils glissent sous le cadre (vers la gauche et la droite)
    const w = Math.round((il / 2) * (1 - T.ouverture));
    for (const cote of [-1, 1]) {
      if (w <= 0) break;
      const bx = cote < 0 ? ix : ix + il - w;
      ctx.fillStyle = '#56636a';
      ctx.fillRect(bx, iy, w, ih);
      ctx.fillStyle = '#7f8e94';
      ctx.fillRect(bx, iy, w, 1);
      ctx.fillStyle = '#35404a';
      ctx.fillRect(bx, iy + ih - 2, w, 2);
      // Stries antidérapantes, rivets
      ctx.fillStyle = '#48535a';
      for (let k = 3; k < ih - 3; k += 3) for (let x = 2 - ((k / 3) % 2); x < w - 1; x += 3) ctx.fillRect(bx + x, iy + k, 2, 1);
      ctx.fillStyle = '#a9b6ba';
      const bord = cote < 0 ? bx + 1 : bx + w - 2;
      if (w > 3) {
        ctx.fillRect(bord, iy + 2, 1, 1);
        ctx.fillRect(bord, iy + ih - 4, 1, 1);
      }
      // Joint au milieu
      ctx.fillStyle = NOIR;
      ctx.fillRect(cote < 0 ? bx + w - 1 : bx, iy, 1, ih);
    }
    ctx.drawImage(cadre, x0, y0);
    // Voyants aux coins : verts, ils clignotent doucement
    if (a >= 1) {
      const on = 0.5 + 0.5 * Math.sin(temps * 3.2);
      ctx.fillStyle = VERT;
      ctx.globalAlpha = 0.45 + 0.55 * on;
      for (const [cx, cy] of [[x0 + 2, y0 + 2], [x0 + TL - 4, y0 + 2], [x0 + 2, y0 + TH - 4], [x0 + TL - 4, y0 + TH - 4]]) ctx.fillRect(cx, cy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  // Ligne de tir : bande jaune et noire peinte au sol, un peu effacée
  function dessinerLigne(x, H) {
    for (let y = 10; y < H - 8; y++) {
      for (let k = 0; k < 3; k++) {
        if (bruit(x + k, y) < 0.16) continue;
        ctx.fillStyle = ((y >> 2) % 2 ? OR : '#1d171b') + '';
        ctx.globalAlpha = 0.85;
        ctx.fillRect(x + k, y, 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  // Au sol, sous tout le reste (coordonnées du monde)
  // Fenêtres du mur du haut (PLAN.murs) : milieu et largeur (px) de chacune
  const fenetres = [];
  {
    let x = 0;
    for (const [nom] of PLAN.murs.panneaux) {
      if (nom === 'murFenetre') fenetres.push(x + 48);
      x += 96;
    }
  }
  const RAYON = { largeur: 74, profondeur: 78, pente: 0.42, lame: 6, jour: 4 };

  // La lumière des fenêtres au sol : un parallélogramme qui part du pied du
  // mur et s'allonge vers le bas en penchant (soleil haut, sur la droite),
  // rayé par les lames du store, plus faible en s'éloignant ; quelques grains
  // de poussière y flottent
  function dessinerFenetres(t) {
    const R = RAYON;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const cx of fenetres) {
      for (let y = 0; y < R.profondeur; y++) {
        if (y % R.lame >= R.jour) continue;
        const a = 0.2 * (1 - y / R.profondeur) + 0.05;
        ctx.fillStyle = `rgba(255,232,190,${a.toFixed(3)})`;
        const x0 = Math.round(cx - R.largeur / 2 + y * R.pente);
        ctx.fillRect(x0, y + 2, R.largeur, 1);
      }
      // Poussière : des grains qui montent et dérivent lentement dans le rayon
      for (let i = 0; i < 7; i++) {
        const u = (t * 0.06 + i * 0.143) % 1;
        const y = R.profondeur * (1 - u);
        const x = cx - R.largeur / 2 + y * R.pente + ((i * 37) % R.largeur) + Math.sin(t * 0.7 + i * 2.1) * 4;
        ctx.fillStyle = `rgba(255,240,210,${(0.55 * Math.sin(u * Math.PI)).toFixed(3)})`;
        ctx.fillRect(Math.round(x), Math.round(y + 2), 1, 1);
      }
    }
    ctx.restore();
  }

  // Le ventilateur de plafond : il pend au-dessus de tout et tourne ; quand
  // le héros passe dessous, il s'efface à moitié pour qu'on le voie
  let voileVentilo = 1;
  function dessinerPlafond(m) {
    if (!m.etage.planque || m.salle.descr.piece) return;
    const V = PLAN.ventilateur;
    // (voilé dès qu'un joueur passe dessous, en ligne aussi)
    const dessous = (m.joueurs ?? [{ joueur: m.joueur }]).some(({ joueur: j }) => Math.abs(j.x - V.x) < 40 && j.y > V.y - 60 && j.y < V.y + 34);
    voileVentilo += ((dessous ? 0.4 : 0.95) - voileVentilo) * 0.15;
    const lacet = (m.temps * V.tours * 2 * Math.PI) % (Math.PI / 2); // (4 pales : un quart de tour suffit)
    const R = bureau.image('ventilateur', { lacet });
    ctx.globalAlpha = voileVentilo;
    ctx.drawImage(R.image, Math.round(V.x - R.ox), Math.round(V.y - V.hauteur - R.oy));
    ctx.globalAlpha = 1;
  }

  function dessinerSol(m) {
    const d = m.salle.descr;
    if (d.piece) return piece?.dessinerSol(m); // (la chambre : sa porte ouverte ; ses meubles sont dans son image)
    if (m.etage.planque) dessinerFenetres(m.temps);
    if (d.decor) dessinerLigne(d.decor.ligne, m.salle.H);
    if (m.etage.planque && (d.meubles ?? []).some((M) => M.sorte === 'comptoir')) dessinerEnseigne(m, PLAN.enseigne, enseigne);
    if (m.etage.planque && (d.meubles ?? []).some((M) => M.sorte === 'etabli')) dessinerEnseigne(m, PLAN.atelier, enseigneAtelier, 3.1);
    for (const M of d.meubles ?? []) if (M.sorte === 'trappe') dessinerTrappe(M, m.temps);
    if (m.etage.planque && m.porte > 0) dessinerPorte(m.porte);
  }

  // La porte du haut ouverte (jeu/intro.js, m.porte de 0 à 1) : l'embrasure
  // peinte en noir sur le mur (la porte fermée y est dessinée), un filet de
  // lumière froide au fond, et le battant qui pivote vers la pièce
  function dessinerPorte(ouverture) {
    const R = bureau.porte(ouverture * cfg.intro.angle);
    const [x0, y0, x1, y1] = R.trou;
    const X = PORTE.x;
    ctx.fillStyle = NOIR;
    ctx.fillRect(X + x0, y0, x1 - x0, y1 - y0);
    ctx.globalAlpha = Math.min(1, ouverture * 2);
    ctx.fillStyle = '#0f2a1c';
    ctx.fillRect(X + x0 + 1, y1 - 6, x1 - x0 - 2, 6);
    ctx.fillStyle = '#1d4a31';
    ctx.fillRect(X + x0 + 1, y1 - 2, x1 - x0 - 2, 2);
    ctx.globalAlpha = 1;
    ctx.drawImage(R.image, Math.round(X - R.ox), Math.round(-R.oy));
  }

  // Présentoir : un carton ouvert (jeu/planque.js, PLAN.cartons), l'arme qui
  // flotte au-dessus (elle glisse de côté quand on en change) ; à portée,
  // cerné de vert, deux flèches ; son nom (la famille d'armes) au sol devant
  function dessinerPresentoir(m, M, ici) {
    const T = TAILLES[M.carton];
    const R = cartons.image(M.carton, 'ouvert', { lacet: M.lacet, echelle: PLAN.echelle });
    const r = (Math.max(T[0], T[2]) * 16 * PLAN.echelle) / 2;
    if (!franches) {
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = NOIR;
      ctx.fillRect(Math.round(M.x - r * 0.9), Math.round(M.y + r * 0.35), Math.round(r * 1.8), 3);
      ctx.globalAlpha = 1;
    }
    const cx = Math.round(M.x - R.ox);
    const cy = Math.round(M.y - R.oy);
    if (ici) {
      const v = vertDe(R.image);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(v, cx + dx, cy + dy);
    }
    ctx.drawImage(R.image, cx, cy);
    // Le nom de la famille au sol devant le carton (à portée : dans l'invite)
    if (!ici) {
      const n = texteNet(M.court, '#9aa5a9', NOIR, 'hud');
      ctx.globalAlpha = 0.75;
      ctx.drawImage(n, Math.round(M.x - n.width / 2), Math.round(M.y + r * 0.6 + 4));
      ctx.globalAlpha = 1;
    }
    if (M.ref == null) return; // (aucune arme de cette famille à cet étage)
    const haut = cy; // dessus du carton à l'écran
    const z = 4 + Math.round(Math.sin(M.t * 2.2) * 1.5);
    const prise = m.essai === M.ref;
    const im = iconeArme(M.ref);
    const ya = haut - z - im.height + 4;
    if (ici && M.armes.length > 1) {
      // Flèches de part et d'autre de l'arme
      const fy = ya + Math.round(im.height / 2);
      const ecart = Math.max(16, Math.round(im.width / 2) + 6);
      ctx.fillStyle = VERT;
      for (let k = 0; k < 3; k++) {
        ctx.fillRect(M.x - ecart - 2 + k, fy - k, 1, 2 * k + 1);
        ctx.fillRect(M.x + ecart + 2 - k, fy - k, 1, 2 * k + 1);
      }
    }
    if (prise) return; // l'arme est en main
    const x = Math.round(M.x - im.width / 2 - (M.change ?? 0) * 10);
    ctx.globalAlpha = 1 - Math.abs(M.change ?? 0) * 0.8;
    ctx.drawImage(im, x, ya);
    ctx.globalAlpha = 1;
    const t = (M.t * 0.6) % 2.6;
    if (t < 0.3) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(x + (t / 0.3) * im.width), ya + 1, 1, Math.max(2, im.height - 3));
    }
  }

  // Meubles debout, à trier avec les personnages : [{ y, f }]
  // Avec CONFIG.trait.sprites, les meubles de la planque ont la même ombre
  // que tout le reste : leur silhouette couchée au sol et tramée (dessin.js,
  // `ombre` et `sil` des éléments de scene) ; sinon une ellipse sous la base
  const franches = !!cfg.trait?.sprites;
  // La silhouette seule d'un meuble, pour son ombre : le modèle, sans liseré
  // ni article, prix ou étiquette
  function silhouetteMeuble(M, modele = M.modele) {
    const R = modele === 'carton' ? cartons.image(M.carton, 'ferme', { lacet: M.lacet }) : imageMeuble(modele, { lacet: M.lacet });
    ctx.drawImage(R.image, Math.round(M.x - R.ox), Math.round(M.y - R.oy - (M.z ?? 0)));
  }
  function silhouettePresentoir(M) {
    const R = cartons.image(M.carton, 'ouvert', { lacet: M.lacet, echelle: PLAN.echelle });
    ctx.drawImage(R.image, Math.round(M.x - R.ox), Math.round(M.y - R.oy));
  }

  // Meuble du bureau (rendu/bureau.js) : son ombre au sol, puis le modèle 3D
  // Ombre au sol d'un meuble : une ellipse en pixels sous sa base (bloc),
  // un peu plus large et décalée vers le bas ; le modèle en couvre le gros,
  // il en reste un liseré sombre autour du pied
  function ombreMeuble([x0, y0, x1, y1]) {
    if (franches) return; // (les ombres couchées de dessin.js la remplacent)
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2 + 2;
    const rx = (x1 - x0) / 2 + 2;
    const ry = (y1 - y0) / 2 + 1.5;
    ctx.globalAlpha = 0.32;
    ctx.fillStyle = NOIR;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      const t = (y + 0.5 - cy) / ry;
      if (Math.abs(t) >= 1) continue;
      const w = rx * Math.sqrt(1 - t * t);
      const g = Math.round(cx - w);
      ctx.fillRect(g, y, Math.round(cx + w) - g, 1);
    }
    ctx.globalAlpha = 1;
  }

  function dessinerDecor(M, ici = false) {
    ombreMeuble(M.bloc);
    const R = M.modele === 'carton' ? cartons.image(M.carton, 'ferme', { lacet: M.lacet }) : imageMeuble(M.modele, { lacet: M.lacet });
    const x = Math.round(M.x - R.ox);
    const y = Math.round(M.y - R.oy - (M.z ?? 0)); // (z : posé sur un autre)
    if (ici) {
      const v = vertDe(R.image);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(v, x + dx, y + dy);
    }
    ctx.drawImage(R.image, x, y);
  }

  // Le jukebox (src/musique.js, m.jukebox posé par main.js) : le meuble ;
  // quand il joue, des notes montent de son dôme en ondulant et s'effacent
  const NOTE = ['..##', '..#.', '..#.', '.##.', '###.', '.#..'];
  const notes = {};
  function dessinerJukebox(m, M, ici) {
    dessinerDecor(M, ici);
    const J = m.jukebox;
    if (!J?.joue) return;
    const haut = M.corps[1] + 4;
    for (let k = 0; k < 4; k++) {
      const u = (m.temps * 0.45 + k / 4) % 1;
      const couleur = k % 2 ? VERT : '#ff7eb6';
      const im = (notes[couleur] ??= motifNote(couleur));
      const x = Math.round(M.x - 8 + k * 5 + Math.sin(m.temps * 2.2 + k * 1.7) * 4);
      const y = Math.round(haut - u * 30);
      ctx.globalAlpha = Math.sin(u * Math.PI);
      ctx.drawImage(im, x, y);
    }
    ctx.globalAlpha = 1;
  }
  function motifNote(couleur) {
    const c = document.createElement('canvas');
    c.width = 6;
    c.height = 8;
    const g = c.getContext('2d');
    NOTE.forEach((r, y) =>
      [...r].forEach((ch, x) => {
        if (ch !== '#') return;
        g.fillStyle = NOIR;
        g.fillRect(x, y + 1, 2, 2);
      }),
    );
    NOTE.forEach((r, y) =>
      [...r].forEach((ch, x) => {
        if (ch !== '#') return;
        g.fillStyle = couleur;
        g.fillRect(x + 1, y + 1, 1, 1);
      }),
    );
    return c;
  }

  // Obstacle d'une salle en ruine : son ombre au sol, puis le modèle
  function dessinerObstacle(M) {
    ombreMeuble(M.pied);
    const R = packs[M.pack ?? 'ruine'].image(M.modele, { lacet: M.lacet, echelle: M.echelle });
    ctx.drawImage(R.image, Math.round(M.x - R.ox), Math.round(M.y - R.oy));
  }

  // Image d'un article de la boutique (le cœur max : deux fois plus grand)
  const boite = creerBoites(img, cfg);
  function imageArticle(art) {
    if (art.sorte === 'arme') return { im: iconeArme(art.ref), k: 1 };
    if (art.sorte === 'soin') return { im: IMAGES_SOINS[art.ref], k: 1 };
    if (art.sorte === 'extension') return { im: IMAGE_EXTENSION, k: 1 };
    if (art.sorte === 'munitionsDemi') return { im: img.munitions.toutes, k: 1 };
    if (art.sorte === 'munitions') return { im: boite(performance.now() / 1000), k: 1 }; // (toutes les boîtes tour à tour : rendu/boites.js)
    return { im: COEURS.plein, k: 2 };
  }
  const nomArticle = (art) => (art.sorte === 'arme' ? cfg.armes[art.ref].nom : art.sorte === 'soin' ? cfg.soins?.[art.ref]?.nom ?? art.ref : art.sorte === 'extension' ? 'EXTENSION DE MALLETTE' : art.sorte === 'munitions' ? 'CAISSE DE MUNITIONS' : art.sorte === 'munitionsDemi' ? 'MUNITIONS POUR TOUTES' : 'COEUR MAX').toUpperCase();

  // Établi : le meuble (il tremble quand on n'a pas de quoi payer), et l'arme
  // en main posée dessus, qui flotte un peu (elle sursaute à chaque niveau)
  function dessinerEtabli(m, M, ici) {
    ombreMeuble(M.bloc);
    const tremble = M.refus > 0 ? Math.round(Math.sin(M.refus * 40) * 2 * M.refus) : 0;
    const R = imageMeuble('etabli', { lacet: M.lacet });
    const x = Math.round(M.x - R.ox) + tremble;
    const y = Math.round(M.y - R.oy);
    if (ici) {
      const v = vertDe(R.image);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(v, x + dx, y + dy);
    }
    ctx.drawImage(R.image, x, y);
    if (!ici || m.essai != null) return;
    const im = iconeArme(m.arme.choix);
    const z = 3 + Math.round(Math.sin(m.temps * 2.2) * 1.5 + (M.change ?? 0) * 6);
    ctx.drawImage(im, Math.round(M.x - im.width / 2) + tremble, Math.round(y + 6 - z - im.height));
  }

  // La machine à sous (jeu/machine.js) : ombre, modèle (il tremble quand on
  // n'a pas de quoi miser), cerné de vert à portée ; au-dessus, la fenêtre
  // de ses rouleaux (rendu/rouleaux.js) pendant un tour et à portée (le
  // tour d'avant) ; le cadre clignote quand le tour paie
  function hautMachine(M) {
    const R = imageMeuble(M.modele, { lacet: M.lacet });
    return M.y - R.oy;
  }
  const HAUT_ROULEAUX = 26; // (la fenêtre : 11 px × 2 et son cadre)
  function dessinerMachine(m, M, ici) {
    ombreMeuble(M.bloc);
    const tremble = M.refus > 0 ? Math.round(Math.sin(M.refus * 40) * 2 * M.refus) : 0;
    const T = M.tirage;
    // (pendant un tour, elle vibre un peu)
    const vibre = T && !T.regle ? Math.round(Math.sin(T.t * 50)) : 0;
    const R = imageMeuble(M.modele, { lacet: M.lacet });
    const x = Math.round(M.x - R.ox) + tremble + vibre;
    const y = Math.round(M.y - R.oy);
    if (ici) {
      const v = vertDe(R.image);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(v, x + dx, y + dy);
    }
    ctx.drawImage(R.image, x, y);
    if (!T && !ici) return;
    const C = cfg.machine;
    const S = T ? T.symboles.map((s, i) => (T.t >= C.arrets[i] ? s : null)) : M.dernier ?? ['sept', 'sept', 'sept'];
    const I = T?.regle ? C.issues[T.issue] : null;
    dessinerRouleaux(ctx, M.x, y - 3, S, T ? T.t : m.temps, { gagne: I?.nom ? (I.maudit ? '#b48ee0' : '#ff4d5e') : null });
  }

  // La table du croupier (jeu/croupier.js) : celle du pack de Mr. Dice (ses
  // pieds en bas de l'image, au rang 51), son ombre, cernée de vert à portée ;
  // sur le tapis, le sabot (un paquet, dos rouge) et deux piles de jetons. À
  // portée : la main de l'équipe en éventail au-dessus, la carte choisie
  // levée et cernée de vert (un dos de carte s'il n'y en a pas)
  const PIEDS_TABLE = 51;
  function dessinerTable(m, M, ici) {
    ombreMeuble(M.bloc);
    const im = img.tablePoker;
    const tremble = M.refus > 0 ? Math.round(Math.sin(M.refus * 40) * 2 * M.refus) : 0;
    const x = Math.round(M.x - im.width / 2) + tremble;
    const y = Math.round(M.y - PIEDS_TABLE);
    if (ici) {
      const v = vertDe(im);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(v, x + dx, y + dy);
    }
    ctx.drawImage(im, x, y);
    // Le sabot : quelques cartes empilées (dos rouge, liseré blanc)
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = NOIR;
      ctx.fillRect(x + 17, y + 22 - k, 9, 7);
      ctx.fillStyle = '#f2f2f2';
      ctx.fillRect(x + 18, y + 22 - k, 7, 5);
      ctx.fillStyle = '#b3263a';
      ctx.fillRect(x + 19, y + 23 - k, 5, 3);
    }
    // Les jetons : deux piles
    for (const [px, n, c] of [[39, 4, ['#e0283f', '#f2f2f2']], [44, 3, ['#2a2230', '#6fd3ff']]])
      for (let k = 0; k < n; k++) {
        ctx.fillStyle = NOIR;
        ctx.fillRect(x + px - 1, y + 28 - k * 2, 6, 3);
        ctx.fillStyle = c[k % 2];
        ctx.fillRect(x + px, y + 28 - k * 2, 4, 2);
      }
    if (!ici || donneEnCours(m, M)) return;
    // La main de l'équipe, en éventail au-dessus de la table
    const cartes = cartesEquipe(m);
    const haut = y + 10;
    if (!cartes.length) {
      const d = atouts.dos(false);
      ctx.drawImage(d, Math.round(M.x - d.width / 2), haut - d.height - 6);
      return;
    }
    const pas = Math.min(14, Math.floor(140 / cartes.length));
    const lc = atouts.carte(cartes[0]).width;
    const x0 = Math.round(M.x - (lc + pas * (cartes.length - 1)) / 2);
    const choisie = M.i % cartes.length;
    cartes.forEach((ref, k) => {
      if (k === choisie) return;
      const c = atouts.carte(ref);
      ctx.drawImage(c, x0 + k * pas, haut - c.height - 2);
    });
    // (la choisie par-dessus, levée, cernée de vert)
    const c = atouts.carte(cartes[choisie]);
    const cx = x0 + choisie * pas;
    const cy = haut - c.height - 8 - Math.round((M.change ?? 0) * 3);
    const v = vertDe(c);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(v, cx + dx, cy + dy);
    ctx.drawImage(c, cx, cy);
  }
  // Le haut de ce qu'on dessine au-dessus de la table (l'invite part de là)
  const hautTable = (M) => Math.round(M.y - PIEDS_TABLE) + 10 - 32 - 10;

  // Comptoir : ombre, modèle (il tremble quand on n'a pas de quoi payer),
  // cerné de vert à portée, la caisse posée dessus ; l'article en vente
  // flotte au-dessus (il glisse quand on en change), son prix dessous
  // (rouge si la cagnotte ne suffit pas), ou VENDU
  function hautComptoir(M) {
    const R = imageMeuble('comptoir', { lacet: M.lacet });
    return M.y - R.oy;
  }
  function dessinerComptoir(m, M, ici) {
    ombreMeuble(M.bloc);
    const tremble = M.refus > 0 ? Math.round(Math.sin(M.refus * 40) * 2 * M.refus) : 0;
    const R = imageMeuble('comptoir', { lacet: M.lacet });
    const cx = Math.round(M.x - R.ox) + tremble;
    const cy = Math.round(M.y - R.oy);
    if (ici) {
      const v = vertDe(R.image);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(v, cx + dx, cy + dy);
    }
    ctx.drawImage(R.image, cx, cy);
    // La caisse enregistreuse, sur le plateau à droite
    const C = imageMeuble('caisse', {});
    const plateau = cy + PLAN.plateau;
    ctx.drawImage(C.image, Math.round(M.x + 13 - C.ox) + tremble, Math.round(plateau - C.oy));

    const art = M.articles[M.i];
    if (!art) return;
    const { im, k } = imageArticle(art);
    const w = im.width * k;
    const h = im.height * k;
    const z = 2 + Math.round(Math.sin(M.t * 2.2) * 1.5);
    const ya = cy - z - h;
    const xa = Math.round(M.x - 8 - w / 2 - (M.change ?? 0) * 10);
    if (!art.vendu) {
      ctx.globalAlpha = 1 - Math.abs(M.change ?? 0) * 0.8;
      ctx.drawImage(im, xa, ya, w, h);
      ctx.globalAlpha = 1;
      const t = (M.t * 0.6) % 2.6;
      if (t < 0.3) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(xa + (t / 0.3) * w), ya + 1, 1, Math.max(2, h - 3));
      }
    }
    // Étiquette : le prix, ou VENDU (à portée : dans l'invite)
    if (ici) return;
    const cher = m.argent < art.prix;
    const rouge = cher && (M.refus <= 0 || Math.floor(M.refus * 12) % 2 === 0);
    const e = art.vendu ? texteNet('VENDU', '#7d878b', NOIR, 'hud') : texteNet(`${art.prix} $`, rouge ? '#ff4d5e' : VERT, NOIR, 'hud');
    ctx.drawImage(e, Math.round(M.x - 8 - e.width / 2), Math.round(M.y + 4));
  }

  // Enseignes néon au mur (PLAN.enseigne au-dessus du comptoir, PLAN.atelier
  // au-dessus de l'établi) : le mot en lettres vertes cernées d'un halo, qui
  // grésille de temps en temps
  function fabriquerEnseigne(texte) {
    const lettres = texteNet(texte, '#d9ffe8', '#1f7d48', 'hud');
    const c = document.createElement('canvas');
    c.width = lettres.width + 10;
    c.height = lettres.height + 10;
    const g = c.getContext('2d');
    // Cadre (tube) et fond sombre
    g.fillStyle = '#05100a';
    g.fillRect(1, 1, c.width - 2, c.height - 2);
    g.fillStyle = VERT;
    g.fillRect(2, 2, c.width - 4, 1);
    g.fillRect(2, c.height - 3, c.width - 4, 1);
    g.fillRect(2, 2, 1, c.height - 4);
    g.fillRect(c.width - 3, 2, 1, c.height - 4);
    g.drawImage(lettres, 5, 5);
    return c;
  }
  const enseigne = fabriquerEnseigne(PLAN.enseigne.texte);
  const enseigneAtelier = fabriquerEnseigne(PLAN.atelier.texte);
  // (decale : le grésillement de l'une n'arrive pas en même temps que l'autre)
  function dessinerEnseigne(m, E, im, decale = 0) {
    const t = m.temps + decale;
    // Grésillement : quelques coupures brèves, toujours au même rythme
    const phase = t % 7.3;
    const coupe = (phase > 2.1 && phase < 2.16) || (phase > 2.24 && phase < 2.3) || (phase > 5.6 && phase < 5.64);
    const x = Math.round(E.x - im.width / 2);
    const y = Math.round(-E.haut - im.height);
    ctx.globalAlpha = coupe ? 0.35 : 1;
    ctx.drawImage(im, x, y);
    // Halo
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = coupe ? 0.05 : 0.16 + 0.04 * Math.sin(t * 9);
    ctx.drawImage(vertDe(im), x - 1, y - 1, im.width + 2, im.height + 2);
    ctx.restore();
    ctx.globalAlpha = 1;
    E.allumee = !coupe;
  }

  // (`ombre` : le pied d'où part l'ombre couchée ; `sil` : ce qui la projette)
  const couche = (x, y, sil) => (franches ? { ombre: [x, y], sil } : {});
  function scene(m) {
    const L = [];
    if (m.salle.descr.piece && piece) L.push(...piece.scene(m));
    for (const M of m.salle.descr.meubles ?? []) {
      const ici = m.interactif === M;
      // (la chambre : ses meubles sont dans son image ; l'ordinateur aussi, rendu/ordi.js)
      if (M.poste || M.cache) continue;
      if (M.sorte === 'carton') {
        // (crevé : à plat, sous tout ce qui passe dessus)
        const y = M.etat === 'casse' ? M.y - 30 : M.y + rayonCarton(M) * 0.74 - 2;
        // (`ombre` : le pied d'où part son ombre portée, dessin.js)
        L.push({ y, f: () => dessinerCarton(M, ici), ombre: M.etat === 'casse' ? null : [M.x, y] });
      } else if (M.sorte === 'presentoir') L.push({ y: M.y + 6, f: () => dessinerPresentoir(m, M, ici), ...couche(M.x, M.y + 6, () => silhouettePresentoir(M)) });
      else if (M.sorte === 'decor') L.push({ y: M.bloc[3] + (M.z ?? 0) * 0.01, f: () => dessinerDecor(M), ...couche(M.x, M.bloc[3], () => silhouetteMeuble(M)) });
      else if (M.sorte === 'jukebox') L.push({ y: M.bloc[3], f: () => dessinerJukebox(m, M, ici), ...couche(M.x, M.bloc[3], () => silhouetteMeuble(M)) });
      else if (M.sorte === 'vestiaire') L.push({ y: M.bloc[3], f: () => dessinerDecor(M, ici), ...couche(M.x, M.bloc[3], () => silhouetteMeuble(M)) });
      else if (M.sorte === 'repos') L.push({ y: M.bloc[3], f: () => dessinerDecor(M, ici), ...couche(M.x, M.bloc[3], () => silhouetteMeuble(M)) });
      else if (M.sorte === 'etabli') L.push({ y: M.bloc[3], f: () => dessinerEtabli(m, M, ici), ...couche(M.x, M.bloc[3], () => silhouetteMeuble(M, 'etabli')) });
      else if (M.sorte === 'comptoir') L.push({ y: M.bloc[3], f: () => dessinerComptoir(m, M, ici), ...couche(M.x, M.bloc[3], () => silhouetteMeuble(M, 'comptoir')) });
      else if (M.sorte === 'machine') L.push({ y: M.bloc[3], f: () => dessinerMachine(m, M, ici), ...couche(M.x, M.bloc[3], () => silhouetteMeuble(M)) });
      else if (M.sorte === 'table') L.push({ y: M.bloc[3], f: () => dessinerTable(m, M, ici), ...couche(M.x, M.bloc[3], () => ctx.drawImage(img.tablePoker, Math.round(M.x - img.tablePoker.width / 2), Math.round(M.y - PIEDS_TABLE))) });
      else if (M.sorte === 'obstacle') L.push({ y: M.tri, f: () => dessinerObstacle(M), ombre: [M.x, M.tri] });
    }
    return L;
  }

  // Lumières des meubles (eclairer de dessin.js) : ajouter(x, y, rayon, [r, v, b], force)
  function lumieres(m, ajouter) {
    for (const M of m.salle.descr.meubles ?? []) {
      if (M.porte) continue;
      // (l'ordinateur de la chambre : la lueur verte de son enseigne, et la machine pendant un tour)
      if (M.poste) {
        if (M.actif) ajouter(M.x, M.haut - 4, 70, [0.35, 1, 0.6], 0.45);
        if (M.tirage && !M.tirage.regle) ajouter(M.x, M.haut - 10, 50, [1, 0.55, 0.8], 0.4 + 0.35 * (Math.floor(M.tirage.t * 10) % 2));
        continue;
      }
      if (M.sorte === 'trappe' && M.apparition > 0) ajouter(M.x, M.y, 46 + 30 * M.ouverture, [0.3, 1, 0.55], (0.45 + 0.9 * M.ouverture) * M.apparition);
      else if (M.sorte === 'presentoir' && M.ref != null && m.essai !== M.ref) ajouter(M.x, M.y - 24, 36, [0.9, 1, 0.95], 0.45);
      // (le jukebox : une lueur rose qui bat avec les basses quand il joue)
      else if (M.sorte === 'jukebox') ajouter(M.x, M.y - 14, 34 + 34 * (m.jukebox?.niveau ?? 0), [1, 0.5, 0.75], m.jukebox?.joue ? 0.35 + 0.9 * m.jukebox.niveau : 0.18);
      // (la machine à sous : une lueur rose, qui clignote pendant un tour)
      else if (M.sorte === 'machine') ajouter(M.x, M.y - 16, 36, [1, 0.55, 0.8], M.tirage && !M.tirage.regle ? 0.45 + 0.35 * (Math.floor(M.tirage.t * 10) % 2) : 0.3);
      else if (M.sorte === 'etabli' && m.etage.planque) {
        // Le néon de l'enseigne de l'atelier
        if (PLAN.atelier.allumee !== false) ajouter(PLAN.atelier.x, 4, 90, [0.25, 1, 0.5], 0.7);
      } else if (M.sorte === 'comptoir') {
        // Le néon de l'enseigne, et l'article en vente
        if (PLAN.enseigne.allumee !== false) ajouter(PLAN.enseigne.x, 4, 90, [0.25, 1, 0.5], 0.7);
        if (M.articles[M.i] && !M.articles[M.i].vendu) ajouter(M.x - 8, hautComptoir(M) - 10, 34, [0.9, 1, 0.95], 0.45);
      }
    }
    // Lampe du stand de tir
    if (m.salle.descr.decor) ajouter(PLAN.ligne - 30, 160, 110, [1, 0.88, 0.7], 0.55);
    if (!m.etage.planque || m.salle.descr.piece) return;
    // Lampe du ventilateur (la lumière de la pièce), et son ampoule
    const V = PLAN.ventilateur;
    ajouter(V.x, V.y, 190, [1, 0.86, 0.62], 0.85);
    ajouter(V.x, V.y - V.hauteur, 26, [1, 0.8, 0.5], 0.7);
    // Jour des fenêtres, là où tombe leur rayon
    for (const cx of fenetres) ajouter(cx + RAYON.profondeur * RAYON.pente * 0.5, RAYON.profondeur * 0.45, 70, [1, 0.94, 0.82], 0.55);
  }

  // (la tenue qu'on porte, sous CHANGER DE TENUE)
  const NOMS_TENUES = { '': 'COSTUME DE DICEHEAD', commando: 'TENUE COMMANDO' };

  // Au-dessus du meuble à portée : [touche] VERBE, puis son nom (et, pour une
  // arme, ses chiffres, et [A] [E] CHANGER). HUD : couleurs de l'interface
  // (dessin.js) ; cles : { action, precedente, suivante } (étiquettes des touches)
  function dessinerInvite(m, M, cles, HUD) {
    const cle = cles.action;
    const t = (texte, couleur) => texteNet(texte, couleur, HUD.ombre, 'hud');
    // (l'ordinateur de la chambre : on s'y assoit, rendu/ordi.js)
    if (M.poste) return empiler([[cle, t("S'ASSEOIR", HUD.vert)].filter(Boolean), [t('ORDINATEUR', HUD.texte)]], M.x, Math.round(M.haut - 3));
    if (M.sorte === 'comptoir') return inviteComptoir(m, M, cles, HUD, t);
    if (M.sorte === 'machine') return inviteMachine(m, M, cles, HUD, t);
    if (M.sorte === 'table') return inviteTable(m, M, cles, HUD, t);
    if (M.sorte === 'etabli') return inviteEtabli(m, M, cles, HUD, t);
    const A = M.sorte === 'presentoir' ? cfg.armes[M.ref] : null;
    const E = m.etage;
    const [verbe, nom] =
      M.sorte === 'carton'
        ? ['OUVRIR', 'CARTON']
        : M.sorte === 'repos'
          ? ['SE REPOSER', 'FAUTEUIL']
        : M.sorte === 'jukebox'
          ? [!m.jukebox?.nombre ? 'CHARGER UN DOSSIER' : !m.jukebox.joue ? 'METTRE UN DISQUE' : m.jukebox.dernier ? 'ARRETER' : 'DISQUE SUIVANT', M.cache ? 'CHAINE HI-FI' : 'JUKEBOX']
        : M.sorte === 'vestiaire'
          ? ['CHANGER DE TENUE', NOMS_TENUES[m.joueur.skin ?? ''] ?? 'PORTE-MANTEAU']
        : M.sorte === 'trappe'
          ? [M.porte ? 'SORTIR' : 'DESCENDRE', E.planque ? `ETAGE ${E.numero}` : cfg.planque.entreEtages ? cfg.planque.nom : `ETAGE ${E.numero + 1}`]
          : [m.essai === M.ref ? 'REPOSER' : 'ESSAYER', A.nom];
    // Lignes, de haut en bas : [éléments posés côte à côte]
    const lignes = [];
    if (A) {
      lignes.push([t(M.nom, HUD.terne)]);
      if (M.armes.length > 1) lignes.push([cles.precedente, cles.suivante, t('CHANGER', HUD.vert)].filter(Boolean));
    }
    lignes.push([cle, t(verbe, HUD.vert)].filter(Boolean));
    lignes.push([t(nom, HUD.texte)]);
    if (M.sorte === 'jukebox') {
      const titre = m.jukebox?.titre ? enAscii(m.jukebox.titre) : m.jukebox?.nombre ? null : 'DE MUSIQUES DE TON ORDINATEUR';
      if (titre) lignes.push([t(titre.length > 32 ? titre.slice(0, 31) + '...' : titre, HUD.terne)]);
      // (des disques : la touche de recharge pour en charger d'autres)
      if (m.jukebox?.nombre && cles.recharge) lignes.push([cles.recharge, t('CHARGER UN DOSSIER', HUD.vert)]);
    }
    if (A) lignes.push([t(`DEG ${A.degats}${A.plombs ? 'X' + A.plombs : ''}  ${A.chargeur} BALLES  R${A.rang}  ${M.i + 1}/${M.armes.length}`, HUD.terne)]);
    // Bas du bloc : au-dessus de l'arme flottante, du carton ou de la trappe
    let bas;
    if (M.sorte === 'presentoir') {
      const R = cartons.image(M.carton, 'ouvert', { lacet: M.lacet, echelle: PLAN.echelle });
      bas = M.y - R.oy - iconeArme(M.ref).height - 6;
    } else if (M.sorte === 'carton') {
      bas = M.y - Math.round(hautCarton(M) + rayonCarton(M)) - 8;
    } else if (M.porte) bas = M.y - 36; // (la porte de la chambre : à hauteur de tête)
    else if (M.sorte === 'repos' || M.sorte === 'jukebox' || M.sorte === 'vestiaire') bas = M.corps[1] - 6;
    else bas = M.y - 18;
    empiler(lignes, M.x, bas);
  }

  // Établi : [touche] AMELIORER (ou PAS ASSEZ, NIVEAU MAX), l'arme en main et
  // son niveau, le prix et ce que rapporte le niveau suivant
  function inviteEtabli(m, M, cles, HUD, t) {
    const ref = m.arme.choix;
    const A = cfg.armes[ref];
    const lignes = [];
    if (m.essai != null) {
      lignes.push([t("REPOSE L'ARME D'ESSAI", HUD.terne)]);
      return poserInvite(m, M, lignes, M.y - 44);
    }
    const niv = niveauArme(m, ref);
    const prix = prixNiveau(cfg, ref, niv);
    if (prix == null) lignes.push([t('NIVEAU MAX', HUD.or ?? OR)]);
    else if (m.argent < prix) lignes.push([cles.action, t('PAS ASSEZ', HUD.rouge ?? '#ff4d5e')].filter(Boolean));
    else lignes.push([cles.action, t('AMELIORER', HUD.vert)].filter(Boolean));
    lignes.push([t(`${A.nom.toUpperCase()}  NIV ${niv}${prix == null ? '' : ' > ' + (niv + 1)}`, HUD.texte)]);
    if (prix != null) {
      const N = cfg.etabli.parNiveau;
      lignes.push([t(`${prix} $   +${Math.round(N.degats * 100)}% DEG  +${Math.round(N.cadence * 100)}% CADENCE  +${Math.round(N.chargeur * 100)}% BALLES`, HUD.terne)]);
    }
    // Le couteau usé (jeu/couteau.js) : [V] REPARER LE COUTEAU, son prix
    const C = m.P?.couteau;
    if (C && C.usure < cfg.couteau.usure.max) {
      const prixC = prixReparation(cfg, C);
      const assez = m.argent >= prixC;
      lignes.push([cles.couteau, t(assez ? 'REPARER LE COUTEAU' : 'PAS ASSEZ', assez ? HUD.vert : HUD.rouge ?? '#ff4d5e'), t(`${prixC} $`, HUD.terne)].filter(Boolean));
    }
    // (dans la planque, son texte passe au-dessus de son enseigne, comme celui de la boutique)
    poserInvite(m, M, lignes, m.etage.planque ? Math.min(M.y - 44, -PLAN.atelier.haut - enseigneAtelier.height - 3) : M.y - 44);
  }

  // Comptoir : [A] [E] CHANGER, [touche] ACHETER (ou PAS ASSEZ), le nom de
  // l'article, son prix et sa place dans le stock
  function inviteComptoir(m, M, cles, HUD, t) {
    const art = M.articles[M.i];
    if (!art) return;
    const lignes = [];
    if (M.articles.length > 1) lignes.push([cles.precedente, cles.suivante, t('CHANGER', HUD.vert)].filter(Boolean));
    if (art.vendu) lignes.push([t('VENDU', HUD.terne)]);
    else if (m.argent < art.prix) lignes.push([cles.action, t('PAS ASSEZ', HUD.rouge ?? '#ff4d5e')].filter(Boolean));
    else lignes.push([cles.action, t('ACHETER', HUD.vert)].filter(Boolean));
    lignes.push([t(nomArticle(art), HUD.texte)]);
    lignes.push([t(`${art.prix} $   ${M.i + 1}/${M.articles.length}`, HUD.terne)]);
    // (au-dessus de l'enseigne, qui est au mur juste au-dessus du comptoir)
    const { im, k } = imageArticle(art);
    poserInvite(m, M, lignes, Math.min(hautComptoir(M) - 6 - im.height * k - 8, -PLAN.enseigne.haut - enseigne.height - 3));
  }

  // Machine à sous : [touche] JOUER (ou PAS ASSEZ), son nom, la mise et ce
  // que rapporte le jackpot ; au-dessus de la fenêtre des rouleaux
  function inviteMachine(m, M, cles, HUD, t) {
    const mise = miseMachine(m);
    const lignes = [];
    if (M.tirage) lignes.push([t('...', HUD.terne)]);
    else if (m.argent < mise) lignes.push([cles.action, t('PAS ASSEZ', HUD.rouge ?? '#ff4d5e')].filter(Boolean));
    else lignes.push([cles.action, t('JOUER', HUD.vert)].filter(Boolean));
    lignes.push([t('MACHINE A SOUS', HUD.texte)]);
    lignes.push([t(`MISE ${mise} $  ·  777 : ATOUT`, HUD.terne)]);
    poserInvite(m, M, lignes, hautMachine(M) - 3 - HAUT_ROULEAUX - 3);
  }

  // Table du croupier : [A] [E] CHOISIR, [touche] DEFAUSSER et le prix (ou
  // TIRER UNE CARTE, PAS ASSEZ, TABLE FERMEE), la carte choisie (son atout,
  // sa valeur), la main de l'équipe et les échanges faits
  function inviteTable(m, M, cles, HUD, t) {
    const C = cfg.salles.croupier;
    const cartes = cartesEquipe(m);
    const prix = prixTable(m, M);
    const lignes = [];
    if (donneEnCours(m, M)) lignes.push([t('PRENDS UNE CARTE', HUD.vert)]);
    else {
      if (cartes.length > 1) lignes.push([cles.precedente, cles.suivante, t('CHOISIR', HUD.vert)].filter(Boolean));
      if (prix == null) lignes.push([t('TABLE FERMEE', HUD.terne)]);
      else if (m.argent < prix) lignes.push([cles.action, t('PAS ASSEZ', HUD.rouge ?? '#ff4d5e'), t(`${prix} $`, HUD.terne)].filter(Boolean));
      else lignes.push([cles.action, t(cartes.length ? 'DEFAUSSER' : 'TIRER UNE CARTE', HUD.vert), t(`${prix} $`, HUD.terne)].filter(Boolean));
      if (cartes.length) {
        const ref = cartes[M.i % cartes.length];
        const A = cfg.atouts.liste[ref];
        lignes.push([t(`${A.nom}  ·  ${nomCarte(cfg, ref)}`, A.couleur)]);
      }
    }
    const main = mainEquipe(m);
    lignes.push([t(`MAIN : ${main?.rang ? main.nom : 'RIEN'}   ECHANGES ${M.echanges}/${C.echanges}`, HUD.terne)]);
    poserInvite(m, M, lignes, donneEnCours(m, M) ? Math.round(M.y - PIEDS_TABLE) + 8 : hautTable(M));
  }

  // L'invite d'un service : au-dessus de son meuble (`bas`)
  function poserInvite(m, M, lignes, bas) {
    empiler(lignes, M.x, bas);
  }

  // Lignes [éléments côte à côte], centrées en x, la dernière finissant à `bas`
  function empiler(lignes, cx, bas) {
    const hauteurs = lignes.map((L) => Math.max(...L.map((c) => c.height)));
    let y = Math.round(bas - hauteurs.reduce((a, b) => a + b + 2, 0));
    lignes.forEach((L, k) => {
      const l = L.reduce((a, c) => a + c.width + 2, -2);
      let x = Math.round(cx - l / 2);
      for (const c of L) {
        ctx.drawImage(c, x, y + Math.round((hauteurs[k] - c.height) / 2));
        x += c.width + 2;
      }
      y += hauteurs[k] + 2;
    });
  }

  // La lampe de la pièce (pour les ombres portées) : le ventilateur de la planque
  const lampe = (m) => (m.etage.planque && !m.salle.descr.piece ? PLAN.ventilateur : null);

  return { dessinerSol, scene, lumieres, dessinerInvite, dessinerPlafond, lampe, imageMeuble, piece, imageArticle, nomArticle };
}
