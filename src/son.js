// Petits sons synthétisés (aucun fichier audio), comme dans le premier jeu.
// Le navigateur n'autorise le son qu'après un premier clic ou une touche : `activer`.
const GAIN = 0.25;

export function creerSon() {
  let ctx = null;
  let maitre = null;
  let bruitBlanc = null;
  let muet = false;

  function activer() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      maitre = ctx.createGain();
      maitre.gain.value = GAIN;
      maitre.connect(ctx.destination);
      bruitBlanc = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      const d = bruitBlanc.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
  }
  const pret = () => !muet && ctx && ctx.state === 'running';

  function bip({ f = 440, f2 = f, duree = 0.08, type = 'square', volume = 0.2, delai = 0 }) {
    if (!pret()) return;
    const t = ctx.currentTime + delai;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + duree);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    o.connect(g).connect(maitre);
    o.start(t);
    o.stop(t + duree + 0.03);
  }

  // Souffle de bruit filtré (tir, roulade, éclats).
  function souffle({ duree = 0.1, volume = 0.3, filtre = 2000, filtre2 = filtre, q = 0.8, type = 'lowpass', delai = 0 }) {
    if (!pret()) return;
    const t = ctx.currentTime + delai;
    const s = ctx.createBufferSource();
    s.buffer = bruitBlanc;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(filtre, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, filtre2), t + duree);
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    s.connect(f).connect(g).connect(maitre);
    s.start(t, Math.random() * 0.3);
    s.stop(t + duree + 0.02);
  }

  return {
    activer,
    basculer: () => (muet = !muet),
    estMuet: () => muet,
    // La porte au scotch franchie : un souffle de neige de télé, un bourdonnement
    neige() {
      souffle({ duree: 1.1, volume: 0.32, filtre: 2600, filtre2: 5200, q: 0.6, type: 'bandpass' });
      bip({ f: 60, f2: 58, duree: 1.2, type: 'sawtooth', volume: 0.05 });
    },
    // La transmission du début (rendu/briefing.js) : l'appel (deux trilles
    // montantes), la voix (un bip bref par syllabe, grave pour l'agent), la
    // réplique suivante, la coupure (un souffle de neige qui retombe)
    appel() {
      for (let k = 0; k < 2; k++) {
        bip({ f: 1180, f2: 1180, duree: 0.05, type: 'square', volume: 0.05, delai: k * 0.32 });
        bip({ f: 1480, f2: 1480, duree: 0.05, type: 'square', volume: 0.05, delai: k * 0.32 + 0.07 });
        bip({ f: 1180, f2: 1180, duree: 0.05, type: 'square', volume: 0.05, delai: k * 0.32 + 0.14 });
      }
    },
    voixDame: () => bip({ f: 620 + Math.random() * 120, f2: 560, duree: 0.025, type: 'square', volume: 0.025 }),
    voixAgent: () => bip({ f: 300 + Math.random() * 60, f2: 260, duree: 0.03, type: 'square', volume: 0.03 }),
    suite: () => bip({ f: 880, f2: 990, duree: 0.03, type: 'square', volume: 0.04 }),
    coupure() {
      souffle({ duree: 0.35, volume: 0.18, filtre: 3200, filtre2: 600, q: 0.7, type: 'bandpass' });
      bip({ f: 900, f2: 120, duree: 0.25, type: 'square', volume: 0.04 });
    },
    // Menu : passer d'une option à l'autre, valider
    menu: () => bip({ f: 520, f2: 480, duree: 0.03, volume: 0.06 }),
    valider() {
      bip({ f: 660, f2: 660, duree: 0.04, volume: 0.07 });
      bip({ f: 990, f2: 990, duree: 0.06, volume: 0.07, delai: 0.05 });
    },
    tir() {
      souffle({ duree: 0.09, volume: 0.5, filtre: 5000, filtre2: 600 });
      bip({ f: 260 + Math.random() * 30, f2: 70, duree: 0.08, volume: 0.18 });
    },
    // Arme silencieuse : un « pff » étouffé
    sourd() {
      souffle({ duree: 0.07, volume: 0.35, filtre: 1400, filtre2: 300 });
      bip({ f: 160, f2: 60, duree: 0.05, type: 'triangle', volume: 0.1 });
    },
    // Revolver, calibre .50 : plus grave et plus long
    lourd() {
      souffle({ duree: 0.18, volume: 0.6, filtre: 4000, filtre2: 250 });
      bip({ f: 150 + Math.random() * 20, f2: 40, duree: 0.16, volume: 0.22 });
    },
    // Fusil à pompe : la détonation, puis le clac-clac de la pompe
    chevrotine() {
      souffle({ duree: 0.22, volume: 0.7, filtre: 3000, filtre2: 200 });
      bip({ f: 120, f2: 40, duree: 0.18, volume: 0.22 });
      bip({ f: 900, f2: 600, duree: 0.04, volume: 0.07, delai: 0.3 });
      bip({ f: 700, f2: 450, duree: 0.05, volume: 0.08, delai: 0.42 });
    },
    // Plasma (PPG) : un « piou » électrique qui descend, un grésillement aigu
    plasma() {
      bip({ f: 1500 + Math.random() * 120, f2: 380, duree: 0.11, type: 'sawtooth', volume: 0.07 });
      bip({ f: 2200, f2: 900, duree: 0.06, type: 'square', volume: 0.035 });
      souffle({ duree: 0.08, volume: 0.12, filtre: 6000, filtre2: 2500, type: 'highpass', q: 0.7 });
    },
    // Fléchette en mousse (Gerf) : un « pop » d'air comprimé, tout petit
    mousse() {
      souffle({ duree: 0.07, volume: 0.25, filtre: 1800, filtre2: 500, type: 'bandpass', q: 1.2 });
      bip({ f: 520, f2: 260, duree: 0.05, type: 'triangle', volume: 0.06 });
    },
    // Deux herbes mélangées : petit froissement puis deux notes qui montent
    combiner() {
      souffle({ duree: 0.12, volume: 0.25, filtre: 3000, filtre2: 1200, q: 2, type: 'bandpass' });
      bip({ f: 660, duree: 0.07, type: 'triangle', volume: 0.15, delai: 0.08 });
      bip({ f: 990, duree: 0.12, type: 'triangle', volume: 0.15, delai: 0.15 });
    },
    // Carton : coup sourd (touché), déchirure (ouvert, crevé)
    carton() {
      souffle({ duree: 0.07, volume: 0.45, filtre: 900, filtre2: 300 });
      bip({ f: 140, f2: 70, duree: 0.06, type: 'triangle', volume: 0.18 });
    },
    cartonOuvre() {
      souffle({ duree: 0.22, volume: 0.32, filtre: 1800, filtre2: 4200, q: 2.5, type: 'bandpass' });
      souffle({ duree: 0.12, volume: 0.25, filtre: 2600, filtre2: 1200, q: 3, type: 'bandpass', delai: 0.12 });
    },
    cartonCasse() {
      souffle({ duree: 0.3, volume: 0.5, filtre: 2400, filtre2: 500 });
      bip({ f: 110, f2: 50, duree: 0.12, type: 'triangle', volume: 0.22 });
      souffle({ duree: 0.16, volume: 0.25, filtre: 3800, filtre2: 1500, q: 3, type: 'bandpass', delai: 0.05 });
    },
    vide: () => bip({ f: 1400, f2: 1300, duree: 0.03, volume: 0.08 }),
    recharge() {
      bip({ f: 900, f2: 700, duree: 0.04, volume: 0.08 });
      bip({ f: 600, f2: 500, duree: 0.05, volume: 0.1, delai: 0.18 });
    },
    pret: () => bip({ f: 1200, f2: 1600, duree: 0.05, volume: 0.08 }),
    roulade: () => souffle({ duree: 0.22, volume: 0.22, filtre: 700, filtre2: 2400, type: 'bandpass', q: 1.2 }),
    // Couteau : un sifflement court qui monte ; parade : un « tchang »
    // métallique ; lame cassée : un craquement sec puis un tintement
    couteau: () => souffle({ duree: 0.12, volume: 0.24, filtre: 1800, filtre2: 6000, type: 'bandpass', q: 2.5 }),
    parade() {
      bip({ f: 2400, f2: 1900, duree: 0.18, type: 'triangle', volume: 0.14 });
      bip({ f: 3300, f2: 2900, duree: 0.12, type: 'sine', volume: 0.1 });
      souffle({ duree: 0.05, volume: 0.25, filtre: 5000, filtre2: 2500, type: 'bandpass', q: 3 });
    },
    casse() {
      souffle({ duree: 0.08, volume: 0.3, filtre: 3000, filtre2: 800, type: 'bandpass', q: 1.5 });
      bip({ f: 1800, f2: 1200, duree: 0.25, type: 'triangle', volume: 0.08, delai: 0.06 });
    },
    atterrit: () => souffle({ duree: 0.06, volume: 0.15, filtre: 500, filtre2: 200 }),
    // Balle dans le zombie : un « tchk » mou
    chair() {
      bip({ f: 120 + Math.random() * 30, f2: 60, duree: 0.06, type: 'triangle', volume: 0.3 });
      souffle({ duree: 0.06, volume: 0.2, filtre: 900, filtre2: 300, type: 'bandpass', q: 1.5 });
    },
    mur: () => souffle({ duree: 0.05, volume: 0.12, filtre: 3000, filtre2: 1500, type: 'bandpass', q: 2 }),
    // Le zombie s'effondre : un râle qui descend, puis le corps qui tombe
    meurt() {
      bip({ f: 210, f2: 70, duree: 0.45, type: 'sawtooth', volume: 0.1 });
      bip({ f: 160, f2: 55, duree: 0.4, type: 'sawtooth', volume: 0.07, delai: 0.03 });
      souffle({ duree: 0.18, volume: 0.35, filtre: 600, filtre2: 120, delai: 0.32 });
    },
    // Il se relève en grognant
    remonte: () => bip({ f: 90, f2: 150, duree: 0.35, type: 'sawtooth', volume: 0.08 }),
    // Dé : le lancer, chaque rebond (plus fort quand il tombe de haut), le résultat
    deLance: () => souffle({ duree: 0.25, volume: 0.18, filtre: 600, filtre2: 3000, type: 'bandpass', q: 1.4 }),
    deChoc(e) {
      const f = e?.force ?? 0.5;
      bip({ f: 1700 + Math.random() * 900, f2: 900, duree: 0.025, type: 'triangle', volume: 0.05 + 0.12 * f });
      souffle({ duree: 0.04, volume: 0.08 + 0.25 * f, filtre: 3500, filtre2: 1800, type: 'bandpass', q: 2.5 });
    },
    deResultat(e) {
      const face = e?.face ?? 3;
      if (face === 1) {
        bip({ f: 420, f2: 400, duree: 0.12, type: 'square', volume: 0.07 });
        bip({ f: 300, f2: 180, duree: 0.35, type: 'square', volume: 0.07, delai: 0.13 });
        return;
      }
      const notes = face === 6 ? [523, 659, 784, 1047, 1319] : [523 + face * 30, 784 + face * 40];
      notes.forEach((f, i) => bip({ f, f2: f, duree: face === 6 ? 0.12 : 0.1, type: 'square', volume: 0.06, delai: i * 0.07 }));
      souffle({ duree: 0.3, volume: 0.1, filtre: 6000, filtre2: 9000, type: 'highpass', q: 0.7, delai: 0.05 });
    },
    dePret() {
      bip({ f: 1500, f2: 1500, duree: 0.03, type: 'triangle', volume: 0.06 });
      bip({ f: 2000, f2: 2000, duree: 0.04, type: 'triangle', volume: 0.06, delai: 0.06 });
    },
    // Le héros prend un coup
    blesse() {
      bip({ f: 320, f2: 90, duree: 0.18, type: 'square', volume: 0.12 });
      souffle({ duree: 0.12, volume: 0.35, filtre: 1800, filtre2: 300 });
    },
    // Ennemis : un « pop » en mourant, le boss s'effondre, bulle lancée, ruée
    ennemiMeurt() {
      bip({ f: 700, f2: 1400, duree: 0.06, type: 'square', volume: 0.07 });
      souffle({ duree: 0.1, volume: 0.2, filtre: 2500, filtre2: 600, type: 'bandpass', q: 1.2 });
    },
    bossMeurt() {
      bip({ f: 180, f2: 40, duree: 0.9, type: 'sawtooth', volume: 0.12 });
      souffle({ duree: 0.8, volume: 0.5, filtre: 1500, filtre2: 100 });
      [523, 659, 784, 1047].forEach((f, i) => bip({ f, f2: f, duree: 0.14, type: 'square', volume: 0.06, delai: 0.5 + i * 0.1 }));
    },
    tirEnnemi: (e) => bip({ f: 380, f2: 620, duree: 0.07, type: 'triangle', volume: e?.doux ? 0.025 : 0.06 }),
    // Le boss rugit (changement de phase) ou appelle des jetons
    bossRugit(e) {
      bip({ f: 110, f2: 55, duree: e?.doux ? 0.3 : 0.7, type: 'sawtooth', volume: 0.12 });
      bip({ f: 165, f2: 70, duree: e?.doux ? 0.3 : 0.7, type: 'sawtooth', volume: 0.08, delai: 0.02 });
      if (!e?.doux) souffle({ duree: 0.6, volume: 0.4, filtre: 800, filtre2: 120 });
    },
    ruee: () => souffle({ duree: 0.35, volume: 0.3, filtre: 300, filtre2: 1600, type: 'bandpass', q: 1.5 }),
    // Portes : la grille remonte (grincement), la grille retombe (clang)
    porteOuvre() {
      souffle({ duree: 0.5, volume: 0.12, filtre: 400, filtre2: 900, type: 'bandpass', q: 4 });
      bip({ f: 90, f2: 120, duree: 0.45, type: 'sawtooth', volume: 0.04 });
    },
    porteFerme() {
      bip({ f: 140, f2: 60, duree: 0.2, type: 'square', volume: 0.1 });
      souffle({ duree: 0.15, volume: 0.3, filtre: 3000, filtre2: 500, type: 'bandpass', q: 2 });
    },
    salleVidee() {
      [392, 523, 659].forEach((f, i) => bip({ f, f2: f, duree: 0.12, type: 'square', volume: 0.06, delai: i * 0.09 }));
    },
    ramasse() {
      bip({ f: 880, f2: 880, duree: 0.05, type: 'square', volume: 0.06 });
      bip({ f: 1320, f2: 1320, duree: 0.08, type: 'square', volume: 0.06, delai: 0.06 });
    },
    // Un billet ramassé : un tintement bref et aigu (léger : il en tombe beaucoup)
    piece() {
      bip({ f: 1568, f2: 1760, duree: 0.04, type: 'square', volume: 0.035 });
      bip({ f: 2093, f2: 2093, duree: 0.05, type: 'triangle', volume: 0.04, delai: 0.035 });
    },
    // Achat à la boutique : la caisse (« ka-ching »), tiroir qui claque puis clochette
    achat() {
      souffle({ duree: 0.06, volume: 0.25, filtre: 1800, filtre2: 600, type: 'bandpass', q: 2 });
      [1319, 1568, 2093].forEach((f, i) => bip({ f, f2: f, duree: 0.14, type: 'triangle', volume: 0.07, delai: 0.07 + i * 0.05 }));
    },
    // Une meilleure main de poker : un petit arpège de machine à sous qui monte
    main() {
      [523, 659, 784, 1047, 1319].forEach((f, i) => bip({ f, f2: f, duree: 0.1, type: 'square', volume: 0.06, delai: i * 0.06 }));
      bip({ f: 1568, f2: 1568, duree: 0.3, type: 'triangle', volume: 0.07, delai: 0.32 });
    },
    // Mise posée ou gagnée : la caisse, puis une clochette
    mise() {
      souffle({ duree: 0.06, volume: 0.25, filtre: 1800, filtre2: 600, type: 'bandpass', q: 2 });
      [1047, 1319, 1568, 2093].forEach((f, i) => bip({ f, f2: f, duree: 0.12, type: 'triangle', volume: 0.07, delai: 0.06 + i * 0.05 }));
    },
    // La partie gagnée : une fanfare (un arpège qui monte, puis l'accord tenu)
    victoire() {
      [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => bip({ f, f2: f, duree: 0.12, type: 'square', volume: 0.06, delai: i * 0.09 }));
      [1047, 1319, 1568].forEach((f) => bip({ f, f2: f, duree: 0.8, type: 'triangle', volume: 0.05, delai: 0.68 }));
    },
    perdu() {
      [392, 330, 262, 196].forEach((f, i) => bip({ f, f2: f * 0.97, duree: 0.22, type: 'square', volume: 0.07, delai: i * 0.2 }));
    },
    // La machine à sous de la planque (jeu/machine.js) : le levier tiré
    // (un cliquetis qui descend) et les rouleaux qui partent
    levier() {
      souffle({ duree: 0.12, volume: 0.2, filtre: 2400, filtre2: 700, type: 'bandpass', q: 2 });
      for (let i = 0; i < 6; i++) bip({ f: 900 - i * 60, f2: 800 - i * 60, duree: 0.02, type: 'square', volume: 0.04, delai: 0.1 + i * 0.045 });
    },
    // Un rouleau qui s'arrête : un claquement sec
    rouleau() {
      bip({ f: 260, f2: 120, duree: 0.05, type: 'square', volume: 0.12 });
      souffle({ duree: 0.04, volume: 0.2, filtre: 3000, filtre2: 1500, type: 'bandpass', q: 3 });
    },
    // Le jackpot : la sonnerie de la machine (des notes qui montent, trois fois)
    jackpot() {
      for (let r = 0; r < 3; r++) [784, 988, 1175, 1568].forEach((f, i) => bip({ f, f2: f, duree: 0.08, type: 'square', volume: 0.07, delai: r * 0.3 + i * 0.06 }));
      [1047, 1319, 1568, 2093].forEach((f) => bip({ f, f2: f, duree: 0.7, type: 'triangle', volume: 0.05, delai: 0.95 }));
    },
    // Le croupier distribue : trois cartes qui claquent sur le tapis
    donne() {
      for (let i = 0; i < 3; i++) souffle({ duree: 0.05, volume: 0.22, filtre: 4200, filtre2: 1800, type: 'bandpass', q: 1.5, delai: 0.12 + i * 0.11 });
      souffle({ duree: 0.1, volume: 0.12, filtre: 2500, filtre2: 900, type: 'bandpass', q: 1 });
    },
    // Trois crânes : une descente grinçante
    maudit() {
      [330, 311, 277, 233].forEach((f, i) => bip({ f, f2: f * 0.94, duree: 0.2, type: 'sawtooth', volume: 0.05, delai: i * 0.13 }));
      bip({ f: 70, f2: 40, duree: 0.6, type: 'triangle', volume: 0.12, delai: 0.4 });
    },
    // L'écran de fin (rendu/bilan.js) : la caméra recule (un souffle grave
    // qui s'éloigne)
    bilanRecul() {
      souffle({ duree: 1.1, volume: 0.12, filtre: 900, filtre2: 160, type: 'bandpass', q: 0.9 });
      bip({ f: 55, f2: 38, duree: 1.2, type: 'sine', volume: 0.12 });
    },
    // L'image du jeu se brouille (des grésillements), puis s'éteint (un
    // claquement et le sifflement qui retombe)
    ecranCoupe() {
      for (let i = 0; i < 5; i++) souffle({ duree: 0.04 + Math.random() * 0.05, volume: 0.16, filtre: 2500 + Math.random() * 4000, type: 'bandpass', q: 2, delai: i * 0.06 + Math.random() * 0.03 });
      bip({ f: 120, f2: 60, duree: 0.05, type: 'square', volume: 0.05, delai: 0.12 });
      bip({ f: 200, f2: 40, duree: 0.12, type: 'triangle', volume: 0.2, delai: 0.33 });
      bip({ f: 7600, f2: 3000, duree: 0.25, type: 'sine', volume: 0.012, delai: 0.35 });
    },
    // Le terminal qui s'ouvre (un claquement sourd, puis le sifflement aigu
    // de la haute tension)
    tubeAllume() {
      bip({ f: 90, f2: 45, duree: 0.14, type: 'triangle', volume: 0.22 });
      souffle({ duree: 0.1, volume: 0.18, filtre: 3000, filtre2: 800, type: 'bandpass', q: 1.2 });
      bip({ f: 7800, f2: 7600, duree: 0.6, type: 'sine', volume: 0.015, delai: 0.08 });
    },
    // Une ligne du bilan qui s'écrit : un bip de terminal
    bilanLigne() {
      bip({ f: 1320, f2: 1320, duree: 0.035, type: 'square', volume: 0.04 });
    },
    // Le rang qui tombe : un coup de tampon, puis un accord
    bilanRang() {
      bip({ f: 140, f2: 55, duree: 0.16, type: 'triangle', volume: 0.28 });
      souffle({ duree: 0.08, volume: 0.3, filtre: 1400, filtre2: 300 });
      [523, 784, 1047].forEach((f, i) => bip({ f, f2: f, duree: 0.35, type: 'square', volume: 0.045, delai: 0.12 + i * 0.03 }));
    },
    // Mallette : elle glisse sur le sol, s'arrête d'un coup (bruit sourd), les
    // fermoirs claquent, elle se referme
    malletteGlisse() {
      // Frottement qui ralentit (le bruit descend), un léger grondement dessous
      souffle({ duree: 0.42, volume: 0.16, filtre: 2600, filtre2: 500, type: 'bandpass', q: 1.6 });
      souffle({ duree: 0.42, volume: 0.1, filtre: 260, filtre2: 120 });
      bip({ f: 70, f2: 50, duree: 0.38, type: 'triangle', volume: 0.05 });
    },
    malletteTombe() {
      bip({ f: 110, f2: 50, duree: 0.12, type: 'triangle', volume: 0.25 });
      souffle({ duree: 0.12, volume: 0.35, filtre: 900, filtre2: 200 });
    },
    malletteOuvre() {
      bip({ f: 1800, f2: 1200, duree: 0.02, type: 'square', volume: 0.06 });
      bip({ f: 1700, f2: 1100, duree: 0.02, type: 'square', volume: 0.06, delai: 0.07 });
      souffle({ duree: 0.35, volume: 0.08, filtre: 500, filtre2: 1600, type: 'bandpass', q: 2, delai: 0.1 });
    },
    malletteFerme() {
      souffle({ duree: 0.08, volume: 0.25, filtre: 1200, filtre2: 300 });
      bip({ f: 1500, f2: 1000, duree: 0.02, type: 'square', volume: 0.06, delai: 0.09 });
      bip({ f: 1400, f2: 900, duree: 0.02, type: 'square', volume: 0.06, delai: 0.14 });
    },
    // Soin utilisé : un « pschhh » et deux notes qui montent
    soin() {
      souffle({ duree: 0.3, volume: 0.15, filtre: 6000, filtre2: 3000, type: 'highpass', q: 0.7 });
      [660, 990].forEach((f, i) => bip({ f, f2: f, duree: 0.09, type: 'triangle', volume: 0.07, delai: 0.12 + i * 0.08 }));
    },
    jeter: () => souffle({ duree: 0.1, volume: 0.2, filtre: 700, filtre2: 200 }),
    changeArme() {
      bip({ f: 700, f2: 500, duree: 0.04, volume: 0.07 });
      bip({ f: 500, f2: 900, duree: 0.05, volume: 0.07, delai: 0.07 });
    },
  };
}
