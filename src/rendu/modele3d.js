// Petit moteur 3D des objets posés dans le monde (cartons, herbes, soins…) :
// chaque modèle est dessiné pixel par pixel dans une petite toile, ses faces
// texturées (environ un texel par pixel du jeu, 16 px par bloc), vues de
// trois quarts comme le reste du monde, ombrées selon leur orientation, avec
// une profondeur par pixel, puis cernées d'un pixel sombre comme les sprites.
// Les images sont gardées par pose (lacet, écrasement…) : un objet immobile
// ne coûte rien. Modèles : scripts/extraire-cartons.py, extraire-soins-re.py.

const S = 16; // pixels par bloc
const ELEV = 0.84; // la caméra regarde le sol sous ~48°
const SOL = Math.sin(ELEV); // profondeur au sol → hauteur à l'écran
const HAUT = Math.cos(ELEV); // hauteur → hauteur à l'écran
const NOIR = [10, 7, 13];
// Lumière (du haut, un peu de gauche et de devant)
const LUM = (() => {
  const l = [-0.45, 0.8, 0.4];
  const n = Math.hypot(...l);
  return l.map((v) => v / n);
})();

// Vers la caméra (pour les reflets du métal)
const VUE = (() => {
  const n = Math.hypot(SOL, HAUT);
  return [0, SOL / n, HAUT / n];
})();
// Le métal (opts.metal : la rampe de ses couleurs, de l'ombre au reflet) :
// la texture ne garde qu'un peu de relief, l'éclairage de chaque face est
// bien plus contrasté (une face tournée vers la lumière brille, une autre
// plonge dans l'ombre), avec un reflet spéculaire, des bandes de reflet
// penchées qui glissent quand l'objet tourne (leur décalage suit
// l'orientation de la face), et des arêtes vives : le bord haut de chaque
// face et le haut de la silhouette prennent la couleur la plus claire. Le
// tout posé sur les marches de la rampe, sans dégradé : un or de pixel art.
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

