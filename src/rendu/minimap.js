// Minimap de l'étage (jeu/etage.js), en haut à droite : les salles visitées,
// celles qu'on devine derrière leurs portes (ou tout l'étage si le dé l'a
// révélé), la salle actuelle qui clignote, et les salles spéciales repérées
// (boss en violet, trésor en rose, salle dorée en or). Une salle visitée
// montre sa forme en miniature.

const CASE = [11, 8];
const ECART = 3;
const COULEURS = { boss: '#b48ee0', tresor: '#ff7aa2', or: '#f4d58d', depart: '#f1e6cf' };

export function dessinerMinimap(ctx, m, L, y0, temps) {
  const E = m.etage;
  const salles = [...E.salles.values()];
  const visitee = (s) => s.visitee;
  // Connues : visitées, voisines d'une visitée, ou tout si révélé
  const connues = new Set();
  for (const s of salles) {
    if (E.revele || visitee(s)) connues.add(s.cle);
    if (visitee(s)) for (const k of Object.values(s.portes)) if (k) connues.add(k);
  }
  const liste = salles.filter((s) => connues.has(s.cle));
  if (!liste.length) return;
  const xs = liste.map((s) => s.x);
  const ys = liste.map((s) => s.y);
  const [x0, x1, ya, yb] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const pas = [CASE[0] + ECART, CASE[1] + ECART];
  const l = (x1 - x0 + 1) * pas[0] - ECART;
  const h = (yb - ya + 1) * pas[1] - ECART;
  const ox = L - 8 - l;
  const oy = y0;
  const pos = (s) => [ox + (s.x - x0) * pas[0], oy + (s.y - ya) * pas[1]];

  ctx.fillStyle = 'rgba(10, 7, 13, 0.6)';
  ctx.fillRect(ox - 3, oy - 3, l + 6, h + 6);
  // Couloirs
  ctx.fillStyle = '#5b4f66';
  for (const s of liste) {
    const [x, y] = pos(s);
    if (s.portes.droite && connues.has(s.portes.droite)) ctx.fillRect(x + CASE[0], y + Math.floor(CASE[1] / 2) - 1, ECART, 2);
    if (s.portes.bas && connues.has(s.portes.bas)) ctx.fillRect(x + Math.floor(CASE[0] / 2) - 1, y + CASE[1], 2, ECART);
  }
  // Salles
  for (const s of liste) {
    const [x, y] = pos(s);
    const ici = s.cle === E.cle;
    ctx.fillStyle = '#0a070d';
    ctx.fillRect(x, y, CASE[0], CASE[1]);
    ctx.fillStyle = ici ? (Math.floor(temps * 3) % 2 ? '#ffffff' : '#f1e6cf') : visitee(s) ? '#8d8299' : '#2b2433';
    ctx.fillRect(x + 1, y + 1, CASE[0] - 2, CASE[1] - 2);
    // Forme de la salle (une fois visitée) : ses murs en miniature
    const Mq = s.masque;
    if (Mq && Mq.forme !== 'carre' && (visitee(s) || ici)) {
      ctx.fillStyle = '#0a070d';
      const l = CASE[0] - 2;
      const h = CASE[1] - 2;
      for (let iy = 0; iy < h; iy++)
        for (let ix = 0; ix < l; ix++) {
          const c = Math.floor(((ix + 0.5) / l) * Mq.nx);
          const r = Math.floor(((iy + 0.5) / h) * Mq.ny);
          if (Mq.sol[r * Mq.nx + c] !== 1) ctx.fillRect(x + 1 + ix, y + 1 + iy, 1, 1);
        }
    }
    // Salle spéciale repérée
    const vue = visitee(s) || E.revele || s.type === 'boss' || s.type === 'or';
    const c = vue && COULEURS[s.type];
    if (c && !ici) {
      ctx.fillStyle = c;
      ctx.fillRect(x + 3, y + 2, CASE[0] - 6, CASE[1] - 4);
    }
    if (!visitee(s) && !ici) {
      ctx.fillStyle = '#5b4f66';
      ctx.fillRect(x, y, CASE[0], 1);
      ctx.fillRect(x, y + CASE[1] - 1, CASE[0], 1);
      ctx.fillRect(x, y, 1, CASE[1]);
      ctx.fillRect(x + CASE[0] - 1, y, 1, CASE[1]);
    }
  }
}
