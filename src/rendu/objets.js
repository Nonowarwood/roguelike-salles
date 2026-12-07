// Petits dessins des objets de la mallette (jeu/mallette.js) : les soins et
// l'extension de mallette, les accessoires d'arme, au sol comme dans la mallette.

function motif(lignes, couleurs) {
  const c = document.createElement('canvas');
  c.width = Math.max(...lignes.map((l) => l.length));
  c.height = lignes.length;
  const g = c.getContext('2d');
  lignes.forEach((l, y) => {
    for (let x = 0; x < l.length; x++) {
      if (!couleurs[l[x]]) continue;
      g.fillStyle = couleurs[l[x]];
      g.fillRect(x, y, 1, 1);
    }
  });
  return c;
}

const NOIR = '#0a070d';
// Couleurs des accessoires d'arme : métal (m, M clair, k sombre, a, A acier),
// bois (w, W clair, v sombre), verre (g, G reflet), point rouge (r, R),
// laiton (o), tirette (t), trou du canon (n)
const COUL_ACC = { '#': NOIR, n: NOIR, m: '#3a3f4a', M: '#6b7384', k: '#252a33', a: '#9aa3b4', A: '#c9d0dc', w: '#7a4a2a', W: '#a8683c', v: '#4e2e1a', g: '#2f6f9a', G: '#9fd8ff', r: '#ff2a3a', R: '#ffd0d4', o: '#d9a441', t: '#ff8a2a' };

export const IMAGES_SOINS = {
  // Bombe de soin : verte, étiquette blanche à croix rouge
  spray: motif(
    ['..####..', '..#mm#..', '...##...', '.######.', '#gGgggg#', '#gGgggg#', '#gGgggg#', '#wwwwww#', '#wwrrww#', '#wrrrrw#', '#wwrrww#', '#wwwwww#', '#gGgggg#', '#gGgggg#', '#gggggg#', '.######.'],
    { '#': NOIR, m: '#b9c6bf', g: '#2f8f5b', G: '#6fd39a', w: '#f1efe6', r: '#e0464f' },
  ),
  // Trousse : boîte blanche à poignée, grande croix rouge
  trousse: motif(
    ['....######....', '....#....#....', '##############', '#WWWWWWWWWWWW#', '#wwwwwrrwwwww#', '#wwwwwrrwwwww#', '#wwwrrrrrrwww#', '#wwwrrrrrrwww#', '#wwwwwrrwwwww#', '#wwwwwrrwwwww#', '#ssssssssssss#', '##############'],
    { '#': NOIR, W: '#ffffff', w: '#e6e3d8', s: '#a8a496', r: '#e0464f' },
  ),
  // Laser (accessoire d'arme) : boîtier sombre, attache, œil rouge
  laser: motif(
    ['.##########..', '#mMMMMMMMm#..', '#mkkkkkkkm###', '#mkkkkkkkm#rR', '#mkkkkkkkm#rR', '#mmmmmmmmm###', '.##########..', '...#a#a#.....', '...#####.....'],
    { '#': NOIR, m: '#3a3f4a', M: '#6b7384', k: '#252a33', r: '#ff2a3a', R: '#ffd0d4', a: '#9aa3b4' },
  ),
  // Autres accessoires (générés par un petit script : remplissage puis
  // contour noir) : poignée, silencieux, crosses légère (évidée) et lourde
  // (bois), chargeurs tactique (tirette orange) et grand, lunette, viseur holo
  poignee: motif(
    [".#######.", "#aaaaaaa#", "#mmmmmmm#", ".#Mmmmk#.", ".#Mmmmk#.", ".#kkkkk#.", ".#Mmmmk#.", ".#Mmmmk#.", ".#kkkkk#.", ".#Mmmmk#.", ".#Mmmmk#.", ".#kkkkk#.", "..#####.."],
    COUL_ACC,
  ),
  silencieux: motif(
    ["...##############.", ".##MMMMkMMMMkMMMM#", "#aaaaaakaaaakaaan#", "#aammmmkmmmmkmmmn#", ".##kkkkkkkkkkkkkk#", "...##############."],
    COUL_ACC,
  ),
  crosseLegere: motif(
    [".#####.............", "#kkAAA#######......", "#kkaaaAAAAAAA#####.", "#kkaa#aaaaaaaAAaaa#", "#kkaa####a###aammm#", "#kkaa#aaaaaaammmmm#", "#kkaaammmmmmm#####.", "#kkmmm#######......", ".#####............."],
    COUL_ACC,
  ),
  crosseLourde: motif(
    [".#####.............", "#kkWWW#######......", "#kkwwwWWWWWWW#####.", "#kkwwwwwwwwwwWWaaa#", "#kkwwwwwwwwwwwwmmm#", "#kkwwwwwwwwwwvvmmm#", "#kkwwwvvvvvvv#####.", "#kkvvv#######......", ".#####............."],
    COUL_ACC,
  ),
  chargeurRapide: motif(
    [".#####..", "#aaoaa#.", "#Mmmmk#.", "#Mmmmk#.", "#Mmmmk#.", "#Mmmmk#.", ".#kkkkk#", ".#ktttk#", "..#####."],
    COUL_ACC,
  ),
  grandChargeur: motif(
    [".#####...", "#aaoaa#..", "#Mmmmk#..", "#Mmmmk#..", "#Mmmmk#..", "#Mmmmk#..", "#Mmmmk#..", "#Mmmmk#..", "#Mmmmk#..", "#Mmmmk#..", ".#Mmmmk#.", ".#Mmmmk#.", ".#Mmmmk#.", ".#Mmmmk#.", ".#Mmmmk#.", "..#Mmmmk#", "..#kkkkk#", "..#kkkkk#", "...#####."],
    COUL_ACC,
  ),
  lunette: motif(
    ["........###...####.", ".####..#aaa#.#MMMM#", "#MMMM###mmm###mmmG#", "#gmmMMMMMMMMMMMmmg#", "#gmmmmmmmmmmmmmmmg#", "#gmmkkkkkkkkkkkmmg#", "#mmmm#kk###kk#mmmm#", ".#####kk#.#kk#####.", "......##...##......"],
    COUL_ACC,
  ),
  holo: motif(
    [".#######.", "#aaaaaaa#", "#mGGgggm#", "#mgggrgm#", "#mgggggm#", "#mmmmmmm#", "#kkkkkkk#", ".#######."],
    COUL_ACC,
  ),
};

