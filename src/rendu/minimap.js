// Minimap de l'étage (jeu/etage.js), en haut à droite : les salles visitées,
// celles qu'on devine derrière leurs portes (ou tout l'étage si le dé l'a
// révélé), la salle actuelle qui clignote, et les salles spéciales repérées
// (boss en violet, trésor en rose, salle dorée en or). Une salle visitée
// montre sa forme en miniature.
//
// Chaque module de la grille de l'étage (CONFIG.salle.module) est une case de
// CASE px ; une salle couvre les siennes d'un seul tenant (les écarts entre
// ses modules aussi), et un couloir passe l'écart à chaque porte.

const CASE = [8, 6];
const ECART = 2;
const PAS = [CASE[0] + ECART, CASE[1] + ECART];
const NOIR = '#0a070d';
const COULEURS = { boss: '#b48ee0', tresor: '#ff7aa2', or: '#f4d58d', depart: '#f1e6cf', croupier: '#3dbb5a' };

// Image d'une salle (gardée tant que son état ne change pas)
const caches = new WeakMap();
function imageSalle(E, s, fond, bord, couleur, forme) {
  let cache = caches.get(E);
  if (!cache) caches.set(E, (cache = new Map()));
  const cle = `${s.cle}|${fond}|${bord}|${couleur}|${forme}`;
  let c = cache.get(cle);
  if (c) return c;
  const l = s.l ?? 1;
  const h = s.h ?? 1;
  const w = l * PAS[0] - ECART;
  const ht = h * PAS[1] - ECART;
  c = document.createElement('canvas');
  c.width = w;
  c.height = ht;
  const g = c.getContext('2d');
  const q = s.manque;
  const dans = (dx, dy) => dx >= 0 && dy >= 0 && dx < l && dy < h && !(q && q[0] === dx && q[1] === dy);
  // (un pixel d'écart entre deux modules est à la salle si les deux le sont)
  const ici = (ix, iy) => {
    if (ix < 0 || iy < 0 || ix >= w || iy >= ht) return false;
    const mx = Math.floor(ix / PAS[0]);
    const my = Math.floor(iy / PAS[1]);
    const ex = ix % PAS[0] >= CASE[0];
    const ey = iy % PAS[1] >= CASE[1];
    for (const a of ex ? [0, 1] : [0]) for (const b of ey ? [0, 1] : [0]) if (!dans(mx + a, my + b)) return false;
    return true;
  };
  const M = s.masque;
  for (let iy = 0; iy < ht; iy++)
    for (let ix = 0; ix < w; ix++) {
      if (!ici(ix, iy)) continue;
      let col = fond;
      if (!ici(ix - 1, iy) || !ici(ix + 1, iy) || !ici(ix, iy - 1) || !ici(ix, iy + 1)) col = bord;
      else if (couleur && ici(ix - 2, iy) && ici(ix + 2, iy) && ici(ix, iy - 2) && ici(ix, iy + 2)) col = couleur;
      else if (forme && M) {
        // Forme de la salle : ses murs en miniature
        const cc = Math.min(M.nx - 1, Math.floor(((ix + 0.5) / w) * M.nx));
        const r = Math.min(M.ny - 1, Math.floor(((iy + 0.5) / ht) * M.ny));
        if (M.sol[r * M.nx + cc] === 0) col = NOIR;
      }
      g.fillStyle = col;
      g.fillRect(ix, iy, 1, 1);
    }
  cache.set(cle, c);
  return c;
}

export function dessinerMinimap(ctx, m, L, y0, temps) {
  const E = m.etage;
  const salles = [...E.salles.values()];
  const portes = (s) => (Array.isArray(s.portes) ? s.portes : []);
  // Connues : visitées, voisines d'une visitée, ou tout si révélé
  const connues = new Set();
  for (const s of salles) {
    if (E.revele || s.visitee) connues.add(s.cle);
    if (s.visitee) for (const p of portes(s)) connues.add(p.vers);
  }
  const liste = salles.filter((s) => connues.has(s.cle));
  if (!liste.length) return;
  const x0 = Math.min(...liste.map((s) => s.x));
  const x1 = Math.max(...liste.map((s) => s.x + (s.l ?? 1) - 1));
  const ya = Math.min(...liste.map((s) => s.y));
  const yb = Math.max(...liste.map((s) => s.y + (s.h ?? 1) - 1));
  const l = (x1 - x0 + 1) * PAS[0] - ECART;
  const h = (yb - ya + 1) * PAS[1] - ECART;
  const ox = L - 8 - l;
  const oy = y0;
  const pos = (x, y) => [ox + (x - x0) * PAS[0], oy + (y - ya) * PAS[1]];

  ctx.fillStyle = 'rgba(10, 7, 13, 0.6)';
  ctx.fillRect(ox - 3, oy - 3, l + 6, h + 6);
  // Couloirs : à chaque porte, à travers l'écart
  ctx.fillStyle = '#5b4f66';
  for (const s of liste)
    for (const p of portes(s)) {
      if (!connues.has(p.vers) || !p.module) continue;
      const [x, y] = pos(...p.module);
      const mx = x + Math.floor(CASE[0] / 2) - 1;
      const my = y + Math.floor(CASE[1] / 2) - 1;
      if (p.cote === 'droite') ctx.fillRect(x + CASE[0], my, ECART, 2);
      else if (p.cote === 'gauche') ctx.fillRect(x - ECART, my, ECART, 2);
      else if (p.cote === 'bas') ctx.fillRect(mx, y + CASE[1], 2, ECART);
      else ctx.fillRect(mx, y - ECART, 2, ECART);
    }
  // Salles
  for (const s of liste) {
    const ici = s.cle === E.cle;
    const vue = s.visitee || E.revele || s.type === 'boss' || s.type === 'or';
    const fond = ici ? (Math.floor(temps * 3) % 2 ? '#ffffff' : '#f1e6cf') : s.visitee ? '#8d8299' : '#2b2433';
    const bord = s.visitee || ici ? NOIR : '#5b4f66';
    const couleur = (vue && !ici && COULEURS[s.type]) || '';
    const forme = !!(s.masque && s.masque.forme !== 'carre' && (s.visitee || ici));
    const [x, y] = pos(s.x, s.y);
    ctx.drawImage(imageSalle(E, s, fond, bord, couleur, forme), x, y);
  }
}
