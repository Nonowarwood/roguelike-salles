// Les zones du casino (CONFIG.zones) : une par étage, la dernière vaut
// ensuite. Chacune a son tapis, ses murs, sa lumière, son vide (rendu/), ses
// ennemis, ses mini-boss et ses boss (jeu/etage.js).

// La zone de l'étage `numero` (null : pas de zones)
export function zoneDe(cfg, numero) {
  const Z = cfg.zones;
  if (!Z?.length) return null;
  return Z[Math.min(Z.length - 1, Math.max(0, (numero ?? 1) - 1))];
}

// Le n° de la zone de l'étage `numero` (pour les caches du rendu)
export const numeroZone = (cfg, numero) => (cfg.zones?.length ? Math.min(cfg.zones.length - 1, Math.max(0, (numero ?? 1) - 1)) : 0);

// Les boss de la partie : la sorte (CONFIG.ennemis) a `boss: true`
export const estBossSorte = (cfg, sorte) => !!cfg.ennemis[sorte]?.boss;
