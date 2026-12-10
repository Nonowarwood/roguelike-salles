// La planque « chambre de rêve » à l'écran (CONFIG.planque.piece, jeu/piece.js) :
// la chambre 3D de ~/ma-chambre-3d cuite en images (scripts/cuire-planque.mjs,
// public/sprites/planque3d/), dessinée comme un décor du jeu :
//  - le fond (piece.png), à sa place dans la salle (piece.json : image) ;
//  - ce qui dépasse du sol, recoupé en tranches de `bande` px selon la ligne
//    du sol sous chaque pixel (tri.png) : chaque tranche entre dans la scène
//    triée par les pieds (rendu/dessin.js) et passe devant qui se tient plus
//    au fond. Le mur du fond (et ce qui y est accroché) reste dans le fond ;
//  - la porte qui s'ouvre (porte-N.png, de fermée à grande ouverte) : à
//    l'entrée en jeu (m.porte, jeu/intro.js) et quand on sort (la trappe
//    `porte` de la chambre, son ouverture), son battant devant qui passe
//    l'embrasure ;
//  - les meubles dont on se sert (porte, hi-fi, rack, bureau : jeu/planque.js
//    creerPiece), cernés d'après leur silhouette (masque-*.png,
//    CONFIG.planque.piece.marque) : de loin, un trait qui respire et un reflet
//    qui passe ; à portée, un trait plein et un voile clair. Le tout trié
//    juste devant le meuble : qui se tient devant le cache.
//
// img : { donnees (piece.json), fond, tri, portes: [images], masques: { nom: image } }

const SEUIL_FOND = 4; // (px : ce qui touche le sol plus près du mur du fond reste dans le fond)

