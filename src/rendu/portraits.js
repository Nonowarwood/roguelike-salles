// Les portraits du briefing (rendu/briefing.js) : 32 × 32 px, dans le style
// de bustes en pixel art que l'utilisateur a choisi (pas de contour, des
// aplats de 2 ou 3 tons par matière, la lumière d'en haut à gauche, une
// petite palette chaude et sourde, le buste coupé par le cadre). Originaux,
// pour ce jeu : générés par IA (portraits-ia/), puis ramenés sur une vraie
// grille de 32 × 32 (recadrés, couleurs regroupées, une couleur par case).
//  - dame : la Dame de Pique, celle qui envoie l'agent (lunettes noires, carré
//    à frange, rouge à lèvres) ; dameParle : sa bouche ouverte ;
//  - agent : Dicehead, le héros (la tête de dé de trois quarts, le
//    haut-de-forme penché au ruban rouge, le costume violet, la cravate).

// Le filtre de l'écran : chaque couleur passe sur une rampe de vert (du
// presque noir au vert pâle), choisie à la main pour garder les contrastes
// (la peau claire, les lèvres plus sombres, le dé blanc, les points noirs)
const RAMPE = ['#0a1f13', '#10331f', '#17492c', '#1f6a3e', '#2a9354', '#3dc46f', '#6ff59a', '#c4ffd8'];

// Par lettre : [vraie couleur, cran sur la rampe de vert]
const PALETTES = {
  dame: {
    K: ['#332236', 1],
    k: ['#4d314a', 2],
    B: ['#322b43', 1],
    N: ['#3f395b', 2],
    S: ['#9e5646', 3],
    s: ['#c8785b', 4],
    L: ['#e5996d', 5],
    r: ['#a22738', 3],
    w: ['#ead3c3', 7],
    g: ['#caaaa3', 6],
    e: ['#8c727f', 6],
  },
  agent: {
    K: ['#341d36', 0],
    B: ['#3a223c', 1],
    k: ['#412745', 1],
    h: ['#522f51', 2],
    p: ['#5a355d', 3],
    R: ['#8e283d', 3],
    r: ['#b83649', 4],
    G: ['#ad929d', 5],
    g: ['#d3c0c2', 6],
    w: ['#faefe7', 7],
  },
};