// Extension de mallette (salle dorée) : une petite mallette marquée « + »
export const IMAGE_EXTENSION = motif(
  ['....#####....', '....#...#....', '#############', '#ccccc+ccccc#', '#cccc+++cccc#', '#ccc+++++ccc#', '#cccc+++cccc#', '#ccccc+ccccc#', '#mmmmmmmmmmm#', '#############'],
  { '#': NOIR, c: '#5a6b63', m: '#36423d', '+': '#3dff7f' },
);

// Caisses de munitions (jeu/munitions.js) pour la boutique : une boîte
// olive, sa bande jaune, des balles de laiton debout dessus (deux pour la
// demi-caisse, plus petite)
const COUL_MUN = { '#': NOIR, o: '#4b5a2f', O: '#6d7f45', k: '#2c351b', y: '#f4d58d', l: '#ffc533', L: '#fff3b0', c: '#c96a1e' };
export const IMAGE_MUNITIONS = motif(
  ['..c..c..c..c..', '.#L##L##L##L#.', '.#l##l##l##l#.', '.#l##l##l##l#.', '##############', '#OOOOOOOOOOOO#', '#oooooooooooo#', '#yyyyyyyyyyyy#', '#oooooooooooo#', '#oooooooooooo#', '#kkkkkkkkkkkk#', '##############'],
  COUL_MUN,
);
export const IMAGE_MUNITIONS_DEMI = motif(
  ['...c....c...', '..#L#..#L#..', '..#l#..#l#..', '############', '#OOOOOOOOOO#', '#yyyyyyyyyy#', '#oooooooooo#', '#kkkkkkkkkk#', '############'],
  COUL_MUN,
);
