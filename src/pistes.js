// Les disques du jukebox de la planque (src/musique.js) : les fichiers audio
// du dossier musique/ à la racine du projet, sous-dossiers compris (un lien
// vers un dossier de musiques marche aussi : musique/mp3 → ~/Desktop/MP3),
// dans l'ordre alphabétique ; le titre : le nom du fichier sans numéro
// d'ordre, guillemets ni extension, précédé de l'artiste quand le fichier est
// rangé dans un dossier d'artiste (musique/lien/genre/artiste/…). Remplacé
// par src/pistes-vides.js dans la version en ligne (vite.config.js).
const fichiers = import.meta.glob('../musique/**/*.{mp3,ogg,wav,m4a,flac,MP3,OGG,WAV,M4A,FLAC}', { eager: true, query: '?url', import: 'default' });

import { titrePiste } from './musique.js';

// (dossiers : [lien, genre, artiste, album…] : l'artiste est le 3e)
export const PISTES = Object.entries(fichiers)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([chemin, url]) => ({ url, titre: titrePiste(chemin.replace(/^\.\.\/musique\//, '')) }));