// Un moteur par texture. image(faces, cle, pose) → { image, ox, oy }
// opts.metal : [couleurs hex, de la plus sombre à la plus claire] (voir plus haut)
export function creerModele3D(texture, opts = {}) {
  const METAL = opts.metal ? opts.metal.map(hexRgb) : null;
  // Pixels de la texture
  const tc = document.createElement('canvas');
  tc.width = texture.width;
  tc.height = texture.height;
  const tg = tc.getContext('2d', { willReadFrequently: true });
  tg.drawImage(texture, 0, 0);
  const TX = tg.getImageData(0, 0, tc.width, tc.height).data;
  const TW = tc.width;
  const TH = tc.height;

  const cache = new Map();

  // faces : polygones de sommets [x, y, z, u, v] (blocs) ; une face peut
  // porter `cel` = [u0, v0, du, dv] : sa texture est cette case d'un atlas,
  // et ses UV (qui peuvent dépasser 0-1) s'y replient (rendu/ruine.js) ;
  // cle : nom du modèle
  // pour le cache ; pose : { lacet, ecrase (hauteur ×), etire (largeur ×),
  // penche (rad, roulis autour de la base), echelle (taille ×), flash (0 à 1 :
  // vire au blanc), contour (false : pas de contour sombre) }
  // Rend { image, ox, oy } : où tombe le milieu de la base dans l'image
  function image(faces, cleModele, pose) {
    const P = { lacet: 0, ecrase: 1, etire: 1, penche: 0, echelle: 1, flash: 0, contour: true, ...pose };
    const cle = `${cleModele}|${Math.round(P.lacet * 60)}|${Math.round(P.ecrase * 30)}|${Math.round(P.etire * 30)}|${Math.round(P.penche * 60)}|${Math.round(P.echelle * 40)}|${P.flash > 0.5 ? 1 : 0}|${P.contour ? 1 : 0}`;
    const deja = cache.get(cle);
    if (deja) return deja;
    if (cache.size > 400) cache.clear();
    const r = rendre(faces, P);
    cache.set(cle, r);
    return r;
  }

  function rendre(faces, P) {
    const ca = Math.cos(P.lacet);
    const sa = Math.sin(P.lacet);
    const cp = Math.cos(P.penche);
    const sp = Math.sin(P.penche);
    // Sommet du modèle → [x écran, y écran, profondeur, X, Y, Z (monde tourné)]
    const tourner = ([x, y, z]) => {
      x *= P.etire * P.echelle;
      z *= P.etire * P.echelle;
      y *= P.ecrase * P.echelle;
      // roulis autour de l'axe z, pivot au sol
      const x1 = x * cp - y * sp;
      const y1 = x * sp + y * cp;
      // lacet autour de la verticale
      return [x1 * ca + z * sa, y1, -x1 * sa + z * ca];
    };
    const tris = [];
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const f of faces) {
      const v = f.map((s) => {
        const [X, Y, Z] = tourner(s);
        const sx = X * S;
        const sy = (Z * SOL - Y * HAUT) * S;
        x0 = Math.min(x0, sx);
        x1 = Math.max(x1, sx);
        y0 = Math.min(y0, sy);
        y1 = Math.max(y1, sy);
        return { sx, sy, d: Z * HAUT + Y * SOL, X, Y, Z, u: s[3], v: s[4] };
      });
      // Normale de la face (vers la caméra), pour l'ombrer
      const a = v[0];
      const b = v[1];
      const c = v[2];
      let nx = (b.Y - a.Y) * (c.Z - a.Z) - (b.Z - a.Z) * (c.Y - a.Y);
      let ny = (b.Z - a.Z) * (c.X - a.X) - (b.X - a.X) * (c.Z - a.Z);
      let nz = (b.X - a.X) * (c.Y - a.Y) - (b.Y - a.Y) * (c.X - a.X);
      const nn = Math.hypot(nx, ny, nz) || 1;
      nx /= nn;
      ny /= nn;
      nz /= nn;
      if (nz * HAUT + ny * SOL < 0) {
        nx = -nx;
        ny = -ny;
        nz = -nz;
      }
      const lam = Math.max(0, nx * LUM[0] + ny * LUM[1] + nz * LUM[2]);
      let ombre = 0.6 + 0.4 * lam;
      let phase = 0;
      if (METAL) {
        // (demi-vecteur lumière / caméra : le reflet spéculaire)
        const hx = LUM[0] + VUE[0];
        const hy = LUM[1] + VUE[1];
        const hz = LUM[2] + VUE[2];
        const hn = Math.hypot(hx, hy, hz);
        const spec = Math.pow(Math.max(0, (nx * hx + ny * hy + nz * hz) / hn), 6);
        ombre = 0.22 + 0.62 * lam + 0.55 * spec;
        phase = nx * 2.3 + nz * 1.7 + ny * 0.6;
      }
      for (let k = 1; k < v.length - 1; k++) tris.push([v[0], v[k], v[k + 1], ombre, f.cel, phase]);
    }
    const ox = Math.ceil(-x0) + 2;
    const oy = Math.ceil(-y0) + 2;
    const L = Math.ceil(x1 - x0) + 5;
    const H = Math.ceil(y1 - y0) + 5;
    const c = document.createElement('canvas');
    c.width = L;
    c.height = H;
    const g = c.getContext('2d');
    const im = g.createImageData(L, H);
    const D = im.data;
    const Z = new Float32Array(L * H).fill(-Infinity);
    for (const [a, b, e, ombre, cel, phase] of tris) {
      const ax = a.sx + ox;
      const ay = a.sy + oy;
      const bx = b.sx + ox;
      const by = b.sy + oy;
      const ex = e.sx + ox;
      const ey = e.sy + oy;
      const den = (by - ey) * (ax - ex) + (ex - bx) * (ay - ey);
      if (Math.abs(den) < 1e-6) continue;
      const xa = Math.max(0, Math.floor(Math.min(ax, bx, ex)));
      const xb = Math.min(L - 1, Math.ceil(Math.max(ax, bx, ex)));
      const ya = Math.max(0, Math.floor(Math.min(ay, by, ey)));
      const yb = Math.min(H - 1, Math.ceil(Math.max(ay, by, ey)));
      for (let y = ya; y <= yb; y++)
        for (let x = xa; x <= xb; x++) {
          const px = x + 0.5;
          const py = y + 0.5;
          const wa = ((by - ey) * (px - ex) + (ex - bx) * (py - ey)) / den;
          const wb = ((ey - ay) * (px - ex) + (ax - ex) * (py - ey)) / den;
          const we = 1 - wa - wb;
          if (wa < -1e-4 || wb < -1e-4 || we < -1e-4) continue;
          const d = wa * a.d + wb * b.d + we * e.d;
          const i = y * L + x;
          if (d <= Z[i]) continue;
          let u = wa * a.u + wb * b.u + we * e.u;
          let v = wa * a.v + wb * b.v + we * e.v;
          if (cel) {
            u = cel[0] + (u - Math.floor(u)) * cel[2];
            v = cel[1] + (v - Math.floor(v)) * cel[3];
          }
          const t = (Math.min(TH - 1, Math.max(0, Math.floor(v * TH))) * TW + Math.min(TW - 1, Math.max(0, Math.floor(u * TW)))) * 4;
          if (TX[t + 3] < 128) continue;
          Z[i] = d;
          const f = P.flash > 0.5 ? 0.75 : 0;
          if (METAL) {
            // Relief de la texture (atténué), éclairage de la face, bandes de reflet
            const lt = (0.3 * TX[t] + 0.59 * TX[t + 1] + 0.11 * TX[t + 2]) / 255;
            let val = ombre * (0.78 + 0.45 * (lt - 0.5));
            const b = (((x * 0.55 + y) / 30 + phase) % 1 + 1) % 1;
            if (b < 0.09) val += 0.4;
            else if (b < 0.12) val += 0.16;
            else if (b > 0.5 && b < 0.68) val -= 0.1;
            const n = METAL.length;
            const c = METAL[Math.max(0, Math.min(n - 1, Math.floor(val * n)))];
            D[i * 4] = c[0] * (1 - f) + 255 * f;
            D[i * 4 + 1] = c[1] * (1 - f) + 255 * f;
            D[i * 4 + 2] = c[2] * (1 - f) + 255 * f;
            D[i * 4 + 3] = 255;
            continue;
          }
          const k = ombre;
          D[i * 4] = Math.min(255, TX[t] * k * (1 - f) + 255 * f);
          D[i * 4 + 1] = Math.min(255, TX[t + 1] * k * (1 - f) + 255 * f);
          D[i * 4 + 2] = Math.min(255, TX[t + 2] * k * (1 - f) + 255 * f);
          D[i * 4 + 3] = 255;
        }
    }
    // Arêtes : un pixel plus sombre là où la profondeur saute (contour intérieur)
    for (let y = 1; y < H; y++)
      for (let x = 1; x < L; x++) {
        const i = y * L + x;
        if (!D[i * 4 + 3]) continue;
        const dh = Z[i - L];
        const arete = D[(i - L) * 4 + 3] && Z[i] - dh > 0.35;
        if (METAL) {
          // (métal : l'arête et le haut de la silhouette brillent)
          if (arete || !D[(i - L) * 4 + 3]) for (let k = 0; k < 3; k++) D[i * 4 + k] = METAL[METAL.length - 1][k];
        } else if (arete) for (let k = 0; k < 3; k++) D[i * 4 + k] *= 0.78;
      }
    // Contour sombre tout autour
    if (!P.contour) {
      g.putImageData(im, 0, 0);
      return { image: c, ox, oy };
    }
    const plein = (x, y) => x >= 0 && y >= 0 && x < L && y < H && D[(y * L + x) * 4 + 3] === 255;
    const bord = [];
    for (let y = 0; y < H; y++)
      for (let x = 0; x < L; x++) if (!plein(x, y) && (plein(x - 1, y) || plein(x + 1, y) || plein(x, y - 1) || plein(x, y + 1))) bord.push(y * L + x);
    for (const i of bord) {
      D[i * 4] = NOIR[0];
      D[i * 4 + 1] = NOIR[1];
      D[i * 4 + 2] = NOIR[2];
      D[i * 4 + 3] = 254;
    }
    g.putImageData(im, 0, 0);
    return { image: c, ox, oy };
  }

  return { image };
}
