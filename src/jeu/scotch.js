// La porte au scotch : sur le mur du haut d'une salle de combat (une par
// étage, parfois), le contour d'une porte collé au scotch jaune de peintre —
// et rien d'autre, pas de vraie porte. On marche dedans : on passe au
// travers. Plus on s'en approche, plus l'intérieur du cadre grésille (neige
// de télé, rendu/dessin.js) ; au passage, l'écran entier se brouille
// (m.glitch) et tout le groupe tombe dans les Backrooms (jeu/planque.js,
// suite). Réglages : CONFIG.backrooms.porte.
//
// salle.masque.scotch = { x, l, h } : milieu (px depuis le bord gauche du
// sol), largeur et hauteur du cadre (px).

export function placerScotch(cfg, s) {
  const P = cfg.backrooms.porte;
  const M = s.masque;
  const T = cfg.salle.tuile;
  const W = M.nx * T;
  const libre = (x) => {
    for (let c = Math.floor((x - P.largeur / 2 - 8) / T); c <= Math.floor((x + P.largeur / 2 + 8) / T); c++) if (c < 0 || c >= M.nx || M.sol[c] < 1) return false;
    return !(s.portes ?? []).some((p) => p.cote === 'haut' && Math.abs(p.pos - x) < P.loinDesPortes);
  };
  const places = [];
  for (let x = 40; x < W - 40; x += 8) if (libre(x)) places.push(x);
  if (!places.length) return null;
  const x = places[Math.floor(Math.random() * places.length)];
  return { x, l: P.largeur, h: P.hauteur };
}

// Une porte par étage au plus, dans une salle de combat au hasard
export function poserScotchEtage(cfg, E) {
  if (E.decor === 'backrooms' || Math.random() >= cfg.backrooms.porte.chance) return;
  const salles = [...E.salles.values()].filter((s) => s.type === 'combat' && s.masque && s.masque.decor !== 'backrooms');
  for (let essai = 0; essai < 6 && salles.length; essai++) {
    const s = salles.splice(Math.floor(Math.random() * salles.length), 1)[0];
    const S = placerScotch(cfg, s);
    if (S) {
      s.masque.scotch = S;
      return;
    }
  }
}

// Chaque image : quelqu'un entre dans le cadre (collé au mur du haut,
// entre les deux bandes) → le brouillage, puis les Backrooms. m.glitch.t
// continue de courir après l'arrivée (le brouillage s'estompe là-bas).
export function majScotch(m, dt) {
  const P = m.cfg.backrooms.porte;
  if (m.glitch) {
    m.glitch.t += dt;
    if (m.glitch.t >= P.brouillage && !m.glitch.parti) {
      m.glitch.parti = true;
      m.versDecor = 'backrooms';
      m.changerEtage = true;
    }
    if (m.glitch.t > P.brouillage + P.apres) m.glitch = null;
    return;
  }
  const S = m.salle.masque?.scotch;
  if (!S || m.etage.decor === 'backrooms' || m.changerEtage) return;
  for (const Pj of m.joueurs) {
    const j = Pj.joueur;
    if (Math.abs(j.x - S.x) < S.l / 2 - 3 && j.y < P.seuil) {
      m.glitch = { t: 0, parti: false };
      m.evenements.push({ type: 'neige' });
      return;
    }
  }
}