export function creerRenduPiece(ctx, cfg, img) {
  const D = img.donnees;
  const [ix, iy, IW, IH] = D.image;
  const bande = cfg.planque.piece.bande ?? 2;

  const pixels = (im) => {
    const c = document.createElement('canvas');
    c.width = im.width;
    c.height = im.height;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, 0);
    return g.getImageData(0, 0, im.width, im.height);
  };

  // Le fond : la chambre entière
  const fond = document.createElement('canvas');
  fond.width = IW;
  fond.height = IH;
  fond.getContext('2d').drawImage(img.fond, 0, 0);

  // Les tranches : les pixels de la chambre rangés par la ligne du sol sous eux.
  // Ceux de la porte fermée qui dépassent (la poignée) partent avec elle quand
  // elle s'ouvre : là où la porte grande ouverte ne ressemble plus au fond, la
  // tranche a une seconde image sans eux (la porte ouverte a sa propre poignée).
  const P = pixels(img.fond);
  const Tr = pixels(img.tri);
  const [cu0, cv0] = D.porte.cadre;
  const grande = img.portes.length ? pixels(img.portes[img.portes.length - 1]) : null;
  const surPorte = (u, v) => {
    if (!grande) return false;
    const a = u - cu0;
    const b = v - cv0;
    if (a < 0 || b < 0 || a >= grande.width || b >= grande.height) return false;
    const i = (b * grande.width + a) * 4;
    const k = (v * IW + u) * 4;
    return Math.abs(grande.data[i] - P.data[k]) + Math.abs(grande.data[i + 1] - P.data[k + 1]) + Math.abs(grande.data[i + 2] - P.data[k + 2]) >= 24;
  };
  const tranches = new Map(); // numéro → { x0, y0, x1, y1, px: [indices], porte: Set (ceux de la porte) }
  for (let v = 0; v < IH; v++)
    for (let u = 0; u < IW; u++) {
      const i = (v * IW + u) * 4;
      if (Tr.data[i + 3] < 128 || P.data[i + 3] < 128) continue;
      const s = Tr.data[i];
      if (s < SEUIL_FOND) continue;
      const b = Math.floor(s / bande);
      let T = tranches.get(b);
      if (!T) tranches.set(b, (T = { x0: u, y0: v, x1: u, y1: v, px: [], porte: new Set() }));
      T.x0 = Math.min(T.x0, u);
      T.x1 = Math.max(T.x1, u);
      T.y0 = Math.min(T.y0, v);
      T.y1 = Math.max(T.y1, v);
      T.px.push(i);
      if (surPorte(u, v)) T.porte.add(i);
    }
  const couches = [];
  for (const [b, T] of tranches) {
    const l = T.x1 - T.x0 + 1;
    const h = T.y1 - T.y0 + 1;
    const toile = (sansPorte) => {
      const c = document.createElement('canvas');
      c.width = l;
      c.height = h;
      const g = c.getContext('2d');
      const im = g.createImageData(l, h);
      for (const i of T.px) {
        if (sansPorte && T.porte.has(i)) continue;
        const k = i / 4;
        const u = k % IW;
        const v = (k - u) / IW;
        const j = ((v - T.y0) * l + (u - T.x0)) * 4;
        im.data[j] = P.data[i];
        im.data[j + 1] = P.data[i + 1];
        im.data[j + 2] = P.data[i + 2];
        im.data[j + 3] = 255;
      }
      g.putImageData(im, 0, 0);
      return c;
    };
    const c = toile(false);
    // (triée au milieu de sa bande : un pied pile dessus passe devant)
    couches.push({ y: b * bande + bande / 2, toile: c, ouverte: T.porte.size ? toile(true) : c, x: T.x0 + ix, yh: T.y0 + iy });
  }

  // La porte : ses images (0 fermée), et pour chacune son battant seul (ce
  // qui a changé par rapport au fond, sans le noir de l'embrasure ni le seuil :
  // la bande au sol juste sous le noir de la porte grande ouverte, que
  // dessinerSol pose avec le sol, sous le héros qui la franchit)
  const noir = (Q, a, b) => b >= 0 && Q.data[(b * Q.width + a) * 4] + Q.data[(b * Q.width + a) * 4 + 1] + Q.data[(b * Q.width + a) * 4 + 2] < 40;
  const seuil = (u, v, r, gg, b) => {
    if (!grande || noir(grande, u, v) || !(noir(grande, u, v - 1) || noir(grande, u, v - 2))) return false;
    const j = (v * grande.width + u) * 4;
    return Math.abs(r - grande.data[j]) + Math.abs(gg - grande.data[j + 1]) + Math.abs(b - grande.data[j + 2]) < 24;
  };
  const portes = img.portes.map((im) => {
    const Q = pixels(im);
    const c = document.createElement('canvas');
    c.width = im.width;
    c.height = im.height;
    const g = c.getContext('2d');
    const out = g.createImageData(im.width, im.height);
    for (let v = 0; v < im.height; v++)
      for (let u = 0; u < im.width; u++) {
        const i = (v * im.width + u) * 4;
        const k = ((v + cv0) * IW + (u + cu0)) * 4;
        const r = Q.data[i];
        const gg = Q.data[i + 1];
        const b = Q.data[i + 2];
        if (r + gg + b < 40) continue; // (l'embrasure)
        if (seuil(u, v, r, gg, b)) continue; // (le seuil)
        if (Math.abs(r - P.data[k]) + Math.abs(gg - P.data[k + 1]) + Math.abs(b - P.data[k + 2]) < 24) continue; // (le cadre, le mur, le sol)
        out.data[i] = r;
        out.data[i + 1] = gg;
        out.data[i + 2] = b;
        out.data[i + 3] = 255;
      }
    g.putImageData(out, 0, 0);
    return { image: im, battant: c };
  });
  const px = cu0 + ix;
  const py = cv0 + iy;

  // Les meubles dont on se sert : leur silhouette (masque), son contour d'un
  // pixel tout autour (à la couleur de la marque), où ils sont dans la salle
  const Mq = cfg.planque.piece.marque;
  const LEQUEL = { porte: (K) => K.porte, hifi: (K) => K.sorte === 'jukebox', vestiaire: (K) => K.sorte === 'vestiaire', bureau: (K) => K.poste && K.actif };
  const marques = [];
  for (const [nom, im] of Object.entries(img.masques ?? {})) {
    const E = D.meubles[nom];
    if (!im || !E?.masque || !LEQUEL[nom] || !Mq) continue;
    const [mx, my, l, h] = E.masque;
    const M = pixels(im);
    const dans = (u, v) => u >= 0 && v >= 0 && u < l && v < h && M.data[(v * l + u) * 4 + 3] > 128;
    const c = document.createElement('canvas');
    c.width = l + 2;
    c.height = h + 2;
    const g = c.getContext('2d');
    g.fillStyle = Mq.couleur;
    for (let v = -1; v <= h; v++)
      for (let u = -1; u <= l; u++) if (!dans(u, v) && (dans(u - 1, v) || dans(u + 1, v) || dans(u, v - 1) || dans(u, v + 1))) g.fillRect(u + 1, v + 1, 1, 1);
    marques.push({ nom, masque: im, contour: c, x: mx + ix, y: my + iy, l, h, devant: E.bloc[3] + 0.3, lequel: LEQUEL[nom], rang: marques.length });
  }
  const brouillon = document.createElement('canvas');
  const gb = brouillon.getContext('2d');
  // Le masque d'un meuble, rempli de `couleur`, ou d'une bande en biais (le reflet, à `u` de 0 à 1)
  function voile(Q, couleur, u = null) {
    if (brouillon.width !== Q.l || brouillon.height !== Q.h) {
      brouillon.width = Q.l;
      brouillon.height = Q.h;
    }
    gb.globalCompositeOperation = 'source-over';
    gb.clearRect(0, 0, Q.l, Q.h);
    gb.drawImage(Q.masque, 0, 0);
    gb.globalCompositeOperation = 'source-in';
    gb.fillStyle = couleur;
    if (u == null) gb.fillRect(0, 0, Q.l, Q.h);
    else {
      // (une bande penchée qui traverse le meuble de gauche à droite)
      const L = Mq.reflet.largeur;
      const x0 = -Q.h * 0.5 - L + u * (Q.l + Q.h * 0.5 + 2 * L);
      gb.beginPath();
      gb.moveTo(x0, Q.h);
      gb.lineTo(x0 + Q.h * 0.5, 0);
      gb.lineTo(x0 + Q.h * 0.5 + L, 0);
      gb.lineTo(x0 + L, Q.h);
      gb.fill();
    }
    return brouillon;
  }
  function dessinerMarque(m, Q, K) {
    const ici = m.interactif === K;
    const t = m.temps;
    if (ici) {
      const [a, b] = Mq.voile;
      ctx.globalAlpha = a + (b - a) * (0.5 + 0.5 * Math.sin(t * 5));
      ctx.drawImage(voile(Q, '#ffffff'), Q.x, Q.y);
      ctx.globalAlpha = 1;
      ctx.drawImage(Q.contour, Q.x - 1, Q.y - 1);
      return;
    }
    // De loin : le trait respire, un reflet passe (chaque meuble à son tour)
    const [a, b] = Mq.repos;
    ctx.globalAlpha = a + (b - a) * (0.5 + 0.5 * Math.sin((t * Math.PI * 2) / Mq.periode + Q.rang * 1.3));
    ctx.drawImage(Q.contour, Q.x - 1, Q.y - 1);
    const R = Mq.reflet;
    const u = ((t + Q.rang * (R.toutes / Math.max(1, marques.length))) % R.toutes) / R.duree;
    if (u < 1) {
      ctx.globalAlpha = R.force * Math.sin(u * Math.PI);
      ctx.drawImage(voile(Q, '#ffffff', u), Q.x, Q.y);
    }
    ctx.globalAlpha = 1;
  }

  // L'ouverture de la porte (0 → 1) : l'entrée en jeu, ou la porte-trappe
  const ouverture = (m) => {
    const T = (m.salle.descr.meubles ?? []).find((K) => K.porte);
    return Math.max(m.porte ?? 0, T?.ouverture ?? 0);
  };
  const image = (o) => portes[Math.min(portes.length - 1, Math.round(o * (portes.length - 1)))];

  // Le fond, et la porte ouverte (coordonnées de la salle)
  function dessinerSol(m) {
    const o = ouverture(m);
    if (o > 0.02) ctx.drawImage(image(o).image, px, py);
  }

  // Les tranches, le battant de la porte et les marques des meubles, pour la scène triée
  function scene(m) {
    const o = ouverture(m);
    const L = couches.map((C) => ({ y: C.y, f: () => ctx.drawImage(o > 0.02 ? C.ouverte : C.toile, C.x, C.yh) }));
    if (o > 0.02) {
      const B = image(o).battant;
      L.push({ y: SEUIL_FOND + 4, f: () => ctx.drawImage(B, px, py) });
    }
    const meubles = m.salle.descr.meubles ?? [];
    const occupe = m.descente || m.chute || m.perdu || m.victoire;
    for (const Q of marques) {
      const K = meubles.find(Q.lequel);
      if (!K || occupe) continue;
      if (Q.nom === 'porte' && o > 0.02) continue; // (elle s'ouvre : sa silhouette n'est plus la même)
      L.push({ y: Q.devant, f: () => dessinerMarque(m, Q, K) });
    }
    return L;
  }

  return { fond, x: ix, y: iy, dessinerSol, scene, tranches: couches.length };
}
