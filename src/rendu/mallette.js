// La mallette ouverte (jeu/mallette.js), par-dessus le jeu figé, rendue
// comme le dé (rendu/de.js) : de vraies boîtes en 3D (le corps et le
// couvercle), chaque face une texture en pixels posée en perspective et
// ombrée, les armes en relief posées dans la mousse, puis le tout ramené en
// pixels nets (tout ou rien) avec un contour d'un pixel.
//
// Elle arrive du bas de l'écran en glissant (en tournant un peu sur elle-
// même), s'arrête d'un coup au milieu (elle bascule, rebondit, de la
// poussière), les fermoirs claquent et le couvercle s'ouvre en rebondissant.
// Ouverte, elle reste en 3D : elle penche un peu vers la souris, l'objet
// qu'on tient flotte au-dessus de la mousse avec son ombre. La fiche de
// l'objet visé est dans un panneau à côté, façon Metal Gear. Elle change de
// modèle en grandissant (CONFIG.mallette.modeles).
//
// Repère 3D (en px de mallette, une case = CONFIG.mallette.case) : x à
// droite, y vers nous, z en haut ; l'origine au centre du dessous. La
// charnière court le long du bord arrière du dessus du corps. Le tout est
// agrandi K fois à l'écran.

import { reserveMax } from '../jeu/munitions.js';
import { traitArme } from '../jeu/effets-tir.js';
import { texteNet } from './texte.js';
import { socle, biais, plaque } from './biais.js';
import { dims, fiche, statsArme, apercu, coinTenu, armesDe, casesPrises, modele, placeLibre } from '../jeu/mallette.js';
import { IMAGES_SOINS } from './objets.js';
import { PIECES, COUL_PIECES, piecesVisibles } from './pieces-arme.js';

const MARGE = 5; // rebord autour de la grille (px de mallette)
const HAUT_CORPS = 12;
const HAUT_COUVERCLE = 7;
const RELIEF = 3; // épaisseur des objets posés
const CONTOUR = [10, 7, 13];
const ENCRE = '#0a070d';
const LUMIERE = (() => {
  const l = [-0.45, 0.55, 0.75];
  const n = Math.hypot(...l);
  return l.map((c) => c / n);
})();
const DEG = Math.PI / 180;
const VUE_ARRIVEE = 48 * DEG; // pendant qu'elle glisse
const VUE_OUVERTE = 60 * DEG;
const COUVERCLE_OUVERT = 112 * DEG;
// Temps de l'arrivée (parts de CONFIG.mallette.ouverture) : glisse, choc, pause, ouverture
const PARTS = [0.4, 0.15, 0.05, 0.4];

const lisse = (u) => u * u * (3 - 2 * u);
const retour = (u, s = 1.8) => 1 + (s + 1) * Math.pow(u - 1, 3) + s * Math.pow(u - 1, 2);
const borne = (v, a, b) => Math.max(a, Math.min(b, v));

function toile(l, h) {
  const c = document.createElement('canvas');
  c.width = l;
  c.height = h;
  return c;
}

// Icône tournée d'un quart de tour à gauche (canon vers le haut)
const tournees = new Map();
function tournee(im) {
  if (tournees.has(im)) return tournees.get(im);
  const c = toile(im.height, im.width);
  const g = c.getContext('2d');
  g.translate(0, im.width);
  g.rotate(-Math.PI / 2);
  g.drawImage(im, 0, 0);
  tournees.set(im, c);
  return c;
}
// Même dessin, assombri (les tranches du relief) ou tout noir (l'ombre)
const teintes = new Map();
function teinte(im, filtre) {
  if (!teintes.has(im)) teintes.set(im, {});
  const t = teintes.get(im);
  if (!t[filtre]) {
    const c = toile(im.width, im.height);
    const g = c.getContext('2d');
    g.filter = filtre;
    g.drawImage(im, 0, 0);
    t[filtre] = c;
  }
  return t[filtre];
}

// ----- Boîte en 3D (la mallette ouverte, la petite du HUD) -----
// Pose P = { vue, lacet, bascule, couvercle, decal } ; K : agrandissement ;
// (ox, oy) : l'origine à l'écran ; D : profondeur (la bascule se fait autour
// du bord arrière du dessous).
function projeter(P, K, ox, oy, D) {
  const sv = Math.sin(P.vue);
  const cv = Math.cos(P.vue);
  const cl = Math.cos(P.lacet);
  const sl = Math.sin(P.lacet);
  const cb = Math.cos(P.bascule);
  const sb = Math.sin(P.bascule);
  const basculeV = (v) => [v[0], v[1] * cb - v[2] * sb, v[1] * sb + v[2] * cb];
  const basculeP = (p) => {
    const r = basculeV([p[0], p[1] + D / 2, p[2]]);
    return [r[0], r[1] - D / 2, r[2]];
  };
  const lacet = (p) => [p[0] * cl - p[1] * sl, p[0] * sl + p[1] * cl, p[2]];
  const versV = (v) => lacet(basculeV(v));
  const versP = (p) => lacet(basculeP(p));
  const Pv = (v) => [v[0] * K, (v[1] * sv - v[2] * cv) * K];
  const Pp = (p) => {
    const q = Pv(p);
    return [ox + q[0], oy + q[1] + P.decal];
  };
  return { sv, cv, versV, versP, Pv, Pp };
}

// Faces du corps (hauteur hb) et du couvercle (épaisseur hcouv), le couvercle
// ouvert de `angle` autour de la charnière (bord arrière du dessus du corps).
// T : textures { interieur, devant, arriere, cote, dessus, dedans, devantC, arriereC, coteC }
function facesBoite(W, D, hb, hcouv, angle, T) {
  const ct = Math.cos(angle);
  const st = Math.sin(angle);
  const charniereV = (v) => [v[0], v[1] * ct - v[2] * st, v[1] * st + v[2] * ct];
  const charniereP = (p) => {
    const r = charniereV([p[0], p[1] + D / 2, p[2] - hb]);
    return [r[0], r[1] - D / 2, r[2] + hb];
  };
  const w = W / 2;
  const d = D / 2;
  const hc = hb + hcouv;
  const corps = [
    [[0, 0, 1], [-w, -d, hb], [W, 0, 0], [0, D, 0], T.interieur],
    [[0, 1, 0], [-w, d, hb], [W, 0, 0], [0, 0, -hb], T.devant],
    [[0, -1, 0], [w, -d, hb], [-W, 0, 0], [0, 0, -hb], T.arriere],
    [[1, 0, 0], [w, d, hb], [0, -D, 0], [0, 0, -hb], T.cote],
    [[-1, 0, 0], [-w, -d, hb], [0, D, 0], [0, 0, -hb], T.cote],
  ];
  const couvercle = [
    [[0, 0, 1], [-w, -d, hc], [W, 0, 0], [0, D, 0], T.dessus],
    [[0, 0, -1], [-w, d, hb], [W, 0, 0], [0, -D, 0], T.dedans],
    [[0, 1, 0], [-w, d, hc], [W, 0, 0], [0, 0, -hcouv], T.devantC],
    [[0, -1, 0], [w, -d, hc], [-W, 0, 0], [0, 0, -hcouv], T.arriereC],
    [[1, 0, 0], [w, d, hc], [0, -D, 0], [0, 0, -hcouv], T.coteC],
    [[-1, 0, 0], [-w, -d, hc], [0, D, 0], [0, 0, -hcouv], T.coteC],
  ].map(([n, o, u, v, t]) => [charniereV(n), charniereP(o), charniereV(u), charniereV(v), t]);
  return { corps, couvercle };
}

