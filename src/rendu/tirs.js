// Les tirs, en pixel art (d'après Enter the Gungeon et Nuclear Throne : des
// balles grosses et nettes, cernées, au cœur vif, une vraie traînée, un
// départ et un impact marqués) :
//  - les balles du héros, une forme par genre de tir (jeu/arme.js genreTir) :
//    pistolet (ogive de laiton, pointe blanche), lourd (grosse ogive, longue
//    traînée), fusil (traçante fine et longue), plomb (chevrotine), sourd
//    (balle sombre, presque sans traînée), plasma (boule cyan qui pulse),
//    mousse (fléchette orange à ventouse bleue) ; tournées sur 32 angles,
//    dessinées pixel par pixel à chaque angle (nettes, sans flou) ;
//  - l'éclair de bouche, 4 images par genre et 3 variantes : une gerbe
//    (cœur rond, flamme, rayons) cernée de rouge sombre, en cône pour le
//    fusil à pompe, cyan à anneau pour le plasma, une bouffée pour le
//    silencieux et la mousse ;
//  - les impacts (jeu/particules.js impact) : étoile puis poussière contre un
//    mur, étincelle sur un ennemi, bouffée en bout de portée, fumée à la
//    bouche, anneau de souffle des armes lourdes, anneau du plasma, bulle
//    ennemie qui éclate ;
//  - les bulles des ennemis : rondes, ombrées, cernées de noir, un reflet,
//    un halo qui pulse (on les distingue d'un coup d'œil des balles du
//    héros, longues et en laiton) ;
//  - la fléchette en mousse retombée au sol et la cartouche rouge du fusil
//    à pompe (des « douilles »).
// Tout est rendu une fois et gardé ; ctx est passé à chaque appel (le rendu
// dessine parfois ailleurs : rendu/dessin.js dans).

const N = 32; // angles
const PAS = (Math.PI * 2) / N;
const indice = (a) => ((Math.round(a / PAS) % N) + N) % N;
const NOIR = '#1a0a10';

