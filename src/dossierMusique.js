// Charger un dossier de musiques au jukebox (touche de recharge, main.js) :
// la fenêtre de choix de dossier du navigateur ; les fichiers sont lus là où
// ils sont, sur l'ordinateur du joueur (rien n'est envoyé ni mis en ligne),
// et oubliés en fermant la page. choisir(quandCharge) : ouvre la fenêtre ;
// quandCharge(pistes) reçoit [{ url, titre, local }] (vide : rien de lisible).
// ouvert() : la fenêtre est ouverte (la page perd le focus sans être en pause).

import { titrePiste } from './musique.js';

const AUDIO = /\.(mp3|ogg|oga|opus|wav|m4a|aac|flac|webm)$/i;

export function creerDossierMusique() {
  let entree = null;
  let ouverte = false;
  let rappel = null;

  function preparer() {
    if (entree) return entree;
    entree = document.createElement('input');
    entree.type = 'file';
    entree.multiple = true;
    entree.webkitdirectory = true;
    entree.style.display = 'none';
    document.body.appendChild(entree);
    entree.addEventListener('change', () => {
      ouverte = false;
      const fichiers = [...entree.files].filter((f) => AUDIO.test(f.name) && !f.name.startsWith('._'));
      fichiers.sort((a, b) => (a.webkitRelativePath || a.name).localeCompare(b.webkitRelativePath || b.name));
      const pistes = fichiers.map((f) => ({ url: URL.createObjectURL(f), titre: titrePiste(f.webkitRelativePath || f.name), local: true }));
      entree.value = ''; // (le même dossier pourra être rechoisi)
      rappel?.(pistes);
    });
    entree.addEventListener('cancel', () => (ouverte = false));
    // (navigateurs sans « cancel » : la page reprend le focus)
    window.addEventListener('focus', () => setTimeout(() => (ouverte = false), 500));
    return entree;
  }

  function choisir(quandCharge) {
    rappel = quandCharge;
    ouverte = true;
    preparer().click();
  }

  return { choisir, ouvert: () => ouverte };
}
