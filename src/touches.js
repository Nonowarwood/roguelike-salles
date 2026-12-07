// Touches configurables : chaque action a deux touches (principale et
// secondaire). Une « touche » est un event.code du clavier (KeyW, Space…) ou
// un bouton de souris (SourisGauche, SourisDroite, SourisMilieu). Les choix
// sont gardés dans ce navigateur. Le clavier se lit par position physique
// (KeyW = Z en AZERTY) ; le nom affiché vient de la disposition du joueur.

export const ACTIONS = [
  { id: 'haut', nom: 'HAUT', defaut: ['KeyW', 'ArrowUp'] },
  { id: 'bas', nom: 'BAS', defaut: ['KeyS', 'ArrowDown'] },
  { id: 'gauche', nom: 'GAUCHE', defaut: ['KeyA', 'ArrowLeft'] },
  { id: 'droite', nom: 'DROITE', defaut: ['KeyD', 'ArrowRight'] },
  { id: 'tir', nom: 'TIRER', defaut: ['SourisGauche', null] },
  { id: 'roulade', nom: 'ROULADE', defaut: ['SourisDroite', 'Space'] },
  { id: 'recharge', nom: 'RECHARGER', defaut: ['KeyR', null] },
  { id: 'armeSuivante', nom: 'ARME SUIVANTE', defaut: ['KeyE', null] },
  { id: 'armePrecedente', nom: 'ARME PRÉCÉDENTE', defaut: ['KeyQ', null] },
  { id: 'de', nom: 'LANCER LE DÉ', defaut: ['KeyF', null] },
  { id: 'mallette', nom: 'MALLETTE', defaut: ['Tab', 'KeyI'] }, // (prend aussi l'objet à portée)
  { id: 'couteau', nom: 'COUTEAU', defaut: ['KeyV', null] }, // (frappe, pare ; à l'établi : le répare)
  { id: 'soin', nom: 'SE SOIGNER', defaut: ['KeyC', null] }, // (un soin de la mallette, sans l'ouvrir)
  { id: 'carte', nom: 'CARTE', defaut: ['Semicolon', null] }, // (la carte de l'étage : voyage rapide ; M en AZERTY)
];

// Touches réservées (pause, aide, réglages) : on ne peut pas les attribuer.
export const RESERVEES = new Set(['Escape', 'KeyP', 'F1', 'F2', 'KeyH', 'KeyN', 'NumpadAdd', 'NumpadSubtract', 'Numpad0', 'Equal', 'Minus', 'Digit0', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9']);

const CLE = 'roguelike-salles-touches';

export function creerTouches() {
  const liaisons = Object.fromEntries(ACTIONS.map((a) => [a.id, [...a.defaut]]));
  try {
    const lu = JSON.parse(localStorage.getItem(CLE) || 'null');
    if (lu) for (const a of ACTIONS) if (Array.isArray(lu[a.id])) liaisons[a.id] = [lu[a.id][0] ?? null, lu[a.id][1] ?? null];
  } catch {
    /* rien de gardé */
  }
  const sauver = () => {
    try {
      localStorage.setItem(CLE, JSON.stringify(liaisons));
    } catch {
      /* pas de stockage */
    }
  };

  // Attribue `code` à l'emplacement `place` (0 ou 1) de l'action : s'il servait
  // déjà ailleurs, il y est retiré (une touche = une action).
  function lier(id, place, code) {
    for (const a of ACTIONS) for (let k = 0; k < 2; k++) if (liaisons[a.id][k] === code) liaisons[a.id][k] = null;
    liaisons[id][place] = code;
    sauver();
  }
  function effacer(id, place) {
    liaisons[id][place] = null;
    sauver();
  }
  function reinitialiser() {
    for (const a of ACTIONS) liaisons[a.id] = [...a.defaut];
    sauver();
  }
  return { liaisons, lier, effacer, reinitialiser };
}

// Nom court d'une touche pour l'affichage (majuscules, sans accent).
const NOMS = {
  Space: 'ESPACE',
  Enter: 'ENTREE',
  NumpadEnter: 'ENTREE',
  Backspace: 'RETOUR',
  Tab: 'TAB',
  Escape: 'ECHAP',
  Delete: 'SUPPR',
  Insert: 'INSER',
  Home: 'DEBUT',
  End: 'FIN',
  PageUp: 'PG H',
  PageDown: 'PG B',
  CapsLock: 'MAJ',
  ShiftLeft: 'SHIFT',
  ShiftRight: 'SHIFT',
  ControlLeft: 'CTRL',
  ControlRight: 'CTRL',
  AltLeft: 'ALT',
  AltRight: 'ALTGR',
  MetaLeft: 'CMD',
  MetaRight: 'CMD',
  SourisGauche: 'CLIC G',
  SourisDroite: 'CLIC D',
  SourisMilieu: 'CLIC M',
};

export function nomTouche(code, disposition) {
  if (!code) return '';
  if (NOMS[code]) return NOMS[code];
  const lettre = disposition.get(code);
  if (lettre && lettre.trim()) return lettre.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad\d$/.test(code)) return 'PAV' + code.slice(6);
  if (/^F\d+$/.test(code)) return code;
  if (code.startsWith('Arrow')) return code.slice(5).toUpperCase();
  return code.toUpperCase().slice(0, 6);
}
