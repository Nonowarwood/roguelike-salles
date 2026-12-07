// La musique de la planque : le jukebox (jeu/planque.js) lit les disques du
// dossier musique/ (src/pistes.js). Un disque à la fois ; à la fin de l'un,
// le suivant (en boucle). suivante() : disque suivant, et après le dernier,
// le silence. maj(dt, ici) : elle joue là où `ici` (la planque, ou partout :
// CONFIG.musique.partout), s'efface ailleurs et revient là où elle en était. niveau() : les
// basses du moment (0 à 1), pour faire battre la lumière du jukebox.
// charger(liste) : remplace les disques (le dossier choisi au jukebox :
// src/dossierMusique.js) et met le premier. basculer() : couper la musique
// (menu pause), ou la remettre ; gardé dans ce navigateur. Mettre un disque
// au jukebox la remet aussi.
const CLE_COUPEE = 'roguelike-salles-musique-coupee';

// Titre d'un disque d'après son chemin [dossier choisi, genre, artiste, …,
// fichier] : le nom du fichier sans numéro d'ordre, guillemets ni extension,
// précédé de l'artiste quand il est rangé dans un dossier d'artiste
const nettoyer = (t) => t.replace(/['"]/g, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
export function titrePiste(chemin) {
  const parts = chemin.split('/');
  const nom = nettoyer(parts.pop().replace(/\.[^.]+$/, '').replace(/^\d+[\s._-]*/, ''));
  const artiste = parts.length >= 3 ? nettoyer(parts[2]) : null;
  return artiste ? `${artiste} - ${nom}` : nom;
}

export function creerMusique(cfg, pistes) {
  // (beaucoup de disques : dans le désordre, mélangés à chaque partie)
  const melanger = (liste) => {
    liste = [...liste];
    if (cfg.melanger)
      for (let k = liste.length - 1; k > 0; k--) {
        const r = Math.floor(Math.random() * (k + 1));
        [liste[k], liste[r]] = [liste[r], liste[k]];
      }
    return liste;
  };
  pistes = melanger(pistes);
  const audio = new Audio();
  audio.preload = 'auto';
  let i = -1; // (disque en cours, −1 : arrêté)
  let volume = 0;
  let ici = false; // (dans la planque)
  let coupee = localStorage.getItem(CLE_COUPEE) === '1';
  const couper = (oui) => {
    coupee = oui;
    try {
      if (oui) localStorage.setItem(CLE_COUPEE, '1');
      else localStorage.removeItem(CLE_COUPEE);
    } catch {
      /* pas de stockage */
    }
  };
  let analyse = null;
  let donnees = null;
  audio.addEventListener('ended', () => {
    if (i < 0 || !pistes.length) return;
    jouer((i + 1) % pistes.length);
  });

  // (le premier disque mis : branché sur un analyseur, pour les basses)
  function brancher() {
    if (analyse) return;
    try {
      const C = new (window.AudioContext || window.webkitAudioContext)();
      const source = C.createMediaElementSource(audio);
      analyse = C.createAnalyser();
      analyse.fftSize = 256;
      analyse.smoothingTimeConstant = 0.7;
      source.connect(analyse);
      analyse.connect(C.destination);
      donnees = new Uint8Array(analyse.frequencyBinCount);
      if (C.state === 'suspended') C.resume();
    } catch {
      analyse = null; // (sans analyseur : la lumière bat doucement toute seule)
    }
  }

  function jouer(n) {
    i = n;
    audio.src = pistes[n].url;
    audio.currentTime = 0;
    audio.play().catch(() => {});
  }

  // Disque suivant ; rend son titre, ou null (arrêté, ou pas de disque)
  function suivante() {
    if (!pistes.length) return null;
    brancher();
    if (coupee) {
      // (coupée : le disque en cours revient, sinon le suivant)
      couper(false);
      if (i >= 0) return pistes[i].titre;
    }
    if (i + 1 >= pistes.length) {
      i = -1;
      audio.pause();
      return null;
    }
    jouer(i + 1);
    return pistes[i].titre;
  }

  // dansPlanque : on y est (la musique y joue, et s'efface ailleurs)
  function maj(dt, dansPlanque) {
    ici = dansPlanque;
    const cible = ici && i >= 0 && !coupee ? cfg.volume : 0;
    const v = cfg.volume / Math.max(0.05, cfg.fondu);
    volume = cible > volume ? Math.min(cible, volume + v * dt) : Math.max(cible, volume - v * dt);
    audio.volume = Math.max(0, Math.min(1, volume));
    if (volume <= 0 && !audio.paused) audio.pause();
    else if (volume > 0 && audio.paused && i >= 0) audio.play().catch(() => {});
  }

  // Nouveaux disques (le dossier choisi) : remplacent les anciens, le premier
  // se met ; rend son titre (ou null : rien de lisible dans le dossier)
  function charger(liste) {
    if (!liste.length) return null;
    audio.pause();
    for (const p of pistes) if (p.local) URL.revokeObjectURL(p.url);
    pistes = melanger(liste);
    couper(false);
    brancher();
    jouer(0);
    return pistes[0].titre;
  }

  function niveau() {
    if (i < 0 || audio.paused) return 0;
    if (!analyse) return 0.4 + 0.2 * Math.sin(performance.now() / 160);
    analyse.getByteFrequencyData(donnees);
    let s = 0;
    for (let k = 1; k < 7; k++) s += donnees[k];
    return Math.min(1, s / (6 * 255));
  }

  return {
    suivante,
    charger,
    maj,
    niveau,
    basculer: () => couper(!coupee),
    coupee: () => coupee,
    joue: () => i >= 0 && ici && !coupee,
    titre: () => (i >= 0 ? pistes[i].titre : null),
    nombre: () => pistes.length,
    dernier: () => i === pistes.length - 1,
  };
}
