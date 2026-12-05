// Meubles de la boutique et de la planque (« Interiors: Shop, Bar, Casino &
// Office » d'Akuyzer, réduits par scripts/extraire-boutique.py) : comptoir,
// caisse, enseigne néon, machine à sous, fauteuil, juke-box, borne d'arcade…
//
// boutique.json garde chaque modèle compact (sommets, puis triangles avec le
// numéro de leur couleur dans palette.png, 16 × 16) ; on le déplie ici en
// faces [x, y, z, u, v] pour rendu/modele3d.js, chaque face pointant le
// centre du texel de sa couleur.

export function deplierModeles(donnees) {
  const modeles = {};
  for (const [nom, M] of Object.entries(donnees.modeles)) {
    const s = M.s;
    const faces = [];
    for (let k = 0; k < M.f.length; k += 4) {
      const c = M.f[k + 3];
      const u = ((c % 16) + 0.5) / 16;
      const v = (Math.floor(c / 16) + 0.5) / 16;
      faces.push([0, 1, 2].map((j) => {
        const i = M.f[k + j] * 3;
        return [s[i], s[i + 1], s[i + 2], u, v];
      }));
    }
    modeles[nom] = { faces, taille: M.taille };
  }
  return modeles;
}