// Ombre (ou reflet) d'une face selon son orientation face à la lumière
function ombrer(g, n, tw, th) {
  const l = n[0] * LUMIERE[0] + n[1] * LUMIERE[1] + n[2] * LUMIERE[2];
  const ombre = borne(0.5 - 0.6 * l, 0, 0.65);
  if (ombre > 0.01) {
    g.globalAlpha = ombre;
    g.fillStyle = ENCRE;
    g.fillRect(0, 0, tw, th);
  }
  if (l > 0.85) {
    g.globalAlpha = (l - 0.85) * 1.2;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, tw, th);
  }
  g.globalAlpha = 1;
}

// Les faces tournées vers nous, de la plus lointaine à la plus proche
function dessinerFaces(g, J, faces) {
  const vues = [];
  for (const [n0, o0, u0, v0, tex] of faces) {
    const n = J.versV(n0);
    if (n[1] * J.cv + n[2] * J.sv <= 0.002) continue; // de dos
    const o = J.versP(o0);
    const u = J.versV(u0);
    const v = J.versV(v0);
    const c = [0, 1, 2].map((i) => o[i] + (u[i] + v[i]) / 2);
    vues.push({ n, o, u, v, tex, prof: c[1] * J.cv + c[2] * J.sv });
  }
  vues.sort((a, b) => a.prof - b.prof);
  for (const f of vues) {
    const a = J.Pv(f.u);
    const b = J.Pv(f.v);
    const e = J.Pp(f.o);
    const tw = f.tex.width;
    const th = f.tex.height;
    g.setTransform(a[0] / tw, a[1] / tw, b[0] / th, b[1] / th, e[0], e[1]);
    g.drawImage(f.tex, 0, 0);
    ombrer(g, f.n, tw, th);
  }
}

// Pixels nets (tout ou rien) et contour d'un pixel, comme le dé
function pixelsNets(g, L, Hh) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  const im = g.getImageData(0, 0, L, Hh);
  const px = im.data;
  const plein = new Uint8Array(L * Hh);
  for (let i = 0; i < L * Hh; i++) {
    plein[i] = px[i * 4 + 3] >= 100 ? 1 : 0;
    px[i * 4 + 3] = plein[i] ? 255 : 0;
  }
  for (let y = 0; y < Hh; y++)
    for (let x = 0; x < L; x++) {
      const i = y * L + x;
      if (plein[i]) continue;
      if ((x > 0 && plein[i - 1]) || (x < L - 1 && plein[i + 1]) || (y > 0 && plein[i - L]) || (y < Hh - 1 && plein[i + L])) {
        px[i * 4] = CONTOUR[0];
        px[i * 4 + 1] = CONTOUR[1];
        px[i * 4 + 2] = CONTOUR[2];
        px[i * 4 + 3] = 255;
      }
    }
  g.putImageData(im, 0, 0);
}

// Chiffres de 3 × 5 pour les numéros des armes (en px de mallette)
const CHIFFRES = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'];

// iconeArme(i) : l'image d'une arme ; jouer(nom) : un son
// L'icône d'une arme avec ses accessoires visibles (pieces-arme.js), collés
// au pixel : le laser (petit boîtier sous le canon, vers l'avant, œil
// rouge) et la poignée (sous le canon, plus en arrière), le silencieux (tube
// au bout du canon), la lunette ou le holo (sur le dessus). Le contour
// clair de l'icône est refait autour de chaque pièce. Crosses et chargeurs
// ne se voient pas (ils iraient sur la crosse et le chargeur d'origine).
// Gardée par image et par combinaison.
const AVEC = new WeakMap();
export function avecPieces(im, acc) {
  const voit = piecesVisibles(acc);
  if (!voit.length) return im;
  const cle = voit.join('+');
  const cache = AVEC.get(im) ?? new Map();
  AVEC.set(im, cache);
  if (cache.has(cle)) return cache.get(cle);
  const HAUT = 5; // place au-dessus (lunette), à droite (silencieux), dessous (laser)
  const DROITE = 8;
  const L = im.width + DROITE;
  const H = im.height + HAUT + 4;
  const c = document.createElement('canvas');
  c.width = L;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, HAUT);
  const D = g.getImageData(0, 0, L, H);
  const d = D.data;
  const plein = (x, y) => x >= 0 && y >= 0 && x < L && y < H && d[(y * L + x) * 4 + 3] > 0;
  const poser = (px, py, rgb) => {
    const i = (py * L + px) * 4;
    d[i] = rgb[0];
    d[i + 1] = rgb[1];
    d[i + 2] = rgb[2];
    d[i + 3] = 255;
  };
  // Le contour clair : la couleur du premier pixel en haut, au milieu
  const x0 = Math.round(im.width / 2);
  let y0 = 0;
  while (y0 < H && !plein(x0, y0)) y0++;
  const k0 = (y0 * L + x0) * 4;
  const clair = [d[k0], d[k0 + 1], d[k0 + 2]];
  const collees = [];
  const coller = (lignes, x, y) =>
    lignes.forEach((l, j) =>
      [...l].forEach((ch, i) => {
        if (ch === '.') return;
        poser(x + i, y + j, COUL_PIECES[ch]);
        collees.push([x + i, y + j]);
      }),
    );
  const haut = (x) => {
    let y = 0;
    while (y < H && !plein(x, y)) y++;
    return y;
  };
  for (const r of voit) {
    if (r === 'laser' || r === 'poignee') {
      // Sous le canon : le laser vers l'avant (armes longues : devant le
      // chargeur), la poignée plus en arrière
      const x = Math.round(im.width * (r === 'poignee' ? (im.width > 30 ? 0.6 : 0.5) : im.width > 30 ? 0.76 : 0.62));
      let y = haut(x);
      while (y < H && plein(x, y)) y++;
      coller(PIECES[r], x - 1, y - 1);
    } else if (r === 'silencieux') {
      // Au bout du canon : la colonne pleine la plus à droite, son haut
      let x = im.width - 1;
      while (x > 0 && haut(x) >= H) x--;
      const y = haut(x);
      coller(PIECES.silencieux, x, y);
    } else {
      // Lunette / holo : posés sur le dessus, un peu en arrière du milieu
      const P = PIECES[r];
      const x = Math.round(im.width * 0.45);
      coller(P, x - (P[0].length >> 1), haut(x) - P.length);
    }
  }
  for (const [bx, by] of collees)
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const X = bx + dx;
      const Y = by + dy;
      if (X >= 0 && Y >= 0 && X < L && Y < H && !plein(X, Y)) poser(X, Y, clair);
    }
  g.putImageData(D, 0, 0);
  // Recadrée sur ses pixels (l'icône reste centrée dans ses cases)
  let [xa, ya, xb, yb] = [L, H, 0, 0];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < L; x++)
      if (plein(x, y)) [xa, ya, xb, yb] = [Math.min(xa, x), Math.min(ya, y), Math.max(xb, x), Math.max(yb, y)];
  const r = document.createElement('canvas');
  r.width = xb - xa + 1;
  r.height = yb - ya + 1;
  r.getContext('2d').drawImage(c, -xa, -ya);
  cache.set(cle, r);
  return r;
}

