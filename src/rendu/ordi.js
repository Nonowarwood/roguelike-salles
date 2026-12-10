// L'ordinateur du bureau bas de la planque, vu de près (jeu/ordi.js) : on
// s'y assoit avec la touche d'action. Le jeu plonge vers le bureau et se
// fond dans la chambre en 3D (rendu/ordi-scene.js) ; la caméra descend
// jusqu'au grand écran, qui s'allume sur PLANQUE-OS (rendu/ordi-os.js). Une
// fois la caméra posée, l'OS est dessiné à plat sur la toile, pixel pour
// pixel, dans le rectangle de la dalle (net, comme le rapport de fin) ;
// pendant qu'elle bouge, il est collé sur la dalle. Le ThinkPad, à gauche,
// garde son fond d'écran ; une fois la partie lancée, un clic dessus (ou
// l'icône PARTIE) y tourne la caméra : les chiffres de la partie. Échap
// ferme la fenêtre, revient au grand écran, puis relève le héros (la touche
// de la mallette aussi) ; les commandes tombent alors du plafond.
//
// Sans 3D (pas encore chargée, ou pas de WebGL) : l'OS seul, au milieu du noir.

import { creerOS, dessinerStats } from './ordi-os.js';
import { texteNet } from './texte.js';

const lisse = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
const borne = (v, a, b) => Math.max(a, Math.min(b, v));

