"""Lecteur minimal de FBX binaire (7.x) : les maillages (sommets, polygones, UV).

lire(chemin) -> liste de { 'nom', 'sommets': [[x, y, z]…], 'polys': [[(i, (u, v))…]…] }
Sans dépendance (struct, zlib). Ne lit que ce qu'il faut pour les petits
modèles du pack « Retro PSX Horror Healing Items ».
"""
import struct, zlib

def _noeuds(d, pos, fin, v64):
    out = []
    while pos < fin:
        if v64:
            end, nprop, plen = struct.unpack_from('<QQQ', d, pos); pos += 24
        else:
            end, nprop, plen = struct.unpack_from('<III', d, pos); pos += 12
        nl = d[pos]; pos += 1
        if end == 0:
            break
        nom = d[pos:pos + nl].decode('latin1'); pos += nl
        props = []
        p = pos
        for _ in range(nprop):
            t = chr(d[p]); p += 1
            if t in 'YCILFD':
                f = {'Y': '<h', 'C': '<?', 'I': '<i', 'L': '<q', 'F': '<f', 'D': '<d'}[t]
                props.append(struct.unpack_from(f, d, p)[0]); p += struct.calcsize(f)
            elif t in 'fdlib':
                n, enc, cl = struct.unpack_from('<III', d, p); p += 12
                raw = d[p:p + cl]; p += cl
                if enc == 1:
                    raw = zlib.decompress(raw)
                f = {'f': 'f', 'd': 'd', 'l': 'q', 'i': 'i', 'b': '?'}[t]
                props.append(list(struct.unpack('<%d%s' % (n, f), raw)))
            elif t in 'SR':
                n = struct.unpack_from('<I', d, p)[0]; p += 4
                props.append(d[p:p + n].decode('latin1', 'replace') if t == 'S' else d[p:p + n]); p += n
            else:
                raise ValueError('type ' + t)
        pos += plen
        enfants = _noeuds(d, pos, end, v64) if pos < end else []
        out.append((nom, props, enfants))
        pos = end
    return out

def _trouver(n, nom):
    return next((c for c in n[2] if c[0] == nom), None)

def lire(chemin):
    d = open(chemin, 'rb').read()
    assert d[:20] == b'Kaydara FBX Binary  '
    version = struct.unpack_from('<I', d, 23)[0]
    racine = _noeuds(d, 27, len(d), version >= 7500)
    objets = next(n for n in racine if n[0] == 'Objects')
    res = []
    for g in objets[2]:
        if g[0] != 'Geometry':
            continue
        V = _trouver(g, 'Vertices')[1][0]
        I = _trouver(g, 'PolygonVertexIndex')[1][0]
        uvl = _trouver(g, 'LayerElementUV')
        UV = UVI = None
        if uvl:
            UV = _trouver(uvl, 'UV')[1][0]
            ui = _trouver(uvl, 'UVIndex')
            UVI = ui[1][0] if ui else None
        sommets = [V[k:k + 3] for k in range(0, len(V), 3)]
        polys, cur = [], []
        for k, i in enumerate(I):
            fin = i < 0
            i = ~i if fin else i
            uv = None
            if UV:
                j = UVI[k] if UVI else k
                uv = (UV[2 * j], UV[2 * j + 1])
            cur.append((i, uv))
            if fin:
                polys.append(cur)
                cur = []
        res.append({'nom': g[1][1].split('\x00')[0] if len(g[1]) > 1 else '', 'sommets': sommets, 'polys': polys})
    return res
