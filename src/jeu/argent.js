// L'argent (CONFIG.argent) : la cagnotte de l'équipe (m.argent, en $), qu'on
// dépense à la boutique de la planque (jeu/planque.js).
//
// Un ennemi tué lâche des billets (m.billets : { x, y, z, vx, vy, vz,
// valeur, t }) qui jaillissent et rebondissent au sol. Après un court délai,
// le héros le plus proche (à moins de `aimant` px) les attire ; ils filent
// vers lui en accélérant et s'ajoutent à la cagnotte en le touchant. Salle
// vidée : ils viennent tous seuls, de n'importe où.

import { pourChaque } from './joueurs.js';
import { avecAvidite } from './atouts.js';

// Ce que vaut un ennemi de sorte `sorte` (élite ou non) à l'étage `etage` :
// la partie entière, plus 1 $ avec la chance de ce qui reste (1,3 : 1 $, ou
// 2 $ trois fois sur dix)
export function valeurEnnemi(cfg, e, etage = 1) {
  const A = cfg.argent;
  const v = (A.ennemis[e.sorte] ?? 1) * (e.elite ? A.elite : 1) * (1 + (etage - 1) * A.parEtage);
  return Math.floor(v + Math.random());
}

// Lâche `montant` $ en billets depuis (x, y) ; `nombre` : en tant de
// billets (sinon des billets de CONFIG.argent.billet, 12 au plus), `force` :
// jaillis plus loin ; `brut` : sans l'avidité (la machine à sous)
export function lacherArgent(m, x, y, montant, nombre = null, force = 1, brut = false) {
  if (!brut) montant = avecAvidite(m, montant); // (atout)
  if (montant <= 0) return;
  const n = nombre ? Math.max(1, Math.min(nombre, montant)) : Math.max(1, Math.min(12, Math.ceil(montant / m.cfg.argent.billet)));
  const B = Math.ceil(montant / n);
  let reste = montant;
  for (let i = 0; i < n; i++) {
    const valeur = i === n - 1 ? reste : Math.min(B, reste);
    reste -= valeur;
    if (valeur <= 0) break;
    const a = Math.random() * Math.PI * 2;
    const v = (30 + Math.random() * 45) * force;
    m.billets.push({ x, y, z: 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, vz: (70 + Math.random() * 50) * Math.sqrt(force), valeur, t: 0, tour: Math.random() * 6 });
  }
}

export function majArgent(m, dt) {
  const A = m.cfg.argent;
  const salleVidee = m.salle.etat !== 'combat' && m.salle.etat !== 'defi';
  const heros = [];
  pourChaque(m, (P) => {
    if (!P.aTerre && !m.perdu) heros.push(P.joueur);
  });
  for (const b of m.billets) {
    b.t += dt;
    b.tour += dt * 6;
    // Héros le plus proche
    let cible = null;
    let dmin = salleVidee ? Infinity : A.aimant;
    for (const j of heros) {
      const d = Math.hypot(j.x - b.x, j.y - 6 - b.y);
      if (d < dmin) {
        dmin = d;
        cible = j;
      }
    }
    if (cible && b.t > A.delai) {
      // Attiré : il file vers le héros, de plus en plus vite
      const dx = cible.x - b.x;
      const dy = cible.y - 6 - b.y;
      const d = Math.hypot(dx, dy) || 1;
      const v = Math.min(420, 90 + (b.t - A.delai) * 520);
      b.vx += ((dx / d) * v - b.vx) * Math.min(1, dt * 10);
      b.vy += ((dy / d) * v - b.vy) * Math.min(1, dt * 10);
      b.z += (4 - b.z) * Math.min(1, dt * 8);
      if (d < 7) {
        b.pris = true;
        m.argent += b.valeur;
        if (m.stats) m.stats.argent = (m.stats.argent ?? 0) + b.valeur; // (l'écran de fin)
        m.evenements.push({ type: 'argent' });
      }
    } else {
      // Au sol : il retombe, rebondit, glisse et s'arrête
      b.vz -= 420 * dt;
      b.z += b.vz * dt;
      if (b.z <= 0) {
        b.z = 0;
        b.vz = Math.abs(b.vz) > 30 ? -b.vz * 0.4 : 0;
        b.vx *= 0.7;
        b.vy *= 0.7;
      }
      const f = Math.exp(-dt * (b.z > 0 ? 0.6 : 5));
      b.vx *= f;
      b.vy *= f;
    }
    b.x = Math.max(4, Math.min(m.salle.W - 4, b.x + b.vx * dt));
    b.y = Math.max(4, Math.min(m.salle.H - 4, b.y + b.vy * dt));
  }
  m.billets = m.billets.filter((b) => !b.pris);
}
