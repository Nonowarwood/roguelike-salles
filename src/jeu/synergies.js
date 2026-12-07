// Synergies (CONFIG.synergies) : deux choses précises ensemble débloquent un
// effet caché. Une synergie est active si l'équipe a tous ses `atouts` et,
// pour celles qui demandent une `arme`, si l'arme en main du joueur courant
// a ce trait. Leur effet est codé là où il agit (jeu/effets-tir.js…).
// La première fois qu'elle s'allume dans la partie, une carte l'annonce.

import { niveauAtout } from './atouts.js';

// L'arme `ref` a-t-elle ce trait (un nom d'effet de CONFIG.traits, ou
// plombs, sniper, plasma) ?
export function armeA(cfg, ref, trait) {
  const A = cfg.armes[ref];
  if (!A) return false;
  if (trait === 'plombs') return (A.plombs ?? 1) > 1;
  if (trait === 'sniper') return !!A.sniper;
  if (trait === 'plasma') return A.son === 'plasma';
  const T = cfg.traits?.[A.nom];
  return !!T?.[trait];
}

function active(m, S) {
  if (!S.atouts.every((ref) => niveauAtout(m, ref) > 0)) return false;
  if (S.arme && !(m.arme && armeA(m.cfg, m.arme.choix, S.arme))) return false;
  return true;
}

export const synergie = (m, cle) => {
  const S = m.cfg.synergies?.[cle];
  return !!S && active(m, S);
};

// Les synergies actives pour le joueur courant : [cle]
export const synergiesActives = (m) => Object.entries(m.cfg.synergies ?? {}).filter(([, S]) => active(m, S)).map(([cle]) => cle);

// À chaque image : une synergie qui s'allume pour la première fois de la
// partie est annoncée (une carte, comme une main de poker)
export function majSynergies(m) {
  if (!m.cfg.synergies || !m.arme) return;
  const vues = (m.synergiesVues ??= {});
  for (const cle of synergiesActives(m)) {
    if (vues[cle]) continue;
    vues[cle] = true;
    const S = m.cfg.synergies[cle];
    m.annonce = { genre: 'synergie', titre: 'SYNERGIE !', nom: S.nom, sous: S.texte, refs: [...S.atouts], couleur: '#ff7aa2', t: 0 };
    m.evenements.push({ type: 'main' });
  }
}
