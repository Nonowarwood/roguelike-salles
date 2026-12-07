// La carte de l'étage en grand (touche CARTE, main.js), pour le voyage
// rapide (jeu/etage.js, peutVoyager) : les salles connues (comme la
// minimap : visitées, voisines d'une visitée, ou tout si le dé l'a révélé),
// chacune avec sa forme, ses portes, et le nom des salles spéciales. La
// salle sous la souris s'allume en vert si on peut s'y téléporter.
//
// dessinerCarte rend la salle survolée (sa clé) ou null.

import { texteNet } from './texte.js';
import { peutVoyager, TITRES } from '../jeu/etage.js';

const NOIR = '#0a070d';
const ECART = 6;
const COULEURS = { boss: '#b48ee0', tresor: '#ff7aa2', or: '#f4d58d', depart: '#f1e6cf', coffre: '#c9d1d9', repos: '#3dff7f', defi: '#ffb347', chef: '#ff4d5e' };

export function dessinerCarte(ctx, m, L, H, souris, vert) {
  const E = m.etage;
  const cfg = m.cfg;
  const [MX, MY] = cfg.salle.module;
  const t = (txt, c) => texteNet(txt, c, NOIR, 'hud');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 0.82;
  ctx.fillStyle = NOIR;
  ctx.fillRect(0, 0, L, H);
  ctx.globalAlpha = 1;
  const titre = t(`CARTE  ETAGE ${E.numero}`, vert);
  ctx.drawImage(titre, Math.round(L / 2 - titre.width / 2), 10);

  const salles = [...E.salles.values()];
  const connues = new Set();
  for (const s of salles) {
    if (E.revele || s.visitee) connues.add(s.cle);
    if (s.visitee) for (const p of s.portes ?? []) connues.add(p.vers);
  }
  const liste = salles.filter((s) => connues.has(s.cle) && s.x != null);
  if (!liste.length) return null;
  const x0 = Math.min(...liste.map((s) => s.x));
  const x1 = Math.max(...liste.map((s) => s.x + (s.l ?? 1) - 1));
  const y0 = Math.min(...liste.map((s) => s.y));
  const y1 = Math.max(...liste.map((s) => s.y + (s.h ?? 1) - 1));
  const nl = x1 - x0 + 1;
  const nh = y1 - y0 + 1;
  // px par case de la salle : la carte tient dans l'écran (titre et aide compris)
  const k = Math.max(1, Math.min(3, Math.floor((L - 30) / (nl * MX + (nl - 1) * ECART / 2)), Math.floor((H - 70) / (nh * MY + (nh - 1) * ECART / 2))));
  const pas = [MX * k + ECART, MY * k + ECART];
  const larg = nl * pas[0] - ECART;
  const haut = nh * pas[1] - ECART;
  const ox = Math.round(L / 2 - larg / 2);
  const oy = Math.round(28 + (H - 62 - haut) / 2);
  const pos = (x, y) => [ox + (x - x0) * pas[0], oy + (y - y0) * pas[1]];

  // Couloirs : à chaque porte, à travers l'écart
  ctx.fillStyle = '#5b4f66';
  for (const s of liste)
    for (const p of s.portes ?? []) {
      if (!connues.has(p.vers) || !p.module) continue;
      const [x, y] = pos(...p.module);
      const mx = x + Math.floor((MX * k) / 2) - 1;
      const my = y + Math.floor((MY * k) / 2) - 1;
      if (p.cote === 'droite') ctx.fillRect(x + MX * k, my, ECART, 3);
      else if (p.cote === 'gauche') ctx.fillRect(x - ECART, my, ECART, 3);
      else if (p.cote === 'bas') ctx.fillRect(mx, y + MY * k, 3, ECART);
      else ctx.fillRect(mx, y - ECART, 3, ECART);
    }

  // Salles
  let survol = null;
  for (const s of liste) {
    const [x, y] = pos(s.x, s.y);
    const ici = s.cle === E.cle;
    const vue = s.visitee || ici;
    const M = s.masque;
    const l = s.l ?? 1;
    const hm = s.h ?? 1;
    // Ses modules (un L en a un de moins : `manque`), et le morceau de carte
    // qu'elle couvre : chaque module, les écarts entre deux de ses modules
    // voisins, et le coin entre quatre (rectangles [x, y, l, h])
    const q = s.manque;
    const a = (i, j) => i >= 0 && j >= 0 && i < l && j < hm && !(q && q[0] === i && q[1] === j);
    const mk = [MX * k, MY * k];
    const zone = [];
    for (let j = 0; j < hm; j++)
      for (let i = 0; i < l; i++) {
        if (!a(i, j)) continue;
        const mx = x + i * pas[0];
        const my = y + j * pas[1];
        zone.push([mx, my, mk[0], mk[1]]);
        if (a(i + 1, j)) zone.push([mx + mk[0], my, ECART, mk[1]]);
        if (a(i, j + 1)) zone.push([mx, my + mk[1], mk[0], ECART]);
        if (a(i + 1, j) && a(i, j + 1) && a(i + 1, j + 1)) zone.push([mx + mk[0], my + mk[1], ECART, ECART]);
      }
    const ok = peutVoyager(m, s.cle);
    const dessus = !!souris && zone.some(([zx, zy, zl, zh]) => souris.x >= zx && souris.x < zx + zl && souris.y >= zy && souris.y < zy + zh);
    if (dessus) survol = s.cle;
    // Cadre : vert si on peut y aller (et sous la souris), blanc qui clignote
    // pour la salle actuelle ; il suit la forme (chaque morceau élargi d'un
    // pixel, sous le sol)
    const couleurType = (vue || E.revele || s.type === 'boss' || s.type === 'or') && COULEURS[s.type];
    const bord = ici ? (Math.floor(m.temps * 3) % 2 ? '#ffffff' : '#f1e6cf') : dessus && ok ? vert : couleurType || (vue ? '#8d8299' : '#3b3446');
    ctx.fillStyle = bord;
    for (const [zx, zy, zl, zh] of zone) ctx.fillRect(zx - 1, zy - 1, zl + 2, zh + 2);
    // Le sol (sa forme, case par case), ou une salle inconnue toute sombre
    const nx = l * MX;
    const ny = hm * MY;
    // (les modules sont espacés de ECART : une case (c, r) tombe dans son module)
    const px = (c) => x + c * k + Math.floor(c / MX) * ECART;
    const py = (r) => y + r * k + Math.floor(r / MY) * ECART;
    for (let r = 0; r < ny; r++)
      for (let c = 0; c < nx; c++) {
        const i = Math.floor(c / MX);
        const j = Math.floor(r / MY);
        if (!a(i, j)) continue;
        const v = M ? M.sol[r * M.nx + c] : 1;
        ctx.fillStyle = v === 0 ? '#16121c' : vue ? (s.videe ? '#4a4256' : '#5a3a46') : '#241f2c';
        // (la dernière case d'un module déborde sur l'écart, si le module voisin est à la salle)
        const dx = c % MX === MX - 1 && a(i + 1, j) ? ECART : 0;
        const dy = r % MY === MY - 1 && a(i, j + 1) ? ECART : 0;
        ctx.fillRect(px(c), py(r), k + dx, k);
        if (dy) ctx.fillRect(px(c), py(r), k, k + dy);
        if (dx && dy && a(i + 1, j + 1)) ctx.fillRect(px(c), py(r), k + dx, k + dy);
      }
    if (dessus && ok) {
      ctx.globalAlpha = 0.18 + 0.1 * Math.sin(m.temps * 8);
      ctx.fillStyle = vert;
      for (const [zx, zy, zl, zh] of zone) ctx.fillRect(zx, zy, zl, zh);
      ctx.globalAlpha = 1;
    }
    // Le milieu de ce qu'elle couvre (dans un L : vers son coin, pas dans le vide)
    const mods = zone.filter(([, , zl, zh]) => zl === mk[0] && zh === mk[1]);
    const w = Math.round(mods.reduce((n, z) => n + z[0] + mk[0] / 2, 0) / mods.length - x) * 2;
    const h = Math.round(mods.reduce((n, z) => n + z[1] + mk[1] / 2, 0) / mods.length - y) * 2;
    // Nom des salles spéciales (repérées)
    const nom = couleurType && s.type !== 'combat' ? TITRES(cfg, s)[s.type] : !vue ? '?' : null;
    if (nom) {
      let n = t(nom, couleurType || '#5b4f66');
      if (n.width > w - 2) n = t(nom.split(' ').sort((u, v) => v.length - u.length)[0].slice(0, Math.max(1, Math.floor(w / 6))), couleurType || '#5b4f66'); // (le mot le plus long : DORÉE, GÉANT…)
      ctx.drawImage(n, Math.round(x + w / 2 - n.width / 2), Math.round(y + h / 2 - n.height / 2));
    }
    // Les héros dans la salle actuelle
    if (ici) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(x + w / 2) - 1, Math.round(y + h / 2) + 6, 3, 3);
    }
  }

  // Aide en bas : ce que fait le clic ici
  let aide;
  if (survol && peutVoyager(m, survol)) aide = t('CLIC : SE TELEPORTER', vert);
  else if (survol === E.cle) aide = t('TU ES ICI', '#f1e6cf');
  else if (m.salle.etat !== 'ouverte') aide = t('VIDE LA SALLE POUR TE TELEPORTER', '#ff4d5e');
  else aide = t('CLIQUE UNE SALLE VIDEE POUR T Y TELEPORTER', '#9a90a8');
  ctx.drawImage(aide, Math.round(L / 2 - aide.width / 2), H - 20);
  return survol;
}
