// Les tenues du héros (choisies au porte-manteau de la planque : jeu/planque.js,
// j.skin). Elles sont fabriquées au chargement à partir des planches du pack
// Dicehead (aucune image en plus) :
//  - commando : un clin d'œil aux espions des jeux d'infiltration ; le
//    haut-de-forme retiré, un bandeau noir noué sur le haut du dé (ses deux
//    pans flottent derrière la tête), le costume violet passé en treillis
//    olive tacheté, la cravate en sangle kaki.
//
// tenueCommando travaille sur des pixels bruts (RGBA) : elle sert au jeu
// (planchesTenues) et se teste hors du navigateur.

const K = [46, 34, 47]; // le contour sombre du pack
const W = [255, 255, 255]; // le liseré blanc (et la face blanche du dé)
const VIOLET = [144, 94, 169];
const VIOLET_SOMBRE = [107, 62, 117];
const ROUGE = [232, 59, 59];

export const COMMANDO = {
  clair: [111, 124, 60], // treillis
  sombre: [74, 84, 40],
  tache: [52, 60, 30], // taches du camouflage
  col: [143, 153, 88], // le col de la chemise
  sangle: [160, 134, 82], // la cravate devenue sangle
  bandeau: [62, 70, 104], // le bandeau, bleu nuit (pas le noir du contour)
  bandeauOmbre: [36, 40, 66],
};

const pareil = (d, o, c) => d[o] === c[0] && d[o + 1] === c[1] && d[o + 2] === c[2];

// data : RGBA (largeur L) ; planche de cases cl × cl ; directions : la
// direction de chaque ligne de cases ('face', 'dos', 'gauche', 'droite')
export function tenueCommando(data, L, H, cl, directions, C = COMMANDO) {
  const d = new Uint8ClampedArray(data);
  recaler(d);
  for (let cy = 0; cy * cl < H; cy++)
    for (let cx = 0; cx * cl < L; cx++) caseCommando(d, L, cx * cl, cy * cl, cl, directions[cy] ?? 'face', cx, C);
  return d;
}

// Les couleurs du pack, et le recalage : certains navigateurs (Brave, contre
// le pistage) brouillent d'un cran les pixels relus d'une toile ; chaque
// pixel revient à la couleur du pack la plus proche (l'opacité à 0 ou 255),
// sans quoi rien ne se reconnaît (le chapeau resterait, sans bandeau)
const PACK = [K, W, VIOLET, VIOLET_SOMBRE, ROUGE, [199, 220, 208], [127, 112, 138]];
function recaler(d) {
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) {
      d[i + 3] = 0;
      continue;
    }
    d[i + 3] = 255;
    let mieux = null;
    let ecart = 3 * 24 * 24; // (au-delà : une couleur d'ailleurs, laissée telle quelle)
    for (const c of PACK) {
      const e = (d[i] - c[0]) ** 2 + (d[i + 1] - c[1]) ** 2 + (d[i + 2] - c[2]) ** 2;
      if (e < ecart) {
        ecart = e;
        mieux = c;
      }
    }
    if (mieux) [d[i], d[i + 1], d[i + 2]] = mieux;
  }
}

