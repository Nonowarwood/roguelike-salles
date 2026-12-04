// Les cartons en 3D (pack « Cardboard Boxes » de T4Kum, modèles et texture :
// scripts/extraire-cartons.py), dessinés par le moteur de rendu/modele3d.js.
// donnees.modeles[n] = { ferme, ouvert, taille }.

import { creerModele3D } from './modele3d.js';

export function creerRenduCarton(texture, donnees) {
  const moteur = creerModele3D(texture);
  // n : numéro du modèle ; etat : 'ferme' ou 'ouvert' ; pose : voir modele3d.js
  const image = (n, etat, pose) => moteur.image(donnees.modeles[n][etat], `${n}${etat}`, pose);
  return { image };
}