export function creerRenduMallette(ecran, cfg, iconeArme, jouer) {
  let ctx = ecran.getContext('2d'); // (la ligne du HUD se dessine parfois ailleurs : hud)
  const C = cfg.mallette.case;
  const vert = cfg.interface.vert;
  const icone = (o) => {
    let im = o.sorte === 'arme' ? iconeArme(o.ref) : IMAGES_SOINS[o.ref];
    if (o.accessoires) im = avecPieces(im, o.accessoires);
    return o.tourne ? tournee(im) : im;
  };

  // t : secondes depuis le début de l'arrivée (0 → fin) ; sens +1 / −1
  const anim = { t: 0, sens: 0, poussiere: [], evts: new Set(), lacet0: 0.5, incl: [0, 0], vie: 0 };
  let rendu3D = toile(1, 1);
  let g3 = rendu3D.getContext('2d', { willReadFrequently: true });
  let plan = null; // transformation du dessus du corps (pour viser à la souris)
  const duree = () => cfg.mallette.ouverture;
  const instants = () => {
    const T = duree();
    let a = 0;
    return PARTS.map((p) => (a += p * T));
  };

  // ----- Textures (px de mallette), selon le modèle -----
  const caches = new Map();
  function enCache(cle, f) {
    if (!caches.has(cle)) {
      if (caches.size > 60) caches.delete(caches.keys().next().value);
      caches.set(cle, f());
    }
    return caches.get(cle);
  }
  function biseau(g, l, h, k) {
    g.fillStyle = k.corps;
    g.fillRect(0, 0, l, h);
    g.fillStyle = k.clair;
    g.fillRect(0, 0, l, 1);
    g.fillRect(0, 0, 1, h);
    g.fillStyle = k.sombre;
    g.fillRect(0, h - 1, l, 1);
    g.fillRect(l - 1, 0, 1, h);
  }
  // Ornements du modèle sur une face : coins de métal et rivets, sangles
  function orner(g, l, h, M, sangles = true) {
    const k = M.couleurs;
    if (M.coins) {
      const c = Math.min(6, Math.floor(Math.min(l, h) / 2) - 1);
      for (const [x, y] of [[0, 0], [l - c, 0], [0, h - c], [l - c, h - c]]) {
        g.fillStyle = k.metalSombre;
        g.fillRect(x, y, c, c);
        g.fillStyle = k.metal;
        g.fillRect(x + (x ? 1 : 0), y + (y ? 1 : 0), c - 1, c - 1);
        g.fillStyle = k.sombre;
        g.fillRect(x + Math.floor(c / 2), y + Math.floor(c / 2), 1, 1);
      }
    }
    if (M.sangles && sangles) {
      for (const sx of [Math.round(l * 0.3), Math.round(l * 0.7)]) {
        g.fillStyle = k.sangle;
        g.fillRect(sx - 3, 0, 6, h);
        g.fillStyle = k.sangleClair;
        g.fillRect(sx - 3, 0, 1, h);
        g.fillStyle = k.sombre;
        g.fillRect(sx + 2, 0, 1, h);
      }
    }
  }
  function texInterieur(m, M) {
    const mal = m.mallette;
    const k = M.couleurs;
    const W = mal.l * C + 2 * MARGE;
    const D = mal.h * C + 2 * MARGE;
    const cle = `int|${M.nom}|${W}x${D}|${mal.objets.map((o) => `${o.x},${o.y},${o.tourne},${o.ref}`).join(';')}`;
    return enCache(cle, () => {
      const c = toile(W, D);
      const g = c.getContext('2d');
      biseau(g, W, D, k);
      orner(g, W, D, M, false);
      g.fillStyle = k.ligne;
      g.fillRect(MARGE - 1, MARGE - 1, mal.l * C + 2, mal.h * C + 2);
      g.fillStyle = k.mousse;
      g.fillRect(MARGE, MARGE, mal.l * C, mal.h * C);
      for (let y = 0; y < mal.h; y++)
        for (let x = 0; x < mal.l; x++) {
          const px = MARGE + x * C;
          const py = MARGE + y * C;
          g.fillStyle = k.alveole;
          g.fillRect(px + 1, py + 1, C - 2, C - 2);
          g.fillStyle = k.ligne;
          g.fillRect(px + 2, py + C - 2, C - 3, 1);
        }
      // Empreintes des objets dans la mousse
      for (const o of mal.objets) {
        const [l, h] = dims(cfg, o);
        const px = MARGE + o.x * C;
        const py = MARGE + o.y * C;
        g.fillStyle = k.occupe;
        g.fillRect(px + 1, py + 1, l * C - 2, h * C - 2);
        g.fillStyle = k.ligne;
        g.fillRect(px + 1, py + 1, l * C - 2, 1);
        g.fillRect(px + 1, py + 1, 1, h * C - 2);
      }
      return c;
    });
  }
  const texCouvercleDedans = (W, D, M) =>
    enCache(`dedans|${M.nom}|${W}x${D}`, () => {
      const k = M.couleurs;
      const c = toile(W, D);
      const g = c.getContext('2d');
      biseau(g, W, D, k);
      orner(g, W, D, M, false);
      g.fillStyle = k.ligne;
      g.fillRect(MARGE - 1, MARGE - 1, W - 2 * MARGE + 2, D - 2 * MARGE + 2);
      g.fillStyle = k.mousse;
      g.fillRect(MARGE, MARGE, W - 2 * MARGE, D - 2 * MARGE);
      // Mousse à picots
      for (let y = MARGE + 1; y < D - MARGE - 1; y += 3)
        for (let x = MARGE + 1 + (Math.floor(y / 3) % 2); x < W - MARGE - 1; x += 3) {
          g.fillStyle = k.alveole;
          g.fillRect(x, y, 2, 2);
          g.fillStyle = k.ligne;
          g.fillRect(x + 1, y + 1, 1, 1);
        }
      return c;
    });
  const texCouvercleDessus = (W, D, M) =>
    enCache(`dessus|${M.nom}|${W}x${D}`, () => {
      const k = M.couleurs;
      const c = toile(W, D);
      const g = c.getContext('2d');
      biseau(g, W, D, k);
      g.fillStyle = k.sombre;
      g.fillRect(4, 4, W - 8, 1);
      g.fillRect(4, 4, 1, D - 8);
      g.fillStyle = k.clair;
      g.fillRect(4, D - 5, W - 8, 1);
      g.fillRect(W - 5, 4, 1, D - 8);
      orner(g, W, D, M);
      // Le dé en emblème
      const t = 13;
      const x0 = Math.round(W / 2 - t / 2);
      const y0 = Math.round(D / 2 - t / 2);
      g.fillStyle = k.metalSombre;
      g.fillRect(x0 - 1, y0 - 1, t + 2, t + 2);
      g.fillStyle = k.metal;
      g.fillRect(x0, y0, t, t);
      g.globalAlpha = 0.5;
      g.fillStyle = '#ffffff';
      g.fillRect(x0, y0, t, 1);
      g.globalAlpha = 1;
      g.fillStyle = ENCRE;
      for (const [i, j] of [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]]) g.fillRect(x0 + 2 + i * 4, y0 + 2 + j * 4, 2, 2);
      if (M.pochoir) {
        // Matricule au pochoir sous l'emblème, encadré de deux traits
        const code = '0741';
        const lc = code.length * 4 - 1;
        let x = Math.round(W / 2 - lc / 2);
        const y = y0 + t + 5;
        if (y + 6 < D - 6) {
          g.globalAlpha = 0.75;
          g.fillStyle = k.pochoir;
          g.fillRect(x - 7, y + 2, 4, 1);
          g.fillRect(x + lc + 3, y + 2, 4, 1);
          for (const ch of code) {
            const motifCh = CHIFFRES[+ch];
            for (let i = 0; i < 15; i++) if (motifCh[i] === '1' && i !== 7) g.fillRect(x + (i % 3), y + Math.floor(i / 3), 1, 1); // (le pont du pochoir au milieu)
            x += 4;
          }
          g.globalAlpha = 1;
        }
      }
      return c;
    });
  const texFlanc = (l, h, M, poignee = false) =>
    enCache(`flanc|${M.nom}|${l}x${h}|${poignee}`, () => {
      const k = M.couleurs;
      const c = toile(l, h);
      const g = c.getContext('2d');
      biseau(g, l, h, k);
      if (poignee && M.coins) {
        // Poignée de côté (malle)
        const px = Math.round(l / 2);
        g.fillStyle = k.metalSombre;
        g.fillRect(px - 7, 3, 14, 2);
        g.fillRect(px - 7, 3, 2, 5);
        g.fillRect(px + 5, 3, 2, 5);
      }
      return c;
    });
  // Devant du corps : fermoirs et poignée ; devant du couvercle : le haut des fermoirs
  const texDevant = (W, h, M, couvercle) =>
    enCache(`devant|${M.nom}|${W}|${couvercle}`, () => {
      const k = M.couleurs;
      const c = toile(W, h);
      const g = c.getContext('2d');
      biseau(g, W, h, k);
      orner(g, W, h, { ...M, coins: false });
      if (!couvercle) {
        g.fillStyle = k.sombre;
        g.fillRect(0, 0, W, 1);
      }
      const fermoirs = M.coins ? [0.16, 0.5, 0.84] : [0.22, 0.78];
      for (const f of fermoirs) {
        const fx = Math.round(W * f);
        g.fillStyle = k.metalSombre;
        if (couvercle) g.fillRect(fx - 4, h - 3, 8, 3);
        else g.fillRect(fx - 4, 0, 8, 6);
        g.fillStyle = k.metal;
        if (couvercle) g.fillRect(fx - 3, h - 3, 6, 2);
        else {
          g.fillRect(fx - 3, 0, 6, 5);
          g.fillStyle = ENCRE;
          g.fillRect(fx - 1, 2, 2, 1);
        }
      }
      if (!couvercle && !M.coins) {
        const px = Math.round(W / 2);
        g.fillStyle = ENCRE;
        g.fillRect(px - 9, 3, 18, 1);
        g.fillRect(px - 9, 3, 2, 6);
        g.fillRect(px + 7, 3, 2, 6);
        g.fillRect(px - 9, 8, 18, 2);
        g.fillStyle = '#2a2320';
        g.fillRect(px - 7, 4, 14, 4);
      }
      if (M.coins) {
        g.fillStyle = k.metal;
        for (let x = 4; x < W - 3; x += 8) g.fillRect(x, couvercle ? 1 : h - 3, 1, 1); // rivets
      }
      return c;
    });

  // ----- Pose de la mallette -----
  // { vue, lacet, bascule (autour du bord arrière du dessous), couvercle, decal (px d'écran, + = plus bas) }
  function pose(t) {
    const [t1, t2, t3, t4] = instants();
    const H = ecran.height;
    if (t < t1) {
      const a = t / t1;
      const e = 1 - Math.pow(1 - a, 3);
      return { vue: VUE_ARRIVEE, lacet: anim.lacet0 * Math.pow(1 - e, 1.3), bascule: 0, couvercle: 0, decal: (1 - e) * H * 0.95 };
    }
    if (t < t2) {
      // Le choc : elle bascule vers l'arrière (son élan), retombe, petit rebond
      const b = (t - t1) / (t2 - t1);
      const amort = Math.exp(-3.5 * b);
      return { vue: VUE_ARRIVEE, lacet: anim.lacet0 * 0.06 * Math.sin(b * Math.PI * 3) * amort, bascule: -0.2 * Math.sin(b * Math.PI * 2.2) * amort, couvercle: 0, decal: -Math.sin(b * Math.PI) * 3 * amort };
    }
    if (t < t3) return { vue: VUE_ARRIVEE, lacet: 0, bascule: 0, couvercle: 0, decal: 0 };
    const c = borne((t - t3) / (t4 - t3), 0, 1);
    return { vue: VUE_ARRIVEE + (VUE_OUVERTE - VUE_ARRIVEE) * lisse(c), lacet: 0, bascule: 0, couvercle: COUVERCLE_OUVERT * retour(c), decal: 0 };
  }

  // ----- Géométrie à l'écran -----
  const PANNEAU = 150;
  function geo(m) {
    const mal = m.mallette;
    const L = ecran.width;
    const Hh = ecran.height;
    const W = mal.l * C + 2 * MARGE;
    const D = mal.h * C + 2 * MARGE;
    // Hauteur à l'écran, ouverte (px de mallette) : du haut du couvercle au bas du devant
    const sv = Math.sin(VUE_OUVERTE);
    const cv = Math.cos(VUE_OUVERTE);
    const yHaut = (-D / 2) * sv - HAUT_CORPS * cv + D * (Math.cos(COUVERCLE_OUVERT) * sv - Math.sin(COUVERCLE_OUVERT) * cv) - HAUT_COUVERCLE * Math.max(0, -Math.cos(COUVERCLE_OUVERT) * cv);
    const yBas = (D / 2) * sv;
    const K = Math.max(1, Math.min(3, Math.floor(Math.min((Hh - 40) / (yBas - yHaut), (L - PANNEAU - 30) / W))));
    const large = W * K + 14 + PANNEAU;
    const gx = Math.round((L - large) / 2);
    const ox = gx + Math.round((W * K) / 2);
    const oy = Math.round((8 + Hh - 22) / 2 - ((yHaut + yBas) * K) / 2);
    return { W, D, K, ox, oy, haut: oy + yHaut * K, bas: oy + yBas * K, px: gx + W * K + 14 };
  }

  // Case sous la souris (à travers la perspective) : { cx, cy, dehors, neutre }
  function survol(m, sx, sy) {
    const mal = m.mallette;
    if (!plan) return { cx: 0, cy: 0, dehors: true, neutre: false };
    const [a, b, c, d, e, f] = plan.m;
    const det = a * d - b * c;
    const x = sx - e;
    const y = sy - f;
    const u = (d * x - c * y) / det;
    const v = (-b * x + a * y) / det;
    const cx = Math.floor((u - MARGE) / C);
    const cy = Math.floor((v - MARGE) / C);
    const grille = cx >= 0 && cy >= 0 && cx < mal.l && cy < mal.h;
    const surCorps = u >= -2 && u < plan.W + 2 && v >= -2 && v < plan.D + 6;
    const surCouvercle = u >= 0 && u < plan.W && v < 0 && v > -plan.D * 1.1;
    return { cx: borne(cx, 0, mal.l - 1), cy: borne(cy, 0, mal.h - 1), dehors: !surCorps && !surCouvercle, neutre: !grille && (surCorps || surCouvercle) };
  }

  // ----- Rendu 3D -----
  function rendre3D(m, E, G, P, ouverte) {
    const L = ecran.width;
    const Hh = ecran.height;
    if (rendu3D.width !== L || rendu3D.height !== Hh) {
      rendu3D = toile(L, Hh);
      g3 = rendu3D.getContext('2d', { willReadFrequently: true });
    }
    const g = g3;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, L, Hh);
    g.imageSmoothingEnabled = false;
    const M = modele(cfg, m.mallette);
    const { W, D, K } = G;
    const J = projeter(P, K, G.ox, G.oy, D);
    const { versV, versP, Pv, Pp } = J;
    const w = W / 2;
    const d = D / 2;
    const hb = HAUT_CORPS;
    const { corps, couvercle } = facesBoite(W, D, HAUT_CORPS, HAUT_COUVERCLE, P.couvercle, {
      interieur: texInterieur(m, M),
      devant: texDevant(W, HAUT_CORPS, M, false),
      arriere: texFlanc(W, HAUT_CORPS, M),
      cote: texFlanc(D, HAUT_CORPS, M, true),
      dessus: texCouvercleDessus(W, D, M),
      dedans: texCouvercleDedans(W, D, M),
      devantC: texDevant(W, HAUT_COUVERCLE, M, true),
      arriereC: texFlanc(W, HAUT_COUVERCLE, M),
      coteC: texFlanc(D, HAUT_COUVERCLE, M),
    });
    // Le plan du dessus du corps à la hauteur z (en px de mallette depuis son coin arrière gauche)
    const surPlan = (z) => {
      const a = Pv(versV([1, 0, 0]));
      const b = Pv(versV([0, 1, 0]));
      const e = Pp(versP([-w, -d, z]));
      return [a[0], a[1], b[0], b[1], e[0], e[1]];
    };
    plan = { m: surPlan(hb), W, D };

    const mal = m.mallette;
    const A = ouverte ? apercu(m, E) : { action: null };
    // Les objets rangés, en relief (tranches assombries, puis le dessus)
    const objets = () => {
      for (const o of mal.objets) {
        const [l, h] = dims(cfg, o);
        const im = icone(o);
        const u = MARGE + o.x * C + Math.round((l * C - im.width) / 2);
        const v = MARGE + o.y * C + Math.round((h * C - im.height) / 2);
        for (let z = 0; z < RELIEF; z++) {
          g.setTransform(...surPlan(hb + z));
          g.drawImage(teinte(im, 'brightness(0.35)'), u, v);
        }
        g.setTransform(...surPlan(hb + RELIEF));
        g.drawImage(im, u, v);
      }
    };
    // Repères sur la mousse : empreinte de l'objet tenu, objet ou case visés
    const reperes = () => {
      if (!ouverte) return;
      g.setTransform(...surPlan(hb + 0.01));
      const cadre = (x, y, l, h, couleur) => {
        g.fillStyle = couleur;
        g.fillRect(x, y, l, 1);
        g.fillRect(x, y + h - 1, l, 1);
        g.fillRect(x, y, 1, h);
        g.fillRect(x + l - 1, y, 1, h);
      };
      const T = E.tenu;
      if (T && !E.dehors && !E.neutre) {
        const [x, y] = coinTenu(E);
        const [l, h] = dims(cfg, T.o);
        const couleur = A.action === 'poser' ? vert : A.action === 'echanger' ? '#f4d58d' : A.action === 'combiner' ? '#7fe9ff' : '#ff4d5e';
        const x0 = Math.max(0, x);
        const y0 = Math.max(0, y);
        const x1 = Math.min(mal.l, x + l);
        const y1 = Math.min(mal.h, y + h);
        if (x1 > x0 && y1 > y0) {
          g.globalAlpha = 0.35;
          g.fillStyle = couleur;
          g.fillRect(MARGE + x0 * C, MARGE + y0 * C, (x1 - x0) * C, (y1 - y0) * C);
          g.globalAlpha = 1;
          cadre(MARGE + x0 * C, MARGE + y0 * C, (x1 - x0) * C, (y1 - y0) * C, couleur);
        }
        if (A.action === 'echanger' || A.action === 'combiner') {
          const [al, ah] = dims(cfg, A.autre);
          cadre(MARGE + A.autre.x * C - 1, MARGE + A.autre.y * C - 1, al * C + 2, ah * C + 2, couleur);
        }
      } else if (!T && !E.dehors && !E.neutre) {
        if (A.objet) {
          const [l, h] = dims(cfg, A.objet);
          cadre(MARGE + A.objet.x * C - 1, MARGE + A.objet.y * C - 1, l * C + 2, h * C + 2, vert);
          cadre(MARGE + A.objet.x * C, MARGE + A.objet.y * C, l * C, h * C, vert);
        } else cadre(MARGE + E.curseur[0] * C, MARGE + E.curseur[1] * C, C, C, vert);
      }
    };
    // Numéros des armes (touches 1 à 9) sur l'arme, celle en main sur fond vert
    const numeros = () => {
      g.setTransform(...surPlan(hb + RELIEF + 0.01));
      const ordre = armesDe(m);
      for (const o of mal.objets) {
        if (o.sorte !== 'arme') continue;
        const n = ordre.indexOf(o.ref) + 1;
        if (n < 1 || n > 9) continue;
        const enMain = o.ref === m.arme.choix;
        const x = MARGE + o.x * C + 1;
        const y = MARGE + o.y * C + 1;
        g.fillStyle = enMain ? vert : ENCRE;
        g.fillRect(x, y, 5, 7);
        g.fillStyle = enMain ? ENCRE : vert;
        const ch = CHIFFRES[n];
        for (let i = 0; i < 15; i++) if (ch[i] === '1') g.fillRect(x + 1 + (i % 3), y + 1 + Math.floor(i / 3), 1, 1);
      }
    };
    // L'objet tenu : il flotte au-dessus de sa place, son ombre sur la mousse
    const tenu = () => {
      const T = E?.tenu;
      if (!ouverte || !T || E.dehors || E.neutre) return;
      const [x, y] = coinTenu(E);
      const [l, h] = dims(cfg, T.o);
      const im = icone(T.o);
      const u = MARGE + x * C + Math.round((l * C - im.width) / 2);
      const v = MARGE + y * C + Math.round((h * C - im.height) / 2);
      const z = hb + 9 + Math.round(Math.sin(performance.now() / 260) * 1.5);
      g.setTransform(...surPlan(hb + 0.02));
      g.globalAlpha = 0.45;
      g.drawImage(teinte(im, 'brightness(0)'), u + 2, v + 2);
      g.globalAlpha = 1;
      for (let k = 0; k < RELIEF; k++) {
        g.setTransform(...surPlan(z - RELIEF + k));
        g.drawImage(teinte(im, 'brightness(0.35)'), u, v);
      }
      g.setTransform(...surPlan(z));
      g.drawImage(im, u, v);
    };

    dessinerFaces(g, J, corps);
    if (P.couvercle >= Math.PI / 2) {
      dessinerFaces(g, J, couvercle);
      reperes();
      objets();
      numeros();
    } else {
      reperes();
      objets();
      dessinerFaces(g, J, couvercle);
    }
    tenu();

    pixelsNets(g, L, Hh);
    ctx.drawImage(rendu3D, 0, 0);
  }

  // ----- Panneau de la fiche, dans le langage du HUD -----
  // Comme la carte de l'arme (rendu/dessin.js) : des cartes noires en biais,
  // rayées, avec leur filet et leur ombre de couleur, le nom sur un ruban à
  // cheval sur le bord haut. En haut, la carte de la mallette (ruban d'or :
  // son modèle ; la place prise en barre penchée, graduée tous les 10) ;
  // dessous, la carte de l'objet visé (ruban vert, or pour une arme
  // améliorée) : l'objet sur son socle, EN MAIN / AU SOL, ses stats en
  // crans penchés, sa place en petite grille, ses pièces.
  const petit = (t, couleur, police = 'hud') => texteNet(t, couleur, ENCRE, police);
  const PENTE_FICHE = 0.25;
  const TEXTE = '#e9eef0';
  const TERNE = '#7f8b90';
  const VIDE = '#2c3438';
  const OR = '#f4d58d';
  const ROUGE = '#ff4d5e';
  // Une carte : l × h, son haut décalé vers la droite (comme celle de l'arme)
  function carte(x, y, l, h, accent) {
    plaque(ctx, x, y, l, h, PENTE_FICHE, { accent, filet: vert });
  }
  // Le ruban d'un nom, à cheval sur le bord haut d'une carte
  function ruban(x, y, texte, couleur, police = 'hud') {
    const t = texteNet(texte, ENCRE, couleur, police);
    biais(ctx, x - 4, y, t.width + 10, t.height + 3, 0.6, couleur);
    ctx.drawImage(t, x, y + 2);
    return t;
  }
  // n crans penchés sur `total` (les stats)
  function crans(x, y, n, total = 10, couleur = vert) {
    for (let i = 0; i < total; i++) {
      biais(ctx, x + i * 7 + 1, y + 1, 5, 5, -0.5, ENCRE);
      biais(ctx, x + i * 7, y, 5, 5, -0.5, i < n ? couleur : VIDE);
      if (i < n) {
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(x + i * 7 + 2, y, 4, 1);
      }
    }
  }
  // Une barre penchée, part `p` pleine, graduée tous les `pas` sur `total`
  function barrePenchee(x, y, l, p, couleur, total, pas = 10) {
    biais(ctx, x + 1, y + 1, l, 5, -0.5, ENCRE);
    biais(ctx, x, y, l, 5, -0.5, VIDE);
    const lp = Math.round(l * p);
    if (lp > 0) {
      biais(ctx, x, y, lp, 5, -0.5, couleur);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(x + 2, y, Math.max(1, lp - 1), 1);
    }
    ctx.fillStyle = ENCRE;
    for (let c = pas; c < total; c += pas) ctx.fillRect(x + Math.round((l * c) / total), y + 2, 1, 3);
  }
  // La place d'un objet : sa forme en petites cases
  function grillePlace(x, y, [pl, ph]) {
    for (let j = 0; j < ph; j++)
      for (let i = 0; i < pl; i++) {
        ctx.fillStyle = ENCRE;
        ctx.fillRect(x + i * 5 - 1, y + j * 5 - 1, 6, 6);
        ctx.fillStyle = vert;
        ctx.fillRect(x + i * 5, y + j * 5, 4, 4);
      }
  }

  function panneau(m, E, G, o) {
    const mal = m.mallette;
    const l = PANNEAU - 10;
    const dec = (h) => Math.round((h - 1) * PENTE_FICHE);
    const x0 = G.px;
    let y = Math.round(G.haut) + 6;

    // La carte de la mallette
    const h1 = 30;
    carte(x0, y, l, h1, OR);
    ruban(x0 + dec(h1) + 4, y - 6, modele(cfg, mal).nom, OR);
    const prises = casesPrises(cfg, mal);
    const total = mal.l * mal.h;
    const gauche = (r) => x0 + Math.round((h1 - 1 - r) * PENTE_FICHE) + 6; // (le bord gauche de la rangée r)
    const compte = petit(`${prises}/${total}`, TEXTE);
    const taille = petit(`${mal.l}x${mal.h}`, TERNE);
    ctx.drawImage(petit('PLACE', TERNE), gauche(9), y + 9);
    ctx.drawImage(compte, x0 + dec(h1) + l - 8 - compte.width - taille.width - 6, y + 9);
    ctx.drawImage(taille, x0 + dec(h1) + l - 8 - taille.width, y + 9);
    barrePenchee(gauche(20), y + 19, l - 22, prises / total, prises < total ? vert : ROUGE, total);
    y += h1 + 14;

    // La carte de l'objet visé
    const F = o ? (o.sorte === 'arme' ? statsArme(m, o.ref, E) : fiche(cfg, o)) : null; // (accessoires compris)
    // (la carte à la hauteur de ce qu'elle montre)
    const acc = Object.values(o?.accessoires ?? {});
    const trait = o?.sorte === 'arme' ? traitArme(cfg, o.ref).texte : null; // (CONFIG.traits)
    const h2 = !o ? 40 : o.sorte === 'arme' ? 44 + 33 + 13 + Math.max(11, F.place[1] * 5 + 5) + (acc.length ? 28 : 0) + (trait ? 13 : 0) + 4 : 44 + 30 + 6;
    const amelioree = o?.sorte === 'arme' && o.niveau > 1;
    carte(x0, y, l, h2, amelioree ? OR : vert);
    const bord = (r) => x0 + Math.round((h2 - 1 - r) * PENTE_FICHE) + 7; // (le bord gauche de la rangée r)
    if (!o) {
      const t = petit(E.sol ? 'RANGE CE QUE TU RAMASSES' : 'VISE UN OBJET', TERNE);
      ctx.drawImage(t, Math.round(x0 + dec(h2) / 2 + (l - t.width) / 2), y + Math.round(h2 / 2) - 4);
      return;
    }
    const nomNiv = amelioree ? `${F.nom} +${o.niveau - 1}` : F.nom; // (niveau de l'établi)
    ruban(x0 + dec(h2) + 4, y - 6, nomNiv, amelioree ? OR : vert);
    // L'objet sur son socle, à gauche ; EN MAIN / AU SOL à côté
    const im = icone(o);
    const k = Math.max(1, Math.min(2, Math.floor(60 / im.width), Math.floor(30 / im.height)));
    let r = 10; // (rangée courante, depuis le haut de la carte)
    const sx = bord(r + 15) + 30;
    socle(ctx, sx, y + r + 14, 58, 26, PENTE_FICHE);
    ctx.drawImage(im, Math.round(sx - (im.width * k) / 2), Math.round(y + r + 14 - (im.height * k) / 2), im.width * k, im.height * k);
    const enMain = o.sorte === 'arme' && o.ref === m.arme.choix;
    const auSol = E.tenu?.o === o && E.tenu.source === 'sol';
    if (enMain || auSol) {
      const t = texteNet(enMain ? 'EN MAIN' : 'AU SOL', ENCRE, enMain ? vert : OR, 'hud');
      const tx = sx + 36;
      biais(ctx, tx - 3, y + r + 4, t.width + 8, t.height + 3, -0.6, enMain ? vert : OR);
      ctx.drawImage(t, tx, y + r + 6);
    }
    r += 34;
    const ligne = (etiquette, f, haut = 11) => {
      ctx.drawImage(petit(etiquette, TERNE), bord(r + 3), y + r);
      f(bord(r + 3) + 52, y + r);
      r += haut;
    };
    if (o.sorte === 'arme') {
      const tirs = 1 / Math.max(0.04, F.maintenu);
      ligne('DEGATS', (bx, by) => crans(bx, by + 1, Math.min(10, Math.ceil((F.degats * (F.plombs ?? 1)) / 4))));
      ligne('CADENCE', (bx, by) => crans(bx, by + 1, Math.min(10, Math.ceil(tirs / 1.8))));
      ligne('PORTEE', (bx, by) => crans(bx, by + 1, Math.min(10, Math.ceil(F.portee / 90))));
      ligne(
        'CHARGEUR',
        (bx, by) => {
          const c = texteNet(String(F.chargeur).padStart(2, '0'), '#ffffff', ENCRE, 'munitions');
          ctx.drawImage(c, bx, by - 2);
          // la réserve (CONFIG.munitions) : INF pour l'arme de départ
          const max = reserveMax(cfg, o.ref);
          const res = max === Infinity ? Infinity : o.reserve ?? max;
          ctx.drawImage(petit(res === Infinity ? '+ INF' : `+ ${res} / ${max}`, res === Infinity ? OR : res <= F.chargeur ? ROUGE : TERNE), bx + c.width + 4, by + 1);
        },
        13,
      );
      ligne('PLACE', (bx, by) => grillePlace(bx + 1, by + 1, F.place), Math.max(11, F.place[1] * 5 + 5));
      if (trait) {
        ctx.drawImage(petit(trait, OR), bord(r + 3), y + r + 1);
        r += 13;
      }
      if (acc.length) {
        ctx.drawImage(petit(acc.map((a) => cfg.accessoires[a].nom.toUpperCase()).join(' · '), '#ff6b75'), bord(r + 3), y + r + 2);
        r += 13;
        touche(bord(r + 3), y + r, 'R', 'RETIRER');
      }
    } else {
      ctx.drawImage(petit(F.texte, TEXTE), bord(r + 3), y + r);
      r += 14;
      touche(bord(r + 3), y + r, 'E / CLIC D', 'UTILISER');
    }
  }
  // Une touche dans sa case (noire, filet vert), puis ce qu'elle fait ;
  // rend la largeur prise
  function touche(x, y, cle, texte) {
    const k = petit(cle, vert);
    const t = petit(texte, '#9aa5a9');
    biais(ctx, x - 1, y - 1, k.width + 12, k.height + 4, -0.4, vert);
    biais(ctx, x, y, k.width + 10, k.height + 2, -0.4, ENCRE);
    ctx.drawImage(k, x + 4, y + 1);
    ctx.drawImage(t, x + k.width + 15, y + 1);
    return k.width + 15 + t.width;
  }

  function interface_(m, E, G, souris) {
    const A = apercu(m, E);
    let vise = E.tenu?.o ?? null;
    if (!E.tenu && !E.dehors && !E.neutre) vise = A.objet ?? null;
    panneau(m, E, G, vise);
    // L'objet tenu hors de la grille suit la souris, à plat, avec son ombre
    if (E.tenu && (E.dehors || E.neutre)) {
      const im = icone(E.tenu.o);
      const K = G.K;
      const x = Math.round(souris.x - (im.width * K) / 2);
      const y = Math.round(souris.y - (im.height * K) / 2);
      ctx.globalAlpha = 0.45;
      ctx.drawImage(teinte(im, 'brightness(0)'), x + 2 * K, y + 3 * K, im.width * K, im.height * K);
      ctx.globalAlpha = 1;
      ctx.drawImage(im, x, y, im.width * K, im.height * K);
      if (E.dehors) {
        const t = { laisser: ['LAISSER AU SOL', '#f4d58d'], jeter: ['JETER', '#f4d58d'], bloque: ['IMPOSSIBLE', '#ff4d5e'] }[A.action];
        if (t) {
          const tt = petit(t[0], t[1]);
          ctx.drawImage(tt, Math.round(souris.x - tt.width / 2), Math.round(souris.y + (im.height * K) / 2 + 4));
        }
      }
    }
    // Aide, sous la mallette : touches en vert
    const aide = E.tenu ? [['CLIC', A?.action === 'combiner' ? 'COMBINER' : 'POSER'], ['R / CLIC D', 'TOURNER'], ['X', E.tenu.source === 'sol' ? 'LAISSER' : 'JETER'], ['TAB', 'FERMER']] : [['CLIC', 'PRENDRE'], ['E / CLIC D', 'UTILISER'], ['X', 'JETER'], ['TAB', 'FERMER']];
    const larg = aide.reduce((n, [k, t]) => n + petit(k, vert).width + 15 + petit(t, '#9aa5a9').width + 12, -12);
    let x = Math.round(ecran.width / 2 - larg / 2);
    const y = Math.min(ecran.height - 14, Math.round(G.bas + 9));
    for (const [k, t] of aide) x += touche(x, y, k, t) + 12;
    if (E.message) {
      const t = petit(E.message.texte, E.message.couleur, 'codec');
      ctx.globalAlpha = Math.min(1, E.message.t * 3);
      ctx.drawImage(t, Math.round(ecran.width / 2 - t.width / 2), Math.max(2, Math.round(G.haut) - t.height - 5));
      ctx.globalAlpha = 1;
    }
  }

  // ----- La petite mallette du HUD (sous LIFE) -----
  // Fermée, en 3D, à la place d'une étiquette sous LIFE ; elle balance
  // doucement, sautille et entrouvre son couvercle quand son contenu change
  // (plus fort quand elle change de modèle). À droite : une barre des cases
  // prises / libres (alignée sur celle de LIFE), les cases libres dessous. Près d'un objet au sol, la barre montre en
  // clignotant la place qu'il prendrait, ou passe au rouge s'il ne tient pas.
  const MINI = { W: 18, D: 11, hb: 4, hc: 2, l: 36, h: 26 }; // (à l'échelle des barres LIFE / CASE)
  const hudM = { t: 0, saut: 0, force: 1, prises: null, total: 0, modele: null, toile: null, g: null };
  hudM.toile = toile(MINI.l, MINI.h);
  hudM.g = hudM.toile.getContext('2d', { willReadFrequently: true });
  const texMini = (M, sorte, l, h) =>
    enCache(`mini|${M.nom}|${sorte}|${l}x${h}`, () => {
      const k = M.couleurs;
      const c = toile(l, h);
      const g = c.getContext('2d');
      if (sorte === 'mousse') {
        g.fillStyle = k.mousse;
        g.fillRect(0, 0, l, h);
        return c;
      }
      biseau(g, l, h, k);
      const mx = Math.floor(l / 2);
      const my = Math.floor(h / 2);
      if (sorte === 'dessus') {
        if (M.sangles)
          for (const sx of [Math.round(l * 0.3) - 1, Math.round(l * 0.7) - 1]) {
            g.fillStyle = k.sangle;
            g.fillRect(sx, 0, 2, h);
          }
        if (M.coins)
          for (const [x, y] of [[0, 0], [l - 2, 0], [0, h - 2], [l - 2, h - 2]]) {
            g.fillStyle = k.metal;
            g.fillRect(x, y, 2, 2);
          }
        g.fillStyle = k.metalSombre;
        g.fillRect(mx - 2, my - 2, 4, 4);
        g.fillStyle = k.metal;
        g.fillRect(mx - 1, my - 1, 2, 2);
      } else if (sorte === 'devant') {
        g.fillStyle = k.metal;
        g.fillRect(3, 0, 2, 1);
        g.fillRect(l - 5, 0, 2, 1);
        g.fillStyle = ENCRE;
        g.fillRect(mx - 3, 2, 6, 1);
        g.fillRect(mx - 3, 2, 1, 2);
        g.fillRect(mx + 2, 2, 1, 2);
      } else if (sorte === 'devantC') {
        g.fillStyle = k.metal;
        g.fillRect(3, h - 1, 2, 1);
        g.fillRect(l - 5, h - 1, 2, 1);
      }
      return c;
    });

  // Le milieu des pixels pleins de la petite mallette (lu une fois, au repos)
  const centreMini = (c) => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let [x0, y0, x1, y1] = [c.width, c.height, -1, -1];
    for (let y = 0; y < c.height; y++)
      for (let x = 0; x < c.width; x++)
        if (d[(y * c.width + x) * 4 + 3]) {
          x0 = Math.min(x0, x);
          y0 = Math.min(y0, y);
          x1 = Math.max(x1, x);
          y1 = Math.max(y1, y);
        }
    return x1 < 0 ? [c.width / 2, c.height / 2] : [(x0 + x1 + 1) / 2, (y0 + y1 + 1) / 2];
  };

  // Ligne CASE du bloc en haut à gauche, sur la grille de LIFE (Q =
  // rendu.placeHud() : x des étiquettes, x et largeur des barres, haut de la
  // barre LIFE, haut de cette ligne).
  // `cible` : le contexte où la dessiner (le bloc incliné de rendu/dessin.js,
  // hudCible), sinon l'écran
  function hud(m, dt, Q, cible = null) {
    if (!cible) return hudSur(m, dt, Q);
    const garde = ctx;
    ctx = cible;
    try {
      hudSur(m, dt, Q);
    } finally {
      ctx = garde;
    }
  }
  function hudSur(m, dt, Q) {
    if (visible() || m.perdu) return; // la grande est à l'écran, ou c'est perdu
    const H = hudM;
    const R = cfg.mallette.hud;
    const mal = m.mallette;
    const M = modele(cfg, mal);
    const prises = casesPrises(cfg, mal);
    const total = mal.l * mal.h;
    if (H.prises !== null && (prises !== H.prises || total !== H.total)) {
      H.saut = 1;
      H.force = 1;
    }
    if (H.modele && H.modele !== M) {
      H.force = 1.8;
      H.centre = null; // (un autre modèle : son milieu change)
    }
    H.prises = prises;
    H.total = total;
    H.modele = M;
    H.t += dt;
    H.saut = Math.max(0, H.saut - dt * 2.4);
    const bond = H.saut > 0 ? Math.sin((1 - H.saut) * Math.PI) : 0;

    // Ce que prendrait l'objet à portée, et s'il tient
    const o = m.aPortee && (m.aPortee.sorte === 'arme' || m.aPortee.sorte === 'soin' || m.aPortee.sorte === 'accessoire') ? { sorte: m.aPortee.sorte, ref: m.aPortee.ref, tourne: false } : null;
    const tient = o ? !!placeLibre(cfg, mal, o) : true;
    const besoin = o ? dims(cfg, o)[0] * dims(cfg, o)[1] : 0;
    const clign = Math.floor(H.t * 4) % 2 === 0;
    const rouge = '#ff4d5e';

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;

    // Étiquette et barre, comme LIFE : même x, même largeur, même hauteur
    const lb = Q.l;
    const bx = Q.bx;
    const by = Q.y;
    const pris = Math.round((lb * prises) / total);
    ctx.fillStyle = ENCRE;
    ctx.fillRect(bx - 1, by - 1, lb + 2, 7);
    ctx.fillStyle = '#2c3438';
    ctx.fillRect(bx, by, lb, 5);
    const plein = (x0, l, couleur) => {
      if (l <= 0) return;
      ctx.fillStyle = couleur;
      ctx.fillRect(x0, by, l, 5);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(x0, by, l, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(x0, by + 4, l, 1);
    };
    plein(bx, pris, tient ? vert : rouge);
    if (o && tient && clign) plein(bx + pris, Math.min(lb - pris, Math.max(1, Math.round((lb * besoin) / total))), '#d6ffe4');
    // Une graduation toutes les 10 cases
    ctx.fillStyle = ENCRE;
    for (let c = 10; c < total; c += 10) ctx.fillRect(bx + Math.round((lb * c) / total), by + 3, 1, 2);

    // Sous la barre : les cases libres, la place que prendrait l'objet, ou PLEINE (il ne tient pas)
    const etat = !tient ? petit('PLEINE', clign ? rouge : '#a8323d') : o ? petit(`+${besoin} CASES`, clign ? '#d6ffe4' : '#9aa5a9') : petit(`${total - prises} LIBRES`, total - prises ? '#5f6b70' : '#f4d58d');
    ctx.drawImage(etat, bx, by + 8);

    // La mallette en 3D, à la place de l'étiquette (colonne de LIFE), qui
    // balance comme le dé prêt
    const P = {
      vue: 40 * DEG + R.tangage * Math.sin(H.t * 2.3),
      lacet: R.lacet + R.balance * Math.sin(H.t * 1.7) + bond * 0.25 * H.force,
      bascule: -bond * 0.12 * H.force,
      couvercle: bond * 0.9 * Math.min(1.4, H.force),
      decal: -Math.round(bond * 3 * H.force),
    };
    Q.lacet = P.lacet; // (la liasse de la cagnotte, dessous, se tourne comme elle : rendu/dessin.js)
    const { W, D, hb, hc } = MINI;
    const g = H.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, MINI.l, MINI.h);
    g.imageSmoothingEnabled = false;
    const J = projeter(P, 1, MINI.l / 2, MINI.h - 7, D);
    const flanc = (l, h) => texMini(M, 'flanc', l, h);
    const { corps, couvercle } = facesBoite(W, D, hb, hc, P.couvercle, {
      interieur: texMini(M, 'mousse', W, D),
      devant: texMini(M, 'devant', W, hb),
      arriere: flanc(W, hb),
      cote: flanc(D, hb),
      dessus: texMini(M, 'dessus', W, D),
      dedans: texMini(M, 'mousse', W, D),
      devantC: texMini(M, 'devantC', W, hc),
      arriereC: flanc(W, hc),
      coteC: flanc(D, hc),
    });
    dessinerFaces(g, J, corps);
    dessinerFaces(g, J, couvercle);
    pixelsNets(g, MINI.l, MINI.h);
    const milieu = Q.socle?.cy ?? Math.round(Q.y + (8 + etat.height) / 2); // au milieu du bloc (la barre et l'état dessous)
    const cx = Math.round((Q.x + bx - 3) / 2); // au milieu de la colonne des étiquettes
    // Centrée sur un socle un peu clair (le noir de la carte du HUD la
    // cacherait) ; son centre : celui de la mallette au repos, gardé
    if (Q.pente != null) {
      H.centre ??= centreMini(H.toile);
      socle(ctx, cx, milieu, Q.socle?.l ?? 26, Q.socle?.h ?? 18, Q.pente);
      ctx.drawImage(H.toile, Math.round(cx - H.centre[0]), Math.round(milieu - H.centre[1]));
    } else ctx.drawImage(H.toile, Math.round(cx - MINI.l / 2), milieu - (MINI.h - 7) + 2);
    ctx.restore();
  }

  // ----- Animation -----
  function ouvrir() {
    if (anim.t <= 0) {
      anim.evts.clear();
      anim.lacet0 = (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.3);
    }
    anim.sens = 1;
  }
  function fermer() {
    anim.sens = -1;
  }
  const visible = () => anim.t > 0 || anim.sens > 0;
  const ouverte = () => anim.t >= duree() && anim.sens >= 0;
  function effacer() {
    anim.t = 0;
    anim.sens = 0;
    anim.poussiere.length = 0;
  }
  function une(nom, f) {
    if (anim.evts.has(nom)) return;
    anim.evts.add(nom);
    f();
  }

  function dessiner(m, E, dt, souris) {
    const T = duree();
    if (anim.sens > 0) anim.t = Math.min(T, anim.t + dt);
    if (anim.sens < 0) anim.t = Math.max(0, anim.t - (dt * T) / cfg.mallette.fermeture);
    if (anim.t <= 0 && anim.sens < 0) {
      anim.sens = 0;
      anim.evts.clear();
    }
    if (!visible()) return;
    if (E?.message && (E.message.t -= dt) <= 0) E.message = null;
    const G = geo(m);
    const [t1, , t3] = instants();
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 0.78 * Math.min(1, (anim.t / T) * 4);
    ctx.fillStyle = ENCRE;
    ctx.fillRect(0, 0, ecran.width, ecran.height);
    ctx.globalAlpha = 1;
    if (anim.sens > 0) {
      une('glisse', () => jouer('malletteGlisse'));
      if (anim.t >= t1)
        une('choc', () => {
          jouer('malletteTombe');
          const y = G.oy + (G.D / 2) * Math.sin(VUE_ARRIVEE) * G.K;
          for (let i = 0; i < 22; i++) {
            const cote = i % 2 ? 1 : -1;
            anim.poussiere.push({ x: G.ox + cote * G.W * G.K * (0.3 + Math.random() * 0.25), y: y + Math.random() * 4, vx: cote * (30 + Math.random() * 110), vy: -10 - Math.random() * 60, t: 0, vie: 0.35 + Math.random() * 0.35 });
          }
        });
      if (anim.t >= t3) une('clac', () => jouer('malletteOuvre'));
    }
    const est = ouverte();
    const P = pose(anim.t);
    if (est) {
      // Ouverte : elle penche un peu vers la souris
      const I = cfg.mallette.inclinaison;
      const cible = [borne((souris.x - G.ox) / ecran.width, -0.5, 0.5) * 2 * I[0], borne((souris.y - (G.haut + G.bas) / 2) / ecran.height, -0.5, 0.5) * 2 * I[1]];
      const k = 1 - Math.exp(-6 * dt);
      anim.incl[0] += (cible[0] - anim.incl[0]) * k;
      anim.incl[1] += (cible[1] - anim.incl[1]) * k;
    } else anim.incl[0] = anim.incl[1] = 0;
    P.lacet += anim.incl[0];
    P.vue += anim.incl[1];
    // Respiration : une fois ouverte, elle oscille à peine (lacet, tangage,
    // couvercle), de plus en plus franchement sur la première seconde
    anim.vie = est ? anim.vie + dt : 0;
    if (est) {
      const R = cfg.mallette.respiration;
      const a = lisse(Math.min(1, anim.vie));
      const t = anim.vie;
      P.lacet += a * R.lacet * Math.sin((t * 2 * Math.PI) / R.periodes[0]);
      P.vue += a * R.vue * Math.sin((t * 2 * Math.PI) / R.periodes[1] + 1.3);
      P.couvercle += a * R.couvercle * Math.sin((t * 2 * Math.PI) / R.periodes[2] + 0.6);
    }
    rendre3D(m, E, G, P, est && !!E);
    if (est && E) interface_(m, E, G, souris);
    // Poussière du choc
    anim.poussiere = anim.poussiere.filter((p) => (p.t += dt) < p.vie);
    for (const p of anim.poussiere) {
      p.vy += 160 * dt;
      p.vx *= Math.exp(-3 * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.globalAlpha = 1 - p.t / p.vie;
      ctx.fillStyle = p.t < 0.1 ? '#d8d0c4' : '#9aa5a9';
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  return { dessiner, ouvrir, fermer, effacer, visible, ouverte, survol, hud };
}