// Bruit fixe par pixel (bords effilochés)
const bruit = (x, y) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
const rgb = new Map();
const versRgb = (h) => {
  if (!rgb.has(h)) rgb.set(h, [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
  return rgb.get(h);
};

// Une forme tournée de a, dans une toile carrée de demi-côté R (le milieu de
// la toile : l'origine de la forme). forme(u, v, x, y) → couleur ou null
// (u : vers l'avant, v : de côté). contour : 1 px autour (4 voisins), ou null
function tourner(R, a, forme, contour) {
  const T = 2 * R + 3;
  const c = document.createElement('canvas');
  c.width = c.height = T;
  const g = c.getContext('2d');
  const im = g.createImageData(T, T);
  const D = im.data;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const o = T / 2;
  const plein = new Uint8Array(T * T);
  for (let y = 0; y < T; y++)
    for (let x = 0; x < T; x++) {
      const dx = x + 0.5 - o;
      const dy = y + 0.5 - o;
      const col = forme(dx * ca + dy * sa, -dx * sa + dy * ca, x, y);
      if (!col) continue;
      const [r, gg, b, al = 255] = Array.isArray(col) ? col : versRgb(col);
      const i = (y * T + x) * 4;
      D[i] = r;
      D[i + 1] = gg;
      D[i + 2] = b;
      D[i + 3] = al;
      plein[y * T + x] = 1;
    }
  if (contour) {
    const [r, gg, b] = versRgb(contour);
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) {
        if (plein[y * T + x]) continue;
        const v = (xx, yy) => xx >= 0 && yy >= 0 && xx < T && yy < T && plein[yy * T + xx];
        if (!(v(x - 1, y) || v(x + 1, y) || v(x, y - 1) || v(x, y + 1))) continue;
        const i = (y * T + x) * 4;
        D[i] = r;
        D[i + 1] = gg;
        D[i + 2] = b;
        D[i + 3] = 255;
      }
  }
  g.putImageData(im, 0, 0);
  return c;
}

// ---- Les balles du héros ----
const LAITON = { W: '#fff7d1', O: '#ffc533', o: '#d0861e', r: '#a8501a' };
const CRIT = { W: '#ffffff', O: '#fff1a0', o: '#ffd23f', r: '#ffb347' };
// Ogive : corps de demi-largeur w, de u0 à u1, pointe arrondie à partir de up
function ogive(u, v, u0, u1, up, w) {
  if (u < u0 || u > u1) return -1;
  const l = u < up ? w : w * Math.sqrt(Math.max(0, 1 - ((u - up) / (u1 - up)) ** 2));
  return Math.abs(v) <= l ? l : -1;
}
const BALLES = {
  pistolet: { R: 5, forme: (P) => (u, v) => (ogive(u, v, -3, 3.6, 1, 1.5) < 0 ? null : u > 1.6 ? P.W : Math.abs(v) > 0.8 || u < -2.2 ? P.o : P.O) },
  lourd: { R: 7, forme: (P) => (u, v) => (ogive(u, v, -4.5, 5, 1.5, 2.1) < 0 ? null : u > 2.6 ? P.W : u < -3.6 ? P.r : Math.abs(v) > 1.2 ? P.o : P.O) },
  fusil: { R: 7, forme: (P) => (u, v) => (ogive(u, v, -5, 5, 3.4, 1.1) < 0 ? null : u > 1.5 ? P.W : u < -2.8 ? '#ff9a2e' : '#ffd45e') },
  plomb: { R: 3, forme: (P) => (u, v) => (Math.hypot(u, v) > 1.8 ? null : Math.hypot(u, v) < 0.9 ? P.W : P.O) },
  sourd: { R: 4, forme: () => (u, v) => (ogive(u, v, -2.5, 3, 1.2, 1.2) < 0 ? null : u > 1.8 ? '#e8e0f0' : Math.abs(v) > 0.7 ? '#5e566a' : '#a8a0b4') },
  plasma: {
    R: 5,
    images: 2,
    contour: '#0b3a52',
    // (T : la teinte de l'arme, { coeur, couleur, bord } ; sans : cyan)
    forme: (P, k, T = PLASMA) => (u, v) => {
      const d = Math.hypot(u * 0.85, v);
      const rr = k ? 2.8 : 3.4;
      return d > rr ? null : d < 1.3 ? T.coeur : d < rr - 1 ? T.couleur : T.bord;
    },
  },
  mousse: {
    R: 6,
    contour: '#2a1408',
    forme: () => (u, v) => {
      if (u < -4.5 || u > 4.5) return null;
      if (u > 2.6) return Math.hypot(u - 2.6, v) <= 1.9 ? (v < -0.5 ? '#9cc4ff' : '#3a7bff') : null; // (la ventouse)
      if (u < -3) return Math.abs(v) <= 1.9 ? '#c9621a' : null; // (l'empennage)
      if (Math.abs(v) > 1.3) return null;
      return v < -0.5 ? '#ffe2a8' : '#ff9a2e';
    },
  },
};
// Le plasma teinté par l'arme (CONFIG.armes : balle { couleur, coeur, eclat }) :
// le bord est la couleur assombrie, le contour encore plus
const PLASMA = { coeur: '#ffffff', couleur: '#7fe9ff', bord: '#2fa8d8', eclat: '#bff6ff', contour: '#0b3a52' };
function assombrir(c, k) {
  const n = parseInt(c.slice(1), 16);
  const f = (v) => Math.round(v * k).toString(16).padStart(2, '0');
  return `#${f(n >> 16)}${f((n >> 8) & 255)}${f(n & 255)}`;
}
const teintes = new Map();
function teintePlasma(t) {
  if (!t || t.couleur === PLASMA.couleur) return PLASMA;
  let T = teintes.get(t.couleur);
  if (!T) teintes.set(t.couleur, (T = { coeur: t.coeur ?? '#ffffff', couleur: t.couleur, bord: assombrir(t.couleur, 0.62), eclat: t.eclat ?? t.couleur, contour: assombrir(t.couleur, 0.22) }));
  return T;
}

// Traînées : longueur, largeur, couleurs de la balle vers la queue, opacité
const TRAINEES = {
  pistolet: { l: 6, larg: 1, c: ['#fff3b0', '#ffc533', '#ff9a2e', '#c96a1e'], a: 0.9 },
  lourd: { l: 12, larg: 2, c: ['#fff7d1', '#ffc533', '#ff9a2e', '#c96a1e', '#7a3a14'], a: 0.95 },
  fusil: { l: 15, larg: 1, c: ['#ffffff', '#fff3b0', '#ffd45e', '#ff9a2e'], a: 0.9 },
  plomb: { l: 4, larg: 1, c: ['#fff3b0', '#ffc533', '#c96a1e'], a: 0.7 },
  sourd: { l: 4, larg: 1, c: ['#b8aec4', '#8a7f9a'], a: 0.35 },
  plasma: { l: 9, larg: 1, c: ['#ffffff', '#bff6ff', '#7fe9ff', '#2fa8d8'], a: 0.85, etincelles: true },
  mousse: { l: 0 },
};

// ---- Éclairs de bouche : 4 images par genre (0,1 s) ----
// Une étoile de feu : un cœur rond à la bouche et des pointes effilées (une
// longue vers l'avant, d'autres de côté ; en éventail pour le fusil à
// pompe), cernées de rouge sombre (elles ressortent même sur un sol clair).
// Image 0 : chauffée à blanc ; 1 : pleine, du blanc au jaune puis
// à l'orange vers les pointes ; 2 : le cœur se creuse, les pointes se
// détachent et s'effilochent ; 3 : il ne reste que le bout des pointes,
// rouge, et un peu de fumée. Trois variantes (pointes plus ou moins
// longues, décalées) : deux tirs de suite ne se ressemblent pas.
const FEU = { W: '#fff7d1', Y: '#ffd45e', o: '#ff8a2e', r: '#d2401e', f: '#a89eb6', contour: '#7a1a10' };
const CYAN = { W: '#ffffff', Y: '#bff6ff', o: '#7fe9ff', r: '#2fa8d8', f: '#2fa8d8', contour: '#0b3a52' };
const GRIS = { W: '#f0eaf4', Y: '#cfc6d6', o: '#a89eb6', r: '#7a7088', f: '#7a7088', contour: null };
const BLANC = { W: '#ffffff', Y: '#fff3e0', o: '#e8dccb', r: '#c9bba8', f: '#c9bba8', contour: null };
// pointes : [angle, longueur, largeur à la base] (symétriques si `paire`)
const sym = (l) => l.flatMap(([a, lg, b]) => (a ? [[a, lg, b], [-a, lg, b]] : [[a, lg, b]]));
const ECLAIRS = {
  pistolet: { R0: 2, pointes: sym([[0, 11, 2.2], [0.8, 7, 1.5], [1.7, 4, 1]]) },
  lourd: { R0: 3, pointes: sym([[0, 17, 3.2], [0.62, 11, 2.2], [1.45, 8, 1.6], [2.4, 4, 1]]) },
  fusil: { R0: 2, pointes: sym([[0, 19, 2], [0.42, 10, 1.3], [1.5, 5, 1]]) },
  plomb: { R0: 2.8, pointes: sym([[0, 17, 2.4], [0.3, 15, 2], [0.62, 11, 1.8], [1.3, 6, 1.2]]) },
  sourd: { R0: 1.5, pointes: [[0, 4, 1.4]], P: GRIS },
  plasma: { R0: 3, pointes: sym([[0, 11, 2.4], [1.1, 6, 1.6], [2.2, 4, 1.2]]), P: CYAN, anneau: true },
  mousse: { R0: 2.2, pointes: [], P: BLANC },
};
for (const E of Object.values(ECLAIRS)) E.R = Math.ceil(Math.max(E.R0 * 2, ...E.pointes.map(([, l]) => l)) * 1.15) + 3;
const gerbe = (E, f, variante) => {
  const P = E.P ?? FEU;
  const k = [0.9, 1, 1.05, 1][f];
  const R = E.R0 * [1, 1, 0.9, 0.7][f];
  const effiloche = [0, 0.05, 0.3, 0.55][f];
  // (variante : chaque pointe un peu plus longue ou plus courte, décalée)
  const pointes = E.pointes.map(([a, l, b], i) => [a + (variante - 1) * 0.12 * Math.sign(a), l * k * [1, 0.82, 1.12][(i + variante) % 3], b]);
  return (u, v, x, y) => {
    const d = Math.hypot(u, v);
    let pointe = 0; // (0 : dehors ; sinon 1 à la base, ~0 au bout)
    for (const [a, l, b] of pointes) {
      const le = u * Math.cos(a) + v * Math.sin(a);
      const pe = -u * Math.sin(a) + v * Math.cos(a);
      if (le > 0 && le < l && Math.abs(pe) <= b * (1 - le / l) + 0.2) pointe = Math.max(pointe, 1 - le / l + 0.01);
    }
    const anneau = E.anneau && f >= 1 && Math.abs(d - (R + 2 + f * 1.8)) < 0.6;
    const coeur = d < R;
    if (!(coeur || pointe || anneau)) return null;
    if (bruit(x + variante * 17, y + variante * 5) < effiloche) return null;
    if (anneau && !coeur && !pointe) return P.o;
    const chaud = Math.max(coeur ? 1 - (d / R) * 0.5 : 0, pointe);
    if (f === 0) return chaud > 0.3 ? P.W : P.Y;
    if (f === 1) return chaud > 0.62 ? P.W : chaud > 0.3 ? P.Y : P.o;
    if (f === 2) return d < R * 1.3 ? null : chaud > 0.55 ? P.Y : P.o;
    return d < R * 2 || pointe > 0.5 ? null : bruit(x, y + 3) < 0.35 ? P.f : P.r;
  };
};

// img.lame : l'arc du coup de couteau (pack PVFX Foundry, CC0), recoloré
export function creerRenduTirs(cfg, img = {}) {
  const cache = new Map();
  const garde = (cle, faire) => {
    let c = cache.get(cle);
    if (!c) cache.set(cle, (c = faire()));
    return c;
  };

  function spriteBalle(genre, a, crit, k = 0, teinte = null) {
    const B = BALLES[genre] ?? BALLES.pistolet;
    const i = indice(a);
    const T = genre === 'plasma' ? teintePlasma(teinte) : null; // (plasma : la couleur de l'arme)
    return garde(`b|${genre}|${i}|${crit ? 1 : 0}|${k}|${T?.couleur ?? ''}`, () => tourner(B.R, i * PAS, B.forme(crit ? CRIT : LAITON, k, T ?? undefined), crit ? '#ffe066' : (T?.contour ?? B.contour ?? NOIR)));
  }

  // Une balle du héros : son ombre (8 px plus bas, où elle touche les murs),
  // sa traînée (pas plus longue que le chemin fait), puis la balle
  // Bulle renvoyée au couteau (jeu/couteau.js) : elle est au héros, en vert
  const RENVOI = { couleur: '#3dff7f', coeur: '#e0ffea' };
  function balle(g, b, temps) {
    const genre = b.genre ?? (b.teinte ? 'plasma' : 'pistolet');
    if (genre === 'renvoi') {
      const n = Math.hypot(b.vx, b.vy) || 1;
      g.globalAlpha = 0.22;
      g.fillStyle = '#0a070d';
      g.fillRect(Math.round(b.x - 3), Math.round(b.y + 8), 6, 1);
      g.globalAlpha = 0.6;
      g.fillStyle = RENVOI.couleur;
      for (let k = 4; k < Math.min(14, (b.parcouru ?? 14) + 4); k += 2) g.fillRect(Math.round(b.x - (b.vx / n) * k), Math.round(b.y - (b.vy / n) * k), 1, 1);
      g.globalAlpha = 1;
      const im = spriteBulle(Math.max(3, Math.round(b.r ?? 5)), Math.floor(temps * 12) % 2, RENVOI);
      g.drawImage(im, Math.round(b.x - im.width / 2), Math.round(b.y - im.height / 2));
      return;
    }
    const n = Math.hypot(b.vx, b.vy) || 1;
    const cx = b.vx / n;
    const cy = b.vy / n;
    const x = Math.round(b.x);
    const y = Math.round(b.y);
    g.globalAlpha = 0.22;
    g.fillStyle = '#0a070d';
    g.fillRect(x - 1, y + 8, 3, 1);
    let T = TRAINEES[genre] ?? TRAINEES.pistolet;
    if (genre === 'plasma' && b.teinte) {
      const P = teintePlasma(b.teinte);
      T = { ...T, c: [P.coeur, P.eclat, P.couleur, P.bord] };
    }
    const L = Math.min(T.l, Math.floor(b.parcouru ?? T.l));
    const debut = genre === 'lourd' || genre === 'fusil' ? 3 : 2;
    for (let k = debut; k < L + debut; k++) {
      const u = (k - debut) / Math.max(1, L);
      g.globalAlpha = T.a * (1 - u * 0.85);
      g.fillStyle = T.c[Math.min(T.c.length - 1, Math.floor(u * T.c.length))];
      let px = Math.round(b.x - cx * k);
      let py = Math.round(b.y - cy * k);
      if (T.etincelles) {
        if (k % 2) continue;
        const s = Math.round(Math.sin(k * 1.7 + temps * 40) * 1.2);
        px += Math.round(-cy * s);
        py += Math.round(cx * s);
      }
      g.fillRect(px, py, 1, 1);
      if (T.larg > 1 && u < 0.7) g.fillRect(px + Math.round(-cy), py + Math.round(cx), 1, 1);
    }
    g.globalAlpha = 1;
    const B = BALLES[genre] ?? BALLES.pistolet;
    const im = spriteBalle(genre, b.angle ?? Math.atan2(b.vy, b.vx), b.crit, B.images ? Math.floor(temps * 16) % B.images : 0, b.teinte);
    // (balle chargée : deux fois plus grosse, en pixels doublés)
    const k = b.gros >= 1.5 ? 2 : 1;
    const o = (im.width / 2) * k;
    g.drawImage(im, Math.round(b.x - o), Math.round(b.y - o), im.width * k, im.height * k);
  }

  // L'éclair de bouche (e : { x, y, angle, t, genre, variante })
  function eclair(g, e) {
    const genre = ECLAIRS[e.genre] ? e.genre : 'pistolet';
    const E = ECLAIRS[genre];
    const f = Math.min(3, Math.floor((e.t / cfg.tirs.eclair) * 4));
    const i = indice(e.angle);
    const va = e.variante ?? 0;
    const P = E.P ?? FEU;
    const im = garde(`e|${genre}|${i}|${f}|${va}`, () => tourner(E.R, i * PAS, gerbe(E, f, va), f < 2 ? P.contour : null));
    const o = im.width / 2;
    g.drawImage(im, Math.round(e.x - o), Math.round(e.y - o));
  }

  // ---- Impacts ----
  // Bouffée : un disque clair en haut à gauche, plus sombre en bas à droite
  const bouffee = (r, clair, sombre) =>
    garde(`f|${r}|${clair}|${sombre}`, () =>
      tourner(Math.ceil(r) + 1, 0, (u, v) => {
        const d = Math.hypot(u, v);
        if (d > r) return null;
        return u + v > r * 0.5 ? sombre : clair;
      }),
    );
  const anneau = (r, couleur) => garde(`a|${r}|${couleur}`, () => tourner(Math.ceil(r) + 1, 0, (u, v) => (Math.abs(Math.hypot(u, v) - r) < 0.6 ? couleur : null)));
  // Étoile à 4 branches (et un X plus court)
  const etoile = (r, c1, c2) =>
    garde(`s|${r}|${c1}|${c2}`, () =>
      tourner(r + 1, 0, (u, v) => {
        const au = Math.abs(u);
        const av = Math.abs(v);
        if ((au < 0.6 && av <= r) || (av < 0.6 && au <= r)) return au + av < r * 0.5 ? c1 : c2;
        if (Math.abs(au - av) < 0.6 && au + av < r * 0.9) return c2;
        return null;
      }),
    );
  const poser = (g, im, x, y) => g.drawImage(im, Math.round(x - im.width / 2), Math.round(y - im.height / 2));

  function impact(g, i) {
    const D = cfg.tirs.impacts[i.genre];
    if (!D) return;
    const u = Math.min(1, i.t / D);
    const ca = Math.cos(i.angle);
    const sa = Math.sin(i.angle);
    switch (i.genre) {
      case 'mur':
      case 'fin': {
        const mur = i.genre === 'mur';
        if (mur && i.t < 0.035) poser(g, etoile(i.gros ? 5 : 3, '#ffffff', '#fff3b0'), i.x, i.y);
        // La poussière part vers le tireur, en trois bouffées qui gonflent
        const n = mur ? (i.petit ? 2 : 3) : 1;
        for (let k = 0; k < n; k++) {
          const a = i.angle + (k - (n - 1) / 2) * 0.7;
          const d = (mur ? 2 : 0) + u * (mur ? 7 : 3) * (1 + k * 0.25);
          const r = Math.round((1.5 + u * (mur ? 2.5 : 1.5) + (i.gros ? 1 : 0)) * 2) / 2;
          g.globalAlpha = (1 - u) * (mur ? 0.9 : 0.6);
          poser(g, bouffee(r, u < 0.4 ? '#f1eaf2' : '#d0c7d8', '#9a90a8'), i.x + Math.cos(a) * d, i.y + Math.sin(a) * d - u * 3);
        }
        g.globalAlpha = 1;
        break;
      }
      case 'chair': {
        const f = Math.floor(u * 3);
        const [c1, c2] = i.crit ? ['#ffffff', '#ffe066'] : ['#ffffff', '#ffd45e'];
        if (f === 0) poser(g, etoile(i.gros ? 5 : 4, c1, c2), i.x, i.y);
        else {
          g.fillStyle = f === 1 ? c2 : '#ff9a2e';
          const d = f === 1 ? 3 : 5;
          for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) g.fillRect(Math.round(i.x + dx * d), Math.round(i.y + dy * d), f === 1 ? 2 : 1, f === 1 ? 2 : 1);
        }
        break;
      }
      case 'fumee': {
        // Deux ou trois bouffées qui suivent le tir puis montent
        const n = i.gros ? 3 : 2;
        for (let k = 0; k < n; k++) {
          const d = 1 + u * (5 + k * 3);
          const r = Math.round((1 + u * (i.gros ? 3 : 2) + k * 0.5) * 2) / 2;
          g.globalAlpha = (1 - u) * 0.55;
          poser(g, bouffee(r, '#e4dcea', '#a89eb6'), i.x + ca * d + (k - 1) * u * 2, i.y + sa * d - u * (4 + k * 2));
        }
        g.globalAlpha = 1;
        break;
      }
      case 'souffle':
        g.globalAlpha = 1 - u;
        poser(g, anneau(Math.round(3 + u * 7), u < 0.3 ? '#ffffff' : '#ffd45e'), i.x + ca * 3, i.y + sa * 3);
        g.globalAlpha = 1;
        break;
      case 'plasma': {
        if (i.t < 0.05) poser(g, etoile(4, '#ffffff', '#bff6ff'), i.x, i.y);
        const r = Math.round(2 + u * 8);
        g.globalAlpha = 1 - u * 0.8;
        poser(g, anneau(r, u < 0.4 ? '#bff6ff' : '#2fa8d8'), i.x, i.y);
        g.fillStyle = '#7fe9ff';
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + u * 2;
          g.fillRect(Math.round(i.x + Math.cos(a) * (r + 2)), Math.round(i.y + Math.sin(a) * (r + 2)), 1, 1);
        }
        g.globalAlpha = 1;
        break;
      }
      case 'lame': {
        // La traînée en croissant, autour du héros (12 px derrière le point d'impact)
        const fs = Math.min(5, Math.floor(u * 6));
        const tr = trainee(fs, i.angle);
        g.drawImage(tr, Math.round(i.x - Math.cos(i.angle) * 12 - tr.width / 2), Math.round(i.y - Math.sin(i.angle) * 12 - tr.height / 2));
        const f = Math.min(LAME.n - 1, Math.floor(u * LAME.n));
        const im = imageLame(f, i.angle);
        if (im) g.drawImage(im, Math.round(i.x - im.width / 2), Math.round(i.y - im.height / 2));
        break;
      }
      case 'parade': {
        // Un éclat blanc, un anneau vert qui s'ouvre, quatre étincelles
        if (i.t < 0.06) poser(g, etoile(6, '#ffffff', '#d6ffe4'), i.x, i.y);
        const r = Math.round(3 + u * 11);
        g.globalAlpha = 1 - u;
        poser(g, anneau(r, u < 0.3 ? '#ffffff' : '#3dff7f'), i.x, i.y);
        g.fillStyle = '#d6ffe4';
        for (let k = 0; k < 4; k++) {
          const a = i.angle + (k - 1.5) * 0.5;
          g.fillRect(Math.round(i.x + Math.cos(a) * (r + 3)), Math.round(i.y + Math.sin(a) * (r + 3)), 2, 2);
        }
        g.globalAlpha = 1;
        break;
      }
      case 'bulle': {
        const C = cfg.bulles;
        const r = Math.round((i.r ?? 5) * 0.8 + u * 5);
        g.globalAlpha = 1 - u;
        poser(g, anneau(r, u < 0.35 ? C.coeur : C.couleur), i.x, i.y);
        g.fillStyle = C.couleur;
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2 + 0.6;
          g.fillRect(Math.round(i.x + Math.cos(a) * (r + 1 + u * 3)), Math.round(i.y + Math.sin(a) * (r + 1 + u * 3)), 2, 2);
        }
        g.globalAlpha = 1;
        break;
      }
    }
  }

  // ---- Le couteau ----
  // L'arc du coup : la planche (7 images de 48 × 40, tournées vers la droite,
  // pivot 22, 20) recolorée de bleu en acier blanc frangé de vert néon, puis tournée
  // pixel par pixel sur 32 angles (le milieu de l'image : le pivot)
  const LAME = { n: 7, l: 48, h: 40, pivot: [22, 20] };
  // (de l'acier blanc, une frange vert néon : il ressort sur tous les sols, le tapis vert du casino compris)
  const TEINTES_LAME = { '31,36,64': [61, 255, 127], '63,85,144': [154, 163, 181], '126,163,216': [216, 222, 232], '198,226,248': [255, 255, 255], '255,255,255': [255, 255, 255] };
  let pixelsLame = null;
  function imageLame(f, a) {
    const src = img.lame;
    if (!src) return null;
    if (!pixelsLame) {
      const c = document.createElement('canvas');
      c.width = src.width;
      c.height = src.height;
      const gc = c.getContext('2d', { willReadFrequently: true });
      gc.drawImage(src, 0, 0);
      pixelsLame = gc.getImageData(0, 0, c.width, c.height);
    }
    const i = indice(a);
    return garde(`l|${f}|${i}`, () => {
      const P = pixelsLame;
      const R = Math.ceil(Math.hypot(LAME.l, LAME.h) / 2) + 2;
      return tourner(R, i * PAS, (u, v) => {
        const sx = Math.floor(LAME.pivot[0] + u);
        const sy = Math.floor(LAME.pivot[1] - v); // (retournée : elle balaie dans le sens de la lame)
        if (sx < 0 || sy < 0 || sx >= LAME.l || sy >= LAME.h) return null;
        const k = (sy * P.width + f * LAME.l + sx) * 4;
        if (P.data[k + 3] < 128) return null;
        const t = TEINTES_LAME[`${P.data[k]},${P.data[k + 1]},${P.data[k + 2]}`];
        return t ? [...t, 255] : [P.data[k], P.data[k + 1], P.data[k + 2], 255];
      });
    });
  }
  // La traînée de lame (6 images) : un croissant blanc autour du héros, qui
  // suit la lame de -arc à +arc (la tête au bout, épaisse ; la queue qui la
  // rattrape, fine), frangé de vert, cerné de noir
  function trainee(f, a) {
    const K = cfg.couteau;
    const i = indice(a);
    return garde(`t|${f}|${i}`, () => {
      const u = (f + 0.5) / 6;
      const tete = -K.arc + 2 * K.arc * Math.min(1, u / 0.55);
      const queue = -K.arc + 2 * K.arc * Math.max(0, (u - 0.25) / 0.6);
      const R0 = K.portee * 0.62;
      const W = 3.2 * (u > 0.7 ? (1 - u) / 0.3 : 1);
      return tourner(Math.ceil(R0 + W) + 2, i * PAS, (x, y) => {
        const th = Math.atan2(y, x);
        if (th < queue || th > tete || tete - queue < 0.05) return null;
        const w = W * Math.pow((th - queue) / (tete - queue), 0.7);
        const d = Math.hypot(x, y) - R0;
        if (Math.abs(d) > w) return null;
        return d > w - 0.9 ? '#3dff7f' : Math.abs(d) < w * 0.45 ? '#ffffff' : '#d8dee8';
      }, '#0a070d');
    });
  }
  // Le couteau en main : manche noir, garde, lame d'acier au fil clair ; il
  // balaie l'arc pendant le début du coup (de -arc à +arc autour du viseur)
  const COUTEAU = (u, v) => {
    if (u < -1 || u > 11) return null;
    if (u < 3) return Math.abs(v) <= 1 ? (u > 0.8 && u < 1.6 ? '#4a4256' : '#2a2230') : null; // (le manche, une bague)
    if (u < 4) return Math.abs(v) <= 2 ? '#5e566a' : null; // (la garde)
    const w = 1.3 * (1 - Math.max(0, u - 8) / 3.2);
    if (v < -w - 0.2 || v > 1.3) return null;
    return v < -w + 0.8 ? '#ffffff' : v > 0.6 ? '#8a93a6' : '#d8dee8';
  };
  function couteauEnMain(g, x, y, C) {
    const K = cfg.couteau;
    const p = Math.min(1, C.t / (K.duree * 0.55));
    const e = 1 - (1 - p) ** 3;
    const a = C.angle - K.arc * 0.9 + e * 2 * K.arc * 0.9;
    const i = indice(a);
    const im = garde(`k|${i}`, () => tourner(12, i * PAS, COUTEAU, '#0a070d'));
    g.drawImage(im, Math.round(x + Math.cos(a) * 4 - im.width / 2), Math.round(y + Math.sin(a) * 4 - im.height / 2));
  }

  // ---- Les bulles des ennemis ----
  // Une bulle de rayon r (image k : le halo pulse) : halo, contour noir, corps
  // ombré (plus sombre en bas à droite), cœur clair, reflet blanc
  function spriteBulle(r, k, C = cfg.bulles) {
    return garde(`p|${r}|${k}|${C.couleur}`, () => {
      const [cr, cg, cb] = versRgb(C.couleur);
      const sombre = [cr * 0.62, cg * 0.62, cb * 0.62].map(Math.round);
      const halo = [cr, cg, cb, k ? 70 : 130];
      return tourner(r + 3, 0, (u, v) => {
        const d = Math.hypot(u, v);
        if (d > r + (k ? 2 : 2.6)) return null;
        if (d > r + 1) return halo;
        if (d > r) return NOIR;
        if (Math.hypot(u + r * 0.4, v + r * 0.42) < Math.max(0.8, r * 0.22)) return '#ffffff';
        if (d < r * 0.42) return C.coeur;
        if ((u * 0.6 + v * 0.8) / r > 0.3 && d > r * 0.55) return sombre;
        return C.couleur;
      });
    });
  }
  // (la pièce crachée par le Crapaud doré : une grosse bulle d'or, qui
  // palpite de plus en plus vite avant d'éclater)
  const PIECE = { couleur: '#f4d58d', coeur: '#fff6d8' };
  function bulle(g, p, temps) {
    const naissance = Math.min(1, (p.t ?? 1) / 0.08);
    const r = Math.max(2, Math.round(p.r * (0.5 + 0.5 * naissance)));
    const bientot = p.eclate && p.t > p.eclate.t - 0.35;
    const k = Math.floor(temps * (bientot ? 30 : 10) + (p.id ?? 0)) % 2;
    // Son ombre (8 px plus bas, où elle touche les murs)
    g.globalAlpha = 0.22;
    g.fillStyle = '#0a070d';
    g.fillRect(Math.round(p.x - r * 0.6), Math.round(p.y + 8), Math.max(2, Math.round(r * 1.2)), 1);
    g.globalAlpha = 1;
    const im = spriteBulle(r, k, p.piece ? PIECE : undefined);
    g.drawImage(im, Math.round(p.x - im.width / 2), Math.round(p.y - im.height / 2));
  }

  // Les douilles à part (jeu/particules.js douille, sorte) : la fléchette en
  // mousse retombée et la cartouche rouge du fusil à pompe ; elles tournent
  // en l'air, puis restent couchées
  const CARTOUCHE = {
    R: 4,
    forme: () => (u, v) => {
      if (u < -2.5 || u > 2.5 || Math.abs(v) > 1.1) return null;
      if (u < -1.3) return u < -2 ? '#a8761e' : '#f0c050'; // (le culot en laiton)
      return v < -0.3 ? '#ff7a7a' : '#c8323c';
    },
  };
  function douille(g, d) {
    const a = d.posee ? (d.sens ? 0.35 : Math.PI - 0.5) : d.t * 18;
    let im;
    if (d.sorte === 'cartouche') {
      const i = indice(a);
      im = garde(`c|${i}`, () => tourner(CARTOUCHE.R, i * PAS, CARTOUCHE.forme(), '#2a0a10'));
    } else im = spriteBalle('mousse', a, false);
    g.drawImage(im, Math.round(d.x - im.width / 2), Math.round(d.y - d.z - im.height / 2 - 1));
  }

  // Un trait de pixels de (x0, y0) à (x1, y1), épais de `ep`
  function trait(g, x0, y0, x1, y1, ep) {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0)));
    const o = Math.floor(ep / 2);
    for (let i = 0; i <= n; i++) g.fillRect(Math.round(x0 + ((x1 - x0) * i) / n) - o, Math.round(y0 + ((y1 - y0) * i) / n) - o, ep, ep);
  }

  // Ligne brisée d'éclair de (x0, y0) à (x1, y1) : un coude tous les ~6 px,
  // décalé d'au plus `z` px (`graine` : le même dessin pendant une image)
  function coudes(x0, y0, x1, y1, z, graine) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(2, Math.round(d / 6));
    const nx = -(y1 - y0) / (d || 1);
    const ny = (x1 - x0) / (d || 1);
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const h = Math.sin(graine * 12.9898 + i * 78.233) * 43758.5453;
      const s = i === 0 || i === n ? 0 : ((h - Math.floor(h)) * 2 - 1) * z;
      pts.push([x0 + (x1 - x0) * u + nx * s, y0 + (y1 - y0) * u + ny * s]);
    }
    return pts;
  }

  // Rayon instantané (Lance-rayon : jeu/monde.js) : un trait épais aux
  // couleurs de l'arme qui s'amincit et s'efface (r : { pts, t, teinte }, duree)
  function rayon(g, r, duree) {
    const P = teintePlasma(r.teinte);
    const u = r.t / duree;
    const couches = [
      [P.contour, 5, 0.5],
      [P.couleur, 3, 0.95],
      [P.coeur, 1, 1],
    ];
    for (const [c, ep0, a] of couches) {
      const ep = Math.max(1, Math.round(ep0 * (1 - u)));
      g.globalAlpha = a * (1 - u * u);
      g.fillStyle = c;
      for (let k = 1; k < r.pts.length; k++) trait(g, ...r.pts[k - 1], ...r.pts[k], ep);
    }
    g.globalAlpha = 1;
  }

  // Arcs entre les balles de l'Ioniseur (b.lien : l'id de la précédente) :
  // un éclair cerné de sombre, à la couleur de l'arme, au cœur blanc qui
  // crépite ; il change de forme 20 fois par seconde
  function arcs(g, balles, temps) {
    if (!balles.some((b) => b.lien)) return;
    const parId = new Map(balles.map((b) => [b.id, b]));
    const graine = Math.floor(temps * 20);
    for (const b of balles) {
      const o = b.lien && parId.get(b.lien);
      if (!o || Math.hypot(o.x - b.x, o.y - b.y) > (b.ions?.portee ?? 70)) continue;
      const P = teintePlasma(b.teinte);
      const pts = coudes(b.x, b.y, o.x, o.y, 3, graine + b.id);
      for (const [c, ep, a] of [[P.contour, 3, 0.75], [P.couleur, 1, 1]]) {
        g.globalAlpha = a;
        g.fillStyle = c;
        for (let k = 1; k < pts.length; k++) trait(g, ...pts[k - 1], ...pts[k], ep);
      }
      g.globalAlpha = 1;
      g.fillStyle = P.coeur;
      for (let k = 1; k < pts.length; k++) if ((k + graine) % 3 === 0) trait(g, ...pts[k - 1], ...pts[k], 1);
    }
  }

  return { balle, eclair, impact, bulle, douille, couteauEnMain, imageBulle: spriteBulle, rayon, arcs };
}