const DESSINS = {
  dame: {
    palette: 'dame',
    lignes: [
      '              kkkkk             ',
      '            kkkkkkkkkk          ',
      '          kkkkkKKkKKkkkk        ',
      '          kkkkKKKkKKKkkkk       ',
      '         kkkkKKKKKKKKKKKk       ',
      '        kkkkkKKKKKKkKKKKkk      ',
      '       kkkKKkKKKkkKkKKKkKk      ',
      '       kkKKKKKKKKKKKKKKkKK      ',
      '       kkKKKKKKSLKKKKKKkKK      ',
      '       kkKKKKKKssBkLLLLSK       ',
      '       kKKKKKKKKKKKKsLLSKK      ',
      '      kkKKKsKKSsKeKKKKKKKK      ',
      '     kkKKKsSKKLLKKKKKLKKKK      ',
      '     kkKKKsLssLLLKKKsLKKKk      ',
      '     kkKKKKSSssLLLLLLLsSKk      ',
      '     kKKKKKKKssLLLLLLLLKKk      ',
      '     kKKKKkKKSsLLLLLrrLKKkk     ',
      '     kKKKKkKKSSLLLLLLLLKKkk     ',
      '      KKKKkKKssSSLLLLLKKKkK     ',
      '       KKKkkKsssSSSsLLKKKkK     ',
      '            KKLssSSSKKKKKk      ',
      '             SLLssSSg           ',
      '            ggLLLssggg          ',
      '           wwSLLLssgggN         ',
      '       NNKNwwSsLLLwwggKN        ',
      '     NNNNNNwwSsLLLwwwwKNNNN     ',
      '  NNNNNBBNwwwSsLswwwwwKKNNNNNN  ',
      '  NNNNNBNwwKwSsLLweKKwKKBNBNNNN ',
      ' NNNNNBBKBKKgwLLLggBBBBBBKBNBNN ',
      'NNKKNBBKNNNKgwSLgwwBBLLBBKBBBNN ',
      'NNKKKBBNNNNwwwsgwwBBBBBBBKBBBNNN',
      'NNKKKBBKNNNwwwgwwwBBBBBBKKBBBBNN',
    ],
  },
  dameParle: {
    palette: 'dame',
    lignes: [
      '              kkkkk             ',
      '            kkkkkkkkkk          ',
      '          kkkkkKKkKKkkkk        ',
      '          kkkkKKKkKKKkkkk       ',
      '         kkkkKKKKKKKKKKKk       ',
      '        kkkkkKKKKKKkKKKKkk      ',
      '       kkkKKkKKKkkKkKKKkKk      ',
      '       kkKKKKKKKKKKKKKKkKK      ',
      '       kkKKKKKKSLKKKKKKkKK      ',
      '       kkKKKKKKssBkLLLLSK       ',
      '       kKKKKKKKKKKKKsLLSKK      ',
      '      kkKKKsKKSsKeKKKKKKKK      ',
      '     kkKKKsSKKLLKKKKKLKKKK      ',
      '     kkKKKsLssLLLKKKsLKKKk      ',
      '     kkKKKKSSssLLLLLLLsSKk      ',
      '     kKKKKKKKssLLLLLLLLKKk      ',
      '     kKKKKkKKSsLLLLLrrLKKkk     ',
      '     kKKKKkKKSSLLLLLKKLKKkk     ',
      '      KKKKkKKssSSLLLLLKKKkK     ',
      '       KKKkkKsssSSSsLLKKKkK     ',
      '            KKLssSSSKKKKKk      ',
      '             SLLssSSg           ',
      '            ggLLLssggg          ',
      '           wwSLLLssgggN         ',
      '       NNKNwwSsLLLwwggKN        ',
      '     NNNNNNwwSsLLLwwwwKNNNN     ',
      '  NNNNNBBNwwwSsLswwwwwKKNNNNNN  ',
      '  NNNNNBNwwKwSsLLweKKwKKBNBNNNN ',
      ' NNNNNBBKBKKgwLLLggBBBBBBKBNBNN ',
      'NNKKNBBKNNNKgwSLgwwBBLLBBKBBBNN ',
      'NNKKKBBNNNNwwwsgwwBBBBBBBKBBBNNN',
      'NNKKKBBKNNNwwwgwwwBBBBBBKKBBBBNN',
    ],
  },
  agent: {
    palette: 'agent',
    lignes: [
      '                hhB             ',
      '                hhhhBB          ',
      '                hhhhBBBK        ',
      '               hhhBBBBBKK       ',
      '               KhhBBBBKK        ',
      '           hhh rrBBBBBKK        ',
      '           KKhhhrrRRRRKK        ',
      '           gKKhhhBRRRRKK        ',
      '        wwgggKKKhhhhKKKKK       ',
      '      wwwwgggggKKKhhBkkkKK      ',
      '      wwwwwwwwwggKKKBkkkKK      ',
      '      wwkkwwwwwwggggGGGG        ',
      '      wwkkkwwwwwwwGGGGGG        ',
      '      wwkkkwwwwwwGGGGGGG        ',
      '      wwkkwwwwwwwGGGGGGG        ',
      '      wwwwwwkkwwwGGGGkGG        ',
      '      wwwwwkkkwwwGGGkkGG        ',
      '      wwwwwwkkwwwGGGkkGG        ',
      '      wwwwwwwwwwwGGGGkGG        ',
      '      wwwwwwwwkkwGGGGGGG        ',
      '      wwwwwwwwkkkgGGGGG         ',
      '       wwwwwwwkkwgGGGG          ',
      '        wwwwwwwwwgGGKB          ',
      '        BBKKkkgwwGkBGB          ',
      '       pBBphgkkkkkggGBB         ',
      '     ppppppwgGrrRgggGKkkK       ',
      '   ppppkppwwgKrrRwwwKKkkKKk     ',
      '  ppppkpppwgKKrhgwwwKkkkKKkppp  ',
      ' pppkkKppKwKKrRRgwwKKkkkKKkpppk ',
      ' ppkkppppKKKrrRRKwGKkkKKKkkpkkK ',
      'ppkkkppBppKKrrRRKKKkkkKKKkkpkkKK',
      'ppkKkkppppKKrrRKKKkkkkkKkkkkkkKK',
    ],
  },
};

const cache = new Map();
// Le portrait `nom` en toile (32 × 32, fond transparent), passé au vert de
// l'écran (couleurs : les vraies couleurs) ; parle : la bouche ouverte (s'il
// en a une)
export function portrait(nom, parle = false, couleurs = false) {
  const dessin = parle && DESSINS[`${nom}Parle`] ? `${nom}Parle` : nom;
  const cle = `${dessin}|${couleurs ? 1 : 0}`;
  if (cache.has(cle)) return cache.get(cle);
  const { palette, lignes } = DESSINS[dessin];
  const P = PALETTES[palette];
  const c = document.createElement('canvas');
  c.width = lignes[0].length;
  c.height = lignes.length;
  const g = c.getContext('2d');
  lignes.forEach((l, y) =>
    [...l].forEach((ch, x) => {
      if (ch === ' ') return;
      g.fillStyle = couleurs ? P[ch][0] : RAMPE[P[ch][1]];
      g.fillRect(x, y, 1, 1);
    }),
  );
  cache.set(cle, c);
  return c;
}