function caseCommando(d, L, x0, y0, cl, dir, image, C) {
  const o = (x, y) => ((y0 + y) * L + x0 + x) * 4;
  const dedans = (x, y) => x >= 0 && y >= 0 && x < cl && y < cl;
  const plein = (x, y) => dedans(x, y) && d[o(x, y) + 3] > 0;
  const est = (x, y, c) => plein(x, y) && pareil(d, o(x, y), c);
  const poser = (x, y, c) => {
    if (!dedans(x, y)) return;
    const i = o(x, y);
    d[i] = c[0];
    d[i + 1] = c[1];
    d[i + 2] = c[2];
    d[i + 3] = 255;
  };
  const effacer = (x, y) => dedans(x, y) && (d[o(x, y) + 3] = 0);
  const V8 = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
  const V4 = [[0, -1], [-1, 0], [1, 0], [0, 1]];

  // 1. Le chapeau : un morceau de contour sombre qui ne touche que du blanc
  // (son liseré), plus gros qu'un point du dé ; on l'efface avec son liseré
  const vu = new Uint8Array(cl * cl);
  const chapeaux = [];
  for (let y = 0; y < cl; y++)
    for (let x = 0; x < cl; x++) {
      if (vu[y * cl + x] || !est(x, y, K)) continue;
      const morceau = [];
      let blancSeul = true;
      let dehors = false; // (son liseré touche le vide : un point du dé, non)
      const pile = [[x, y]];
      vu[y * cl + x] = 1;
      while (pile.length) {
        const [px, py] = pile.pop();
        morceau.push([px, py]);
        for (const [dx, dy] of V4) {
          const nx = px + dx;
          const ny = py + dy;
          if (!plein(nx, ny)) continue;
          if (est(nx, ny, K)) {
            if (!vu[ny * cl + nx]) {
              vu[ny * cl + nx] = 1;
              pile.push([nx, ny]);
            }
          } else if (!est(nx, ny, W)) blancSeul = false;
          else if (V8.some(([ex, ey]) => !plein(nx + ex, ny + ey))) dehors = true;
        }
      }
      // (un point du dé fait 4 px et ne touche que la face : pas assez gros)
      if (blancSeul && dehors && morceau.length >= 8 && morceau.length <= 40) chapeaux.push(morceau);
    }
  // (où était le chapeau : le haut de la tête, pour poser le bandeau)
  let chapeauY = null;
  if (chapeaux.length) {
    const tous = chapeaux.flat();
    chapeauY = tous.reduce((t, [, y]) => t + y, 0) / tous.length;
  }
  const liseré = new Set();
  for (const morceau of chapeaux)
    for (const [x, y] of morceau) {
      effacer(x, y);
      for (const [dx, dy] of V8) if (est(x + dx, y + dy, W)) liseré.add((y + dy) * cl + x + dx);
    }
  // (le liseré du chapeau part, sauf là où il borde encore autre chose)
  for (const k of liseré) {
    const x = k % cl;
    const y = (k - x) / cl;
    if (!V8.some(([dx, dy]) => plein(x + dx, y + dy) && !est(x + dx, y + dy, W))) effacer(x, y);
  }

  // 2. Le treillis : violet → olive, avec des taches ; la cravate → sangle ;
  // le blanc pris dans le corps (le col) → col olive clair. Le corps : sous
  // la dernière rangée pleine de contour du dé
  // Le dé : une rangée pleine de contour (son bord du haut ou du bas), puis
  // ses deux côtés suivis vers le haut et vers le bas (le corps en cache
  // parfois un bord pendant la roulade)
  let hautDe = -1;
  let basDe = -1;
  let gaucheDe = 0;
  let droiteDe = 0;
  for (let y = 0; y < cl && hautDe < 0; y++) {
    let n = 0;
    for (let x = 0; x < cl; x++) {
      n = est(x, y, K) ? n + 1 : 0;
      if (n >= 11 && !est(x + 1, y, K)) {
        gaucheDe = x - n + 1;
        droiteDe = x;
        hautDe = basDe = y;
        break;
      }
    }
  }
  const cotes = (y) => est(gaucheDe, y, K) && est(droiteDe, y, K);
  if (hautDe >= 0) {
    while (hautDe > 0 && cotes(hautDe - 1)) hautDe--;
    while (basDe < cl - 1 && cotes(basDe + 1)) basDe++;
  }
  const auBord = (x, y) => V8.some(([dx, dy]) => !plein(x + dx, y + dy));
  const costume = (x, y) => est(x, y, VIOLET) || est(x, y, VIOLET_SOMBRE) || est(x, y, ROUGE);
  // (le col : du blanc sous un dé dont on voit les deux bords, contre le
  // costume ; sinon c'est la face du dé, que le corps cache en partie)
  const deEntier = hautDe >= 0 && basDe - hautDe >= 7;
  const col = [];
  for (let y = 0; y < cl; y++)
    for (let x = 0; x < cl; x++)
      if (deEntier && y > basDe && est(x, y, W) && !auBord(x, y) && V8.some(([dx, dy]) => costume(x + dx, y + dy))) col.push([x, y]);
  for (let y = 0; y < cl; y++)
    for (let x = 0; x < cl; x++) {
      if (est(x, y, VIOLET)) poser(x, y, (x * 5 + y * 3 + image) % 9 === 0 || (x * 2 + y * 7) % 13 === 0 ? C.tache : C.clair);
      else if (est(x, y, VIOLET_SOMBRE)) poser(x, y, (x * 3 + y * 5) % 8 === 0 ? C.tache : C.sombre);
      else if (est(x, y, ROUGE)) poser(x, y, C.sangle);
    }
  for (const [x, y] of col) poser(x, y, C.col);
  // (couleurs du costume, maintenant olive)
  const habit = (x, y) => [C.clair, C.sombre, C.tache, C.sangle, C.col].some((c) => est(x, y, c));

  // 3. Le bandeau, toujours visible, sur le front : deux rangées bleu nuit,
  // un pixel sous le bord du dé qui portait le chapeau (le blanc du dé
  // au-dessus : sinon on dirait une calotte) (le haut de la tête : en bas quand il est la
  // tête en bas pendant la roulade), puis les pans, derrière la tête
  if (!deEntier || !est(gaucheDe, hautDe + 3, K) || !est(droiteDe, hautDe + 3, K)) return;
  let corpsDessus = false;
  for (let y = 0; y < hautDe; y++) for (let x = 0; x < cl; x++) if (habit(x, y)) corpsDessus = true;
  const renverse = chapeauY != null ? chapeauY > basDe : corpsDessus;
  // (dé debout sans rien au-dessus : seulement son liseré ; certaines images
  // de la roulade ont le chapeau collé au dé, que l'étape 1 ne sépare pas)
  if (!renverse && !corpsDessus)
    for (let y = 0; y < hautDe; y++)
      for (let x = 0; x < cl; x++) {
        if (y === hautDe - 1 && x >= gaucheDe && x <= droiteDe) poser(x, y, W);
        else effacer(x, y);
      }
  // (k : rangée du bandeau, comptée depuis le bord du haut de la tête)
  const bord = renverse ? basDe : hautDe;
  const sens = renverse ? -1 : 1;
  const rang = (k) => bord + sens * k;
  for (const k of [2, 3]) for (let x = gaucheDe + 1; x < droiteDe; x++) poser(x, rang(k), k === 2 ? C.bandeau : C.bandeauOmbre);
  const flotte = image % 2; // (les pans battent d'une image à l'autre)
  const pans = [];
  if (dir === 'dos' && !renverse) {
    // le nœud au milieu de la nuque, les pans qui pendent
    const m = Math.floor((gaucheDe + droiteDe) / 2);
    pans.push([m, rang(4)], [m + 1, rang(4)], [m - 1, rang(5)], [m + 2, rang(5)], [m - 1, rang(6 + flotte)], [m + 2, rang(6)]);
  } else {
    // vers la droite de l'image (face, ou tourné vers la gauche), sinon la gauche
    const s = dir === 'droite' ? -1 : 1;
    const x = s > 0 ? droiteDe : gaucheDe;
    pans.push([x + s, rang(2)], [x + 2 * s, rang(2 + flotte)], [x + 3 * s, rang(3 + flotte)]);
    pans.push([x + s, rang(3)], [x + 2 * s, rang(4)], [x + 3 * s, rang(5 - flotte)]);
  }
  // (sur le dos, le nœud est sur la face du dé ; sur le côté, les pans sortent
  // du dé : cernés de contour, puis du liseré blanc)
  for (const [x, y] of pans) poser(x, y, C.bandeau);
  if (dir !== 'dos' || renverse) for (const [x, y] of pans) for (const [dx, dy] of V4) if (dedans(x + dx, y + dy) && !plein(x + dx, y + dy)) poser(x + dx, y + dy, K);
  // leur liseré blanc, comme tout le reste
  for (const [x, y] of pans) for (const [dx, dy] of V4) if (dedans(x + dx, y + dy) && !plein(x + dx, y + dy)) poser(x + dx, y + dy, W);
}

// Les planches du héros dans chaque tenue : { commando: { repos, marche,
// roulade } } (des toiles), d'après img (CONFIG.joueur.planches)
export function planchesTenues(img, cfgJoueur) {
  const cl = cfgJoueur.case;
  const tenue = {};
  for (const pl of Object.values(cfgJoueur.planches)) {
    const im = img[pl.image];
    const c = document.createElement('canvas');
    c.width = im.width;
    c.height = im.height;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, 0);
    const D = g.getImageData(0, 0, im.width, im.height);
    const directions = [];
    for (const [dir, ligne] of Object.entries(pl.lignes)) directions[ligne] = dir;
    D.data.set(tenueCommando(D.data, im.width, im.height, cl, directions));
    g.putImageData(D, 0, 0);
    tenue[pl.image] = c;
  }
  return { commando: tenue };
}
