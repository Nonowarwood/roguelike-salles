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

// Un moteur par texture. image(faces, cle, pose) → { image, ox, oy }
export function creerModele3D(texture) {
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
      const ombre = 0.6 + 0.4 * Math.max(0, nx * LUM[0] + ny * LUM[1] + nz * LUM[2]);
      for (let k = 1; k < v.length - 1; k++) tris.push([v[0], v[k], v[k + 1], ombre, f.cel]);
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
    for (const [a, b, e, ombre, cel] of tris) {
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
          const k = ombre;
          const f = P.flash > 0.5 ? 0.75 : 0;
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
        if (D[(i - L) * 4 + 3] && Z[i] - dh > 0.35) for (let k = 0; k < 3; k++) D[i * 4 + k] *= 0.78;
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
