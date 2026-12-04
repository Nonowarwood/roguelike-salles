// Les meubles (jeu/planque.js) : la ligne du stand de tir (au sol), la
// trappe (au sol, ses deux battants glissent sous le cadre et laissent voir
// l'échelle et la lueur verte du fond), puis, trié avec les personnages, le
// présentoir d'armes. Au-dessus du meuble à portée : sa touche, ce qu'on y
// fait, son nom (et, au présentoir, les touches pour changer d'arme).

import { texteNet } from './texte.js';
import { PLAN } from '../jeu/planque.js';
import { creerRenduCarton } from './carton.js';
import { poseCarton, TAILLES } from '../jeu/carton.js';

const NOIR = '#0a070d';
const VERT = '#3dff7f';
const OR = '#f4d58d';

// Hachage de deux entiers (usure de la peinture, toujours la même)
const bruit = (x, y) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export function creerRenduPlanque(ctx, cfg, img, iconeArme, bureau) {
  const cartons = creerRenduCarton(img.cartons.texture, img.cartons.donnees);

  // Carton : son ombre, puis le modèle 3D posé (cerné de vert à portée)
  function dessinerCarton(K, ici) {
    const T = TAILLES[K.modele];
    const r = (Math.max(T[0], T[2]) * 16) / 2;
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = NOIR;
    ctx.fillRect(Math.round(K.x - r * 0.9), Math.round(K.y + r * 0.35), Math.round(r * 1.8), 3);
    ctx.globalAlpha = 1;
    const P = poseCarton(K);
    const R = cartons.image(K.modele, P.modele, P);
    const x = Math.round(K.x - R.ox);
    const y = Math.round(K.y - R.oy);
    if (ici) {
      const v = vertDe(R.image);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(v, x + dx, y + dy);
    }
    ctx.drawImage(R.image, x, y);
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
    if (!m.etage.planque) return;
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
    if (m.etage.planque) dessinerFenetres(m.temps);
    if (d.decor) dessinerLigne(d.decor.ligne, m.salle.H);
    for (const M of d.meubles ?? []) if (M.sorte === 'trappe') dessinerTrappe(M, m.temps);
  }

  // Présentoir : un carton ouvert (jeu/planque.js, PLAN.cartons), l'arme qui
  // flotte au-dessus (elle glisse de côté quand on en change) ; à portée,
  // cerné de vert, deux flèches ; son nom (la famille d'armes) au sol devant
  function dessinerPresentoir(m, M, ici) {
    const T = TAILLES[M.carton];
    const R = cartons.image(M.carton, 'ouvert', { lacet: M.lacet, echelle: PLAN.echelle });
    const r = (Math.max(T[0], T[2]) * 16 * PLAN.echelle) / 2;
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = NOIR;
    ctx.fillRect(Math.round(M.x - r * 0.9), Math.round(M.y + r * 0.35), Math.round(r * 1.8), 3);
    ctx.globalAlpha = 1;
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
  // Meuble du bureau (rendu/bureau.js) : son ombre au sol, puis le modèle 3D
  function dessinerDecor(M) {
    const [x0, y0, x1, y1] = M.bloc;
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = NOIR;
    ctx.fillRect(Math.round(x0 - 1), Math.round(y1 - 1), Math.round(x1 - x0 + 3), 3);
    ctx.globalAlpha = 1;
    const R = M.modele === 'carton' ? cartons.image(M.carton, 'ferme', { lacet: M.lacet }) : bureau.image(M.modele, { lacet: M.lacet });
    ctx.drawImage(R.image, Math.round(M.x - R.ox), Math.round(M.y - R.oy));
  }

  function scene(m) {
    const L = [];
    for (const M of m.salle.descr.meubles ?? []) {
      const ici = m.interactif === M;
      if (M.sorte === 'carton') {
        const T = TAILLES[M.modele];
        // (crevé : à plat, sous tout ce qui passe dessus)
        L.push({ y: M.etat === 'casse' ? M.y - 30 : M.y + (Math.max(T[0], T[2]) * 16 * 0.74) / 2 - 2, f: () => dessinerCarton(M, ici) });
      } else if (M.sorte === 'presentoir') L.push({ y: M.y + 6, f: () => dessinerPresentoir(m, M, ici) });
      else if (M.sorte === 'decor') L.push({ y: M.bloc[3], f: () => dessinerDecor(M) });
    }
    return L;
  }

  // Lumières des meubles (eclairer de dessin.js) : ajouter(x, y, rayon, [r, v, b], force)
  function lumieres(m, ajouter) {
    for (const M of m.salle.descr.meubles ?? []) {
      if (M.sorte === 'trappe' && M.apparition > 0) ajouter(M.x, M.y, 46 + 30 * M.ouverture, [0.3, 1, 0.55], (0.45 + 0.9 * M.ouverture) * M.apparition);
      else if (M.sorte === 'presentoir' && M.ref != null && m.essai !== M.ref) ajouter(M.x, M.y - 24, 36, [0.9, 1, 0.95], 0.45);
    }
    // Lampe du stand de tir
    if (m.salle.descr.decor) ajouter(PLAN.ligne - 30, 160, 110, [1, 0.88, 0.7], 0.55);
    if (!m.etage.planque) return;
    // Lampe du ventilateur (la lumière de la pièce), et son ampoule
    const V = PLAN.ventilateur;
    ajouter(V.x, V.y, 190, [1, 0.86, 0.62], 0.85);
    ajouter(V.x, V.y - V.hauteur, 26, [1, 0.8, 0.5], 0.7);
    // Jour des fenêtres, là où tombe leur rayon
    for (const cx of fenetres) ajouter(cx + RAYON.profondeur * RAYON.pente * 0.5, RAYON.profondeur * 0.45, 70, [1, 0.94, 0.82], 0.55);
  }

  // Au-dessus du meuble à portée : [touche] VERBE, puis son nom (et, pour une
  // arme, ses chiffres, et [A] [E] CHANGER). HUD : couleurs de l'interface
  // (dessin.js) ; cles : { action, precedente, suivante } (étiquettes des touches)
  function dessinerInvite(m, M, cles, HUD) {
    const cle = cles.action;
    const A = M.sorte === 'presentoir' ? cfg.armes[M.ref] : null;
    const E = m.etage;
    const [verbe, nom] =
      M.sorte === 'carton'
        ? ['OUVRIR', 'CARTON']
        : M.sorte === 'trappe'
          ? ['DESCENDRE', E.planque ? `ETAGE ${E.numero}` : cfg.planque.entreEtages ? cfg.planque.nom : `ETAGE ${E.numero + 1}`]
          : [m.essai === M.ref ? 'REPOSER' : 'ESSAYER', A.nom];
    const t = (texte, couleur) => texteNet(texte, couleur, HUD.ombre, 'hud');
    // Lignes, de haut en bas : [éléments posés côte à côte]
    const lignes = [];
    if (A) {
      lignes.push([t(M.nom, HUD.terne)]);
      if (M.armes.length > 1) lignes.push([cles.precedente, cles.suivante, t('CHANGER', HUD.vert)].filter(Boolean));
    }
    lignes.push([cle, t(verbe, HUD.vert)].filter(Boolean));
    lignes.push([t(nom, HUD.texte)]);
    if (A) lignes.push([t(`DEG ${A.degats}${A.plombs ? 'X' + A.plombs : ''}  ${A.chargeur} BALLES  R${A.rang}  ${M.i + 1}/${M.armes.length}`, HUD.terne)]);
    // Bas du bloc : au-dessus de l'arme flottante, du carton ou de la trappe
    let bas;
    if (M.sorte === 'presentoir') {
      const R = cartons.image(M.carton, 'ouvert', { lacet: M.lacet, echelle: PLAN.echelle });
      bas = M.y - R.oy - iconeArme(M.ref).height - 6;
    } else if (M.sorte === 'carton') {
      const T = TAILLES[M.modele];
      bas = M.y - Math.round(T[1] * 16 * 0.67 + (Math.max(T[0], T[2]) * 16) / 2) - 8;
    } else bas = M.y - 18;
    const hauteurs = lignes.map((L) => Math.max(...L.map((c) => c.height)));
    let y = Math.round(bas - hauteurs.reduce((a, b) => a + b + 2, 0));
    lignes.forEach((L, k) => {
      const l = L.reduce((a, c) => a + c.width + 2, -2);
      let x = Math.round(M.x - l / 2);
      for (const c of L) {
        ctx.drawImage(c, x, y + Math.round((hauteurs[k] - c.height) / 2));
        x += c.width + 2;
      }
      y += hauteurs[k] + 2;
    });
  }

  // La lampe de la pièce (pour les ombres portées) : le ventilateur de la planque
  const lampe = (m) => (m.etage.planque ? PLAN.ventilateur : null);

  return { dessinerSol, scene, lumieres, dessinerInvite, dessinerPlafond, lampe };
}