// aides : celles de l'OS (rendu/ordi-os.js) ; agir(op) : une action du jeu
// (jeu/ordi.js actionOrdi, ou envoyée à l'hôte) → le son rendu ou null ;
// jouer(nom) : un son
export function creerOrdi(toile, cfg, img, aides, { agir, jouer }) {
  const ctx = toile.getContext('2d');
  const C = cfg.ordi;
  const D = C.duree;
  const os = creerOS(cfg, aides);
  const stats = document.createElement('canvas');
  const gs = stats.getContext('2d');
  const copie = document.createElement('canvas');
  const gc = copie.getContext('2d');

  // La scène 3D (null : pas encore ; false : pas de 3D), chargée à part,
  // quand le navigateur souffle
  let S = null;
  let charge = false;
  function precharger() {
    if (charge || !img.piece) return;
    charge = true;
    (window.requestIdleCallback ?? ((f) => setTimeout(f, 500)))(
      () =>
        import('./ordi-scene.js')
          .then((mod) => mod.creerSceneOrdi(`${import.meta.env.BASE_URL}sprites/planque3d/chambre.glb`, img.piece.donnees, C))
          .then((s) => (S = s))
          .catch((e) => {
            console.warn('Ordinateur : pas de 3D', e);
            S = false;
          }),
      { timeout: 3000 },
    );
  }

  // E : { phase ('entree', 'ecran', 'glisse', 'sortie'), t, ecran
  // ('moniteur' | 'thinkpad' : celui qu'on regarde), de / vers (les poses
  // d'un mouvement), stats (le ThinkPad montre les chiffres), parti (les
  // commandes envoyées), plat (sans 3D) }
  let E = null;
  let souris = null; // (dans l'écran de l'OS, ou null)
  let surTP = false; // (la souris est sur le ThinkPad)

  // Le rectangle de l'OS sans 3D : 16/9, au milieu
  function rectPlat(L, Hh) {
    let h = Math.round(Hh * 0.78);
    let w = Math.round((h * 16) / 9);
    if (w > L * 0.92) {
      w = Math.round(L * 0.92);
      h = Math.round((w * 9) / 16);
    }
    const x = Math.round((L - w) / 2);
    const y = Math.round((Hh - h) / 2);
    return [x, y, x + w, y + h];
  }
  const rectOS = () => (E.plat ? rectPlat(toile.width, toile.height) : S.rect);
  const rectTP = () => (E.plat ? rectPlat(toile.width, toile.height) : S.rectTP);

  function ouvrir(m) {
    E = { phase: 'entree', t: 0, ecran: 'moniteur', de: 'approche', vers: 'moniteur', stats: false, parti: false, plat: !S, son: false };
    os.rallumer();
    souris = null;
    agir({ app: 'assis' });
    jouer('menu');
    void m;
  }
  // Se lever (vite : sans la remontée de la caméra)
  function fermer(vite = false) {
    if (!E) return;
    if (vite) {
      if (!E.parti) agir({ app: 'quitter' });
      E = null;
      return;
    }
    if (E.phase !== 'ecran') return; // (pendant un mouvement de la caméra : pas encore)
    E = { ...E, phase: 'sortie', t: 0, de: E.ecran, vers: 'approche' };
    jouer('menu');
  }
  // Tourner la caméra vers un écran
  function regarder(m, ecran) {
    if (!E || E.phase !== 'ecran' || E.ecran === ecran) return false;
    if (ecran === 'thinkpad') {
      if (!(m.stats?.debut != null) || (!E.plat && !S.thinkpad)) {
        jouer('vide');
        return false;
      }
      E.stats = true;
    }
    if (E.plat) E.ecran = ecran;
    else Object.assign(E, { phase: 'glisse', t: 0, de: E.ecran, vers: ecran });
    jouer('menu');
    return true;
  }

  // Un texte d'aide sur l'image, en bas (les lettres du jeu)
  function aide(texte, Hh) {
    const im = texteNet(texte, '#c4ffd8', '#0a070d', 'hud');
    ctx.drawImage(im, Math.round((toile.width - im.width) / 2), Hh - im.height - 4);
  }

  // Chaque image, par-dessus le jeu ; s : la souris (px de la toile) ou
  // null. Rend true si le curseur du jeu est à dessiner (hors de l'écran de l'OS)
  function dessiner(m, dt, s) {
    if (!E) return true;
    E.t += dt;
    const L = toile.width;
    const Hh = toile.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    if (!E.plat && S) S.dimensionner(L, Hh);
    // Le moment : où en est la caméra (u, de → vers), le fondu de la 3D
    // sur le jeu (a), l'allumage de l'écran
    let u = 1;
    let a = 1;
    let allume = 1;
    if (E.phase === 'entree') {
      u = E.t / D.entree;
      a = lisse(E.t / D.fondu);
      allume = borne((E.t - D.entree * 0.45) / (D.entree * 0.55), 0, 1);
      if (allume > 0 && !E.son) {
        E.son = true;
        jouer('tubeAllume');
      }
      if (E.t >= D.entree) Object.assign(E, { phase: 'ecran', t: 0, ecran: 'moniteur' });
    } else if (E.phase === 'glisse') {
      u = E.t / D.glisse;
      if (E.t >= D.glisse) Object.assign(E, { phase: 'ecran', t: 0, ecran: E.vers });
    } else if (E.phase === 'sortie') {
      u = E.t / D.sortie;
      a = 1 - lisse((E.t - (D.sortie - D.fondu)) / D.fondu);
      // (on se lève : les commandes tombent, on les voit arriver)
      if (!E.parti && E.t >= D.sortie - D.fondu) {
        E.parti = true;
        agir({ app: 'quitter' });
      }
      if (E.t >= D.sortie) {
        E = null;
        return true;
      }
    }
    const pose = E.phase === 'ecran';

    // Ce que montrent les écrans
    const [ox0, oy0, ox1, oy1] = rectOS();
    const posee = pose && E.ecran === 'moniteur';
    souris = posee && s && s.x >= ox0 && s.x < ox1 && s.y >= oy0 && s.y < oy1 ? { x: s.x - ox0, y: s.y - oy0 } : null;
    const ecranOS = os.dessiner(m, dt, ox1 - ox0, oy1 - oy0, souris, allume);
    const [tx0, ty0, tx1, ty1] = rectTP() ?? [0, 0, 320, 200];
    if (E.stats) {
      if (stats.width !== tx1 - tx0 || stats.height !== ty1 - ty0) {
        stats.width = tx1 - tx0;
        stats.height = ty1 - ty0;
      }
      dessinerStats(gs, stats.width, stats.height, m, E.t);
    }

    if (E.plat) {
      // Sans 3D : le noir, l'écran au milieu
      ctx.globalAlpha = a;
      ctx.fillStyle = C.fond;
      ctx.fillRect(0, 0, L, Hh);
      ctx.drawImage(E.ecran === 'thinkpad' && E.stats ? stats : ecranOS, ox0, oy0);
      ctx.globalAlpha = 1;
      if (pose && E.ecran === 'thinkpad') aide('CLIC OU ECHAP : RETOUR', Hh);
      return !souris;
    }

    // La 3D : la caméra, les écrans, la lueur, la souris sur son tapis
    if (E.phase === 'ecran') S.poser(S.pose(E.ecran));
    else S.poser(S.pose(E.de), S.pose(E.vers), u);
    S.montrerOS(ecranOS, !(posee));
    S.montrerTP(E.stats ? stats : null, true);
    S.eclairer(allume);
    if (souris) S.bougerSouris(souris.x / (ox1 - ox0), souris.y / (oy1 - oy0));
    const image = S.rendre();
    if (a < 1) {
      // Le jeu, sous la 3D, grossit vers le bureau pendant qu'elle apparaît
      if (copie.width !== L || copie.height !== Hh) {
        copie.width = L;
        copie.height = Hh;
      }
      gc.drawImage(toile, 0, 0);
      const z = E.phase === 'entree' ? 1 + 0.35 * lisse(E.t / D.fondu) : 1 + 0.35 * (1 - lisse((E.t - (D.sortie - D.fondu)) / D.fondu));
      const fx = L / 2;
      const fy = Hh * 0.38;
      ctx.drawImage(copie, Math.round(fx - fx * z), Math.round(fy - fy * z), Math.round(L * z), Math.round(Hh * z));
      ctx.globalAlpha = a;
    }
    ctx.drawImage(image, 0, 0);
    ctx.globalAlpha = 1;
    // Posée : l'écran regardé, à plat, net
    if (pose && E.ecran === 'moniteur') {
      ctx.drawImage(ecranOS, ox0, oy0);
      surTP = !souris && s && S.sous(s.x, s.y) === 'thinkpad';
      if (surTP) aide(m.stats?.debut != null ? 'CLIC : LES CHIFFRES DE LA PARTIE' : 'AUCUNE PARTIE EN COURS', Hh);
    } else surTP = false;
    if (pose && E.ecran === 'thinkpad') {
      if (E.stats) ctx.drawImage(stats, tx0, ty0);
      aide("CLIC OU ECHAP : RETOUR A L'ECRAN", Hh);
    }
    return !souris;
  }

  // Un clic (px de la toile)
  function clic(m, x, y) {
    if (!E || E.phase !== 'ecran') return;
    if (E.ecran === 'thinkpad') return regarder(m, 'moniteur');
    const [ox0, oy0, ox1, oy1] = rectOS();
    if (x >= ox0 && x < ox1 && y >= oy0 && y < oy1) {
      const r = os.clic(x - ox0, y - oy0);
      if (!r) return;
      if (r.son) jouer(r.son);
      if (r.local === 'thinkpad') regarder(m, 'thinkpad');
      else if (r.local === 'quitter') fermer();
      else if (r.op) {
        const son = agir(r.op);
        jouer(son ?? 'menu');
        os.retour(r.op, son);
      }
      return;
    }
    if (!E.plat && S.sous(x, y) === 'thinkpad') regarder(m, 'thinkpad');
  }

  return {
    ouvert: () => !!E,
    // (les tests : le rectangle de l'écran de l'OS, la phase)
    etat: () => (E ? { phase: E.phase, ecran: E.ecran, rect: rectOS(), plat: E.plat } : null),
    precharger,
    ouvrir,
    dessiner,
    fermer,
    clic,
    regarder: (m, ecran) => regarder(m, ecran),
    // Échap : la fenêtre, puis le grand écran, puis on se lève
    echap(m) {
      if (!E || E.phase !== 'ecran') return;
      if (E.ecran === 'thinkpad') regarder(m, 'moniteur');
      else if (os.echap()) jouer('menu');
      else fermer();
    },
    molette(d) {
      if (d) os.molette(d);
    },
    // La souris est-elle sur quelque chose de cliquable (hors de l'OS : le ThinkPad) ?
    survol: () => surTP,
  };
}
