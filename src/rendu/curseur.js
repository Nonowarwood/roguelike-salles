// Curseur des menus, en pixels (le jeu, lui, dessine son viseur) : une flèche,
// une main qui pointe quand la souris est sur quelque chose de cliquable, et
// un petit enfoncement quand on clique. Dessiné sur la toile, donc agrandi
// comme le reste (gros pixels nets), à la place du curseur du système.

const COULEURS = { '#': '#0a070d', W: '#ffffff', g: '#b8b5b9' };

function motif(lignes) {
  const c = document.createElement('canvas');
  c.width = Math.max(...lignes.map((l) => l.length));
  c.height = lignes.length;
  const g = c.getContext('2d');
  lignes.forEach((l, y) => {
    for (let x = 0; x < l.length; x++) {
      if (!COULEURS[l[x]]) continue;
      g.fillStyle = COULEURS[l[x]];
      g.fillRect(x, y, 1, 1);
    }
  });
  return c;
}

// [image, point chaud x, y]
const FLECHE = [
  motif([
    '#.........',
    '##........',
    '#W#.......',
    '#WW#......',
    '#WWW#.....',
    '#WWWW#....',
    '#WWWWW#...',
    '#WWWWWW#..',
    '#WWWWWgg#.',
    '#WWWWg####',
    '#WW#Wg#...',
    '#W#.#Wg#..',
    '##..#Wg#..',
    '.....##...',
  ]),
  0,
  0,
];
const MAIN = [
  motif([
    '.....##......',
    '....#WW#.....',
    '....#WW#.....',
    '....#WW###...',
    '....#WW#WW##.',
    '.##.#WW#WW#W#',
    '#WW##WWWWWWW#',
    '#WWW#WWWWWWg#',
    '.#WWWWWWWWWg#',
    '..#WWWWWWWWg#',
    '...#WWWWWWg#.',
    '....#WWWWgg#.',
    '....#######..',
  ]),
  5,
  0,
];

// x, y : la souris en pixels de la toile ; survol : sur un élément cliquable ;
// appui : bouton gauche tenu ; alpha : fondu du menu.
export function dessinerCurseur(ctx, x, y, survol, appui, alpha = 1) {
  const [im, hx, hy] = survol ? MAIN : FLECHE;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = alpha;
  ctx.drawImage(im, Math.floor(x) - hx, Math.floor(y) - hy + (appui ? 1 : 0));
  ctx.restore();
}
