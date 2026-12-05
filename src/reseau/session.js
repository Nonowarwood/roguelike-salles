// La partie en ligne (PeerJS : WebRTC de navigateur à navigateur, mis en
// relation par le serveur public de PeerJS ; rien à héberger soi-même).
//
// L'hôte ouvre une partie sous un code de 4 lettres ; les autres (3 au plus)
// la rejoignent avec ce code. L'hôte fait tourner la partie et envoie l'état
// du monde (reseau/etat.js) ; les autres lui envoient leurs commandes et
// leurs actions. Tous les messages sont des chaînes JSON, sur un canal fiable.

import { Peer } from 'peerjs';

const PREFIXE = 'roguelike-salles-';
const LETTRES = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // (ni I ni O : pas de confusion avec 1 et 0)
const OPTIONS = { reliable: true, serialization: 'raw' };
const SEUIL = 6000; // octets encore à partir vers un invité : au-delà, on attend

// L'état du monde part compressé (deflate : ~5 fois moins lourd, pour les
// connexions par internet). Compresser et décompresser se font en tâche de
// fond : une file garde l'ordre des envois et des arrivées.
async function compresser(texte) {
  const flux = new Blob([texte]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Response(flux).arrayBuffer();
}
async function decompresser(donnees) {
  const flux = new Blob([donnees]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(flux).text();
}

export const codeAuHasard = () => Array.from({ length: 4 }, () => LETTRES[Math.floor(Math.random() * LETTRES.length)]).join('');

// rappels : { pret(code), arrivee(id), depart(id), message(id, objet), erreur(texte) }
// max : nombre de joueurs en tout (l'hôte compris)
export function heberger(code, max, rappels) {
  let peer = null;
  let ferme = false;
  let ouvert = false; // (inscrite une première fois : la partie existe)
  let echecs = 0;
  let minuterie = null;
  const liens = new Map(); // id du joueur → connexion
  let suivant = 1;
  let file = Promise.resolve();
  let envoye = 0;
  const enVol = new Map(); // id → états en train d'être compressés pour lui
  const infos = new Map(); // id → { rtt (ms), voie : DIRECT | RELAIS } (dits par l'invité)
  // La partie est inscrite au serveur de PeerJS sous son code : c'est par lui
  // que les autres la trouvent. Si la liaison avec ce serveur se coupe (une
  // coupure d'internet, un ordinateur qui rame, le serveur qui redémarre),
  // les joueurs déjà là continuent (ils nous parlent directement), et on se
  // réinscrit sous le même code : sinon plus personne ne pourrait rejoindre.
  function inscrire() {
    const p = (peer = new Peer(PREFIXE + code));
    // (pas de réponse du serveur en 15 s : on recommence)
    const garde = setTimeout(() => !ouvert && p === peer && !p.open && p.destroy(), 15000);
    p.on('open', () => {
      clearTimeout(garde);
      echecs = 0;
      if (ouvert) return console.info('[reseau] de nouveau inscrite au serveur');
      ouvert = true;
      rappels.pret(code);
    });
    p.on('error', (e) => {
      console.warn('[reseau] serveur :', e.type, e.message ?? '');
      if (ferme || ouvert) return; // (déjà ouverte : on se réinscrira)
      if (e.type === 'unavailable-id') rappels.erreur('CODE DEJA PRIS : REESSAIE');
      else if (echecs >= 3) rappels.erreur('SERVEUR EN LIGNE INJOIGNABLE (' + e.type + ')');
    });
    p.on('disconnected', () => p === peer && reinscrire());
    p.on('close', () => p === peer && reinscrire());
    p.on('connection', accueillir);
  }
  function reinscrire() {
    if (ferme) return;
    clearTimeout(minuterie);
    const delai = Math.min(10, 2 ** Math.min(echecs, 4)) * 1000; // 1, 2, 4, 8, 10 s
    minuterie = setTimeout(() => {
      if (ferme || peer.open) return;
      echecs++;
      if (peer.destroyed) inscrire();
      else if (peer.disconnected) peer.reconnect();
    }, delai);
  }
  inscrire();
  function accueillir(conn) {
    conn.on('open', () => {
      if (liens.size + 1 >= max) {
        conn.send(JSON.stringify({ refus: 'PARTIE PLEINE' }));
        setTimeout(() => conn.close(), 500);
        return;
      }
      const id = suivant++;
      liens.set(id, conn);
      // Bienvenue (son numéro) : redite chaque seconde tant qu'on n'a pas de
      // ses nouvelles, et à chaque « salut » de sa part (sans elle, il ne
      // peut pas jouer)
      const bienvenue = () => conn.open && conn.send(JSON.stringify({ bienvenue: true, id }));
      let entendu = false;
      bienvenue();
      const relance = setInterval(() => {
        if (entendu || !liens.has(id)) clearInterval(relance);
        else bienvenue();
      }, 1000);
      console.info(`[reseau] J${id + 1} connecté`);
      rappels.arrivee(id);
      conn.on('data', (d) => {
        if (typeof d !== 'string') return;
        try {
          const o = JSON.parse(d);
          if (o.salut) {
            bienvenue();
            return;
          }
          entendu = true;
          if (o.ping != null) {
            // (son ping : il mesure l'aller-retour, et nous dit ce qu'il voit)
            conn.send(JSON.stringify({ pong: o.ping }));
            infos.set(id, { rtt: o.rtt, voie: o.voie });
            return;
          }
          rappels.message(id, o);
        } catch {
          /* message illisible : ignoré */
        }
      });
      conn.on('close', () => {
        clearInterval(relance);
        liens.delete(id);
        infos.delete(id);
        console.info(`[reseau] J${id + 1} parti`);
        rappels.depart(id);
      });
    });
  }
  return {
    hote: true,
    code,
    joignable: () => !!peer?.open, // (inscrite au serveur : on peut la rejoindre)
    _peer: () => peer, // (pour les tests)
    joueurs: () => liens.size + 1,
    ids: () => [...liens.keys()],
    info: (id) => infos.get(id) ?? null,
    // Le joueur `id` peut-il recevoir un nouvel état ? Non tant que le
    // précédent n'est pas parti : sur une connexion lente, les états
    // s'empileraient et il verrait la partie de plus en plus en retard
    // (au ralenti). On saute alors cet état ; il aura le suivant.
    peutEnvoyer(id) {
      const conn = liens.get(id);
      return !!conn && conn.open && !enVol.get(id) && !(conn.bufferSize > 0) && (conn.dataChannel?.bufferedAmount ?? 0) < SEUIL;
    },
    // texte : l'état du monde (JSON), compressé, au joueur `id`
    envoyer(texte, id) {
      enVol.set(id, (enVol.get(id) ?? 0) + 1);
      file = file
        .then(() => compresser(texte))
        .then((octets) => {
          envoye = octets.byteLength;
          const conn = liens.get(id);
          if (conn?.open) conn.send(octets);
        })
        .catch(() => {})
        .finally(() => enVol.set(id, enVol.get(id) - 1));
    },
    taille: () => envoye, // (octets du dernier état envoyé)
    fermer() {
      ferme = true;
      clearTimeout(minuterie);
      peer?.destroy();
    },
  };
}

// rappels : { bienvenue(id), etat(texte), refus(texte), perdu(), erreur(texte) }
//
// Rejoindre passe par des étapes (info().etape, affichée en attendant) :
// serveur (s'inscrire au serveur de PeerJS) → recherche (y trouver la partie)
// → liaison (ouvrir le lien direct avec l'hôte) → accueil (attendre sa
// bienvenue) → jeu. Chaque étape ratée est retentée quelques fois avant
// d'abandonner, avec un message qui dit où ça a coincé.
const ESSAIS = 3;
export function rejoindre(code, rappels) {
  let peer = null;
  let conn = null;
  let ferme = false;
  let accueilli = false;
  let etape = 'serveur';
  let essais = 0;
  let relanceServeur = null;
  // Ping (aller-retour jusqu'à l'hôte) et voie : DIRECT (d'un ordinateur à
  // l'autre) ou RELAIS (par un serveur relais : plus lent)
  let rtt = null;
  let voie = null;
  const chrono = setInterval(() => {
    if (accueilli && conn?.open) conn.send(JSON.stringify({ ping: performance.now(), rtt, voie }));
  }, 2000);
  async function majVoie() {
    try {
      const stats = await conn.peerConnection.getStats();
      let paire = null;
      stats.forEach((s) => {
        if (s.type === 'transport' && s.selectedCandidatePairId) paire = stats.get(s.selectedCandidatePairId);
      });
      if (!paire) stats.forEach((s) => {
        if (s.type === 'candidate-pair' && s.nominated && s.state === 'succeeded') paire = s;
      });
      if (!paire) return;
      const ici = stats.get(paire.localCandidateId);
      const la = stats.get(paire.remoteCandidateId);
      voie = ici?.candidateType === 'relay' || la?.candidateType === 'relay' ? 'RELAIS' : 'DIRECT';
    } catch {
      /* pas de statistiques */
    }
  }
  // Raté à cette étape : on retente (après `delai` ms), ou on abandonne
  function rate(texte, refaire, delai = 1500) {
    if (ferme || accueilli) return;
    if (++essais >= ESSAIS) {
      rappels.erreur(texte);
      return;
    }
    console.warn(`[reseau] ${texte} : nouvel essai (${essais + 1}/${ESSAIS})`);
    setTimeout(() => !ferme && !accueilli && refaire(), delai);
  }
  const MESSAGES = {
    serveur: 'SERVEUR EN LIGNE INJOIGNABLE',
    recherche: 'PARTIE ' + code + ' INTROUVABLE',
    liaison: 'VOS DEUX CONNEXIONS NE PEUVENT PAS SE RELIER',
    accueil: "PAS DE REPONSE DE L'HOTE",
  };

  // (on lâche le lien en cours sans que sa fermeture compte comme un échec)
  function lacher() {
    const c = conn;
    conn = null;
    c?.close();
  }

  function inscrire() {
    etape = 'serveur';
    lacher();
    peer?.destroy();
    const p = (peer = new Peer());
    // (pas de réponse du serveur en 10 s : on recommence)
    const garde = setTimeout(() => p === peer && !p.open && rate(MESSAGES.serveur, inscrire, 0), 10000);
    p.on('open', () => {
      clearTimeout(garde);
      if (!conn && !ferme) connecter();
    });
    p.on('error', (e) => {
      console.warn('[reseau] serveur :', e.type, e.message ?? '');
      if (p !== peer || ferme || accueilli) return; // (une fois en jeu, le serveur ne sert plus)
      if (e.type === 'peer-unavailable') rate(MESSAGES.recherche, connecter, 2000);
      else if (!p.open) {
        clearTimeout(garde);
        rate(MESSAGES.serveur, inscrire);
      }
    });
    // (liaison au serveur coupée pendant qu'on cherche la partie : on s'y remet)
    p.on('disconnected', () => {
      if (p !== peer || ferme || accueilli || p.destroyed) return;
      clearTimeout(relanceServeur);
      relanceServeur = setTimeout(() => p === peer && !ferme && !accueilli && p.disconnected && !p.destroyed && p.reconnect(), 1500);
    });
  }

  function connecter() {
    if (ferme || accueilli) return;
    lacher();
    etape = 'recherche';
    const c = (conn = peer.connect(PREFIXE + code, OPTIONS));
    // (le lien direct ne s'ouvre pas en 12 s : on recommence)
    const garde = setTimeout(() => {
      if (c !== conn || c.open) return;
      lacher();
      rate(MESSAGES[etape], connecter, 0);
    }, 12000);
    c.on('iceStateChanged', (s) => {
      if (c === conn && etape === 'recherche' && s === 'checking') etape = 'liaison'; // (l'hôte a répondu)
    });
    // (l'hôte répond par sa bienvenue)
    c.on('open', () => {
      clearTimeout(garde);
      console.info('[reseau] connecté à la partie', code);
      etape = 'accueil';
      c.send(JSON.stringify({ salut: true }));
      // (pas de bienvenue en 8 s : on recommence)
      setTimeout(() => {
        if (c !== conn || accueilli) return;
        lacher();
        rate(MESSAGES.accueil, connecter, 0);
      }, 8000);
    });
    c.on('error', (e) => console.warn('[reseau] lien :', e.type, e.message ?? ''));
    let file = Promise.resolve();
    c.on('data', (d) => {
      if (c !== conn) return;
      if (typeof d === 'string') {
        if (d.startsWith('{"pong"')) {
          rtt = Math.round(performance.now() - JSON.parse(d).pong);
          majVoie();
          return;
        }
        if (d.startsWith('{"bienvenue"')) {
          if (!accueilli) {
            accueilli = true;
            etape = 'jeu';
          }
          rappels.bienvenue(JSON.parse(d).id);
        } else if (d.startsWith('{"refus"')) rappels.refus(JSON.parse(d).refus);
        return;
      }
      file = file
        .then(() => decompresser(d))
        .then((texte) => rappels.etat(texte))
        .catch((e) => console.error(e));
    });
    c.on('close', () => {
      clearTimeout(garde);
      if (c !== conn || ferme) return;
      if (accueilli) rappels.perdu();
      else rate(MESSAGES[etape], connecter); // (fermé avant d'être accueilli)
    });
  }

  inscrire();
  return {
    hote: false,
    code,
    info: () => ({ rtt, voie, etape }),
    _peer: () => peer, // (pour les tests)
    envoyer(objet) {
      if (conn?.open) conn.send(JSON.stringify(objet));
    },
    fermer() {
      ferme = true;
      clearInterval(chrono);
      clearTimeout(relanceServeur);
      peer?.destroy();
    },
  };
}
