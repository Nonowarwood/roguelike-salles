// Menu de debug (F2, jeu/debug.js) : un panneau d'écran projeté à gauche
// (le héros reste visible au milieu : on voit les objets apparaître à ses
// pieds), les onglets en haut, les lignes dessous (celle choisie sur fond
// vert, les « allumées » — arme portée, modèle actuel… — marquées d'un
// point), les touches en bas, le dernier message sous le panneau.

import { texteNet } from './texte.js';
import { cadreProjete } from './projection.js';
import { ONGLETS, lignes } from '../jeu/debug.js';

const ENCRE = '#0a070d';
const LARGE = 200;
const LIGNE = 10;

export function creerRenduDebug(ecran, cfg) {
  const ctx = ecran.getContext('2d');
  const vert = cfg.interface.vert;
  const petit = (t, couleur, police = 'hud') => texteNet(t, couleur, ENCRE, police);
  let zones = { onglets: [], lignes: [] }; // rectangles cliquables de la dernière image

  // E : { onglet, choix, message }
  function dessiner(m, E, dt) {
    const L = lignes(m, E.onglet);
    E.choix = Math.max(0, Math.min(L.length - 1, E.choix));
    if (E.message && (E.message.t -= dt) <= 0) E.message = null;
    const x0 = 8;
    const y0 = 50;
    const visibles = Math.max(4, Math.floor((ecran.height - y0 - 60) / LIGNE));
    const debut = Math.max(0, Math.min(L.length - visibles, E.choix - Math.floor(visibles / 2)));
    const n = Math.min(L.length, visibles);
    const A = ONGLETS[E.onglet].actions;
    const h = 36 + n * LIGNE + 12 + A.length * 10; // une ligne par action en bas
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    cadreProjete(ctx, x0, y0, LARGE, h, vert, cfg.interface.projection);
    const x = x0 + 6;
    const x1 = x0 + LARGE - 6;
    let y = y0 + 5;
    const titre = petit('DEBUG', '#e9eef0', 'codec');
    ctx.drawImage(titre, x, y);
    const f2 = petit('F2', vert);
    ctx.drawImage(f2, x1 - f2.width, y + 1);
    y += titre.height + 3;

    // Onglets
    zones = { onglets: [], lignes: [] };
    let ox = x;
    ONGLETS.forEach((O, i) => {
      const ici = i === E.onglet;
      const t = ici ? texteNet(O.nom, ENCRE, vert, 'hud') : petit(O.nom, '#7f8b90');
      if (ici) {
        ctx.fillStyle = vert;
        ctx.fillRect(ox - 2, y - 1, t.width + 4, t.height + 2);
      }
      ctx.drawImage(t, ox, y);
      zones.onglets.push({ x: ox - 2, y: y - 1, l: t.width + 4, h: t.height + 2, i });
      ox += t.width + 8;
    });
    y += 12;
    ctx.fillStyle = '#3a4448';
    ctx.fillRect(x, y, x1 - x, 1);
    y += 4;

    // Lignes
    for (let k = debut; k < debut + n; k++) {
      const l = L[k];
      const ici = k === E.choix;
      if (ici) {
        ctx.fillStyle = vert;
        ctx.globalAlpha = 0.9;
        ctx.fillRect(x - 2, y - 1, x1 - x + 4, LIGNE - 1);
        ctx.globalAlpha = 1;
      }
      const c = ici ? ENCRE : l.allumee ? vert : '#e9eef0';
      const t = ici ? texteNet(l.texte, ENCRE, vert, 'hud') : petit(l.texte, c);
      if (l.allumee && !ici) {
        ctx.fillStyle = vert;
        ctx.fillRect(x - 1, y + 3, 2, 2);
      }
      ctx.drawImage(t, x + 3, y);
      if (l.info) {
        const i = ici ? texteNet(l.info, ENCRE, vert, 'hud') : petit(l.info, '#7f8b90');
        ctx.drawImage(i, x1 - i.width, y);
      }
      zones.lignes.push({ x: x0, y: y - 1, l: LARGE, h: LIGNE, k });
      y += LIGNE;
    }
    // Flèches de défilement
    ctx.fillStyle = vert;
    if (debut > 0) ctx.fillRect(x1 - 1, y0 + 33, 3, 1);
    if (debut + n < L.length) ctx.fillRect(x1 - 1, y + 1, 3, 1);

    // Touches
    y = y0 + h - 4 - A.length * 10;
    ctx.fillStyle = '#3a4448';
    ctx.fillRect(x, y - 3, x1 - x, 1);
    const aide = [['ENTREE / CLIC', A[0]]];
    if (A[1]) aide.push(['ESPACE / CLIC D', A[1]]);
    for (const [k, t] of aide) {
      const a = petit(k, vert);
      ctx.drawImage(a, x, y);
      ctx.drawImage(petit(t, '#9aa5a9'), x + a.width + 4, y);
      y += 10;
    }

    // Message (sous le panneau)
    if (E.message) {
      const t = petit(E.message.texte, E.message.couleur, 'codec');
      ctx.globalAlpha = Math.min(1, E.message.t * 3);
      ctx.drawImage(t, x0, y0 + h + 5);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    return L;
  }

  // Ce qu'il y a sous la souris : { onglet } ou { ligne } ou null
  function survol(sx, sy) {
    const dans = (z) => sx >= z.x && sx < z.x + z.l && sy >= z.y && sy < z.y + z.h;
    const o = zones.onglets.find(dans);
    if (o) return { onglet: o.i };
    const l = zones.lignes.find(dans);
    if (l) return { ligne: l.k };
    return null;
  }

  return { dessiner, survol };
}
