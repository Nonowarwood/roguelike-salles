// Clavier et souris. Le déplacement lit la position physique des touches
// (event.code) : KeyW/KeyA/KeyS/KeyD tombent sur Z/Q/S/D en AZERTY et sur
// W/A/S/D en QWERTY. La souris est rendue en pixels de l'écran du jeu (la
// petite toile), le jeu la passe ensuite en coordonnées du monde.

export function creerEntrees(toile, surTouche) {
  const enfoncees = new Set();
  const BLOQUER = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'F1', 'F2', 'Tab', 'Backspace']);
  // Appuis depuis la dernière image (pour ne rater aucun clic, même très bref).
  const appuis = new Set();
  const souris = { x: 0, y: 0, gauche: false, droit: false, dansFenetre: false };

  window.addEventListener('keydown', (e) => {
    if (BLOQUER.has(e.code)) e.preventDefault();
    enfoncees.add(e.code);
    if (!e.repeat) {
      appuis.add(e.code);
      surTouche?.(e.code, e.key);
    }
  });
  window.addEventListener('keyup', (e) => enfoncees.delete(e.code));
  window.addEventListener('blur', () => {
    enfoncees.clear();
    souris.gauche = souris.droit = false;
  });

  function placer(e) {
    const r = toile.getBoundingClientRect();
    souris.x = ((e.clientX - r.left) / r.width) * toile.width;
    souris.y = ((e.clientY - r.top) / r.height) * toile.height;
    souris.dansFenetre = true;
  }
  window.addEventListener('pointermove', placer);
  // Les boutons de souris comptent comme des touches (SourisGauche,
  // SourisDroite, SourisMilieu) : on peut les attribuer à n'importe quelle action.
  const BOUTONS = ['SourisGauche', 'SourisMilieu', 'SourisDroite'];
  window.addEventListener('pointerdown', (e) => {
    placer(e);
    const code = BOUTONS[e.button];
    if (!code) return;
    if (e.button === 1) e.preventDefault(); // pas de défilement automatique au clic molette
    if (e.button === 0) souris.gauche = true;
    if (e.button === 2) souris.droit = true;
    enfoncees.add(code);
    appuis.add(code);
    surTouche?.(code);
  });
  window.addEventListener('pointerup', (e) => {
    if (e.button === 0) souris.gauche = false;
    if (e.button === 2) souris.droit = false;
    enfoncees.delete(BOUTONS[e.button]);
  });
  window.addEventListener('contextmenu', (e) => e.preventDefault());
  // Molette : un cran = une arme (les pavés tactiles envoient beaucoup de petits deltas)
  let molette = 0;
  let cumul = 0;
  window.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      cumul += e.deltaY;
      if (Math.abs(cumul) >= 40) {
        molette += Math.sign(cumul);
        cumul = 0;
      }
    },
    { passive: false },
  );
  document.addEventListener('pointerleave', () => (souris.dansFenetre = false));

  const une = (a, b) => enfoncees.has(a) || enfoncees.has(b);
  return {
    souris,
    x: () => (une('KeyD', 'ArrowRight') ? 1 : 0) - (une('KeyA', 'ArrowLeft') ? 1 : 0),
    y: () => (une('KeyS', 'ArrowDown') ? 1 : 0) - (une('KeyW', 'ArrowUp') ? 1 : 0),
    enfoncee: (code) => enfoncees.has(code),
    // Vrai si la touche (ou 'SourisGauche' / 'SourisDroite') a été enfoncée depuis la dernière image.
    appui: (code) => appuis.has(code),
    // Crans de molette depuis la dernière image (+1 vers le bas)
    molette: () => {
      const m = molette;
      molette = 0;
      return Math.sign(m);
    },
    finImage: () => appuis.clear(),
  };
}
