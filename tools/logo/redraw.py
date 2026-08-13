"""Redibuja el logo de PerroSOS a partir de los contornos del trazado viejo.

No es una simplificacion: cada contorno se remuestrea, se le quita el ondulado
con un filtro gaussiano circular, se detectan las esquinas que si son
intencionadas (puntas de garra, ramas de pino) para no redondearlas, y se
vuelven a ajustar curvas cubicas limpias.
"""
import re, sys, json
import numpy as np
from scipy.ndimage import gaussian_filter1d

SRC = "public/perrosos-logo.svg"

# --- 1. Sacar los contornos del path viejo -----------------------------------

def subpaths_from_svg(path):
    d = re.search(r'<path d="([^"]+)"', open(path).read()).group(1)
    toks = re.findall(r'([MmLlCcZz])([^MmLlCcZz]*)', d)
    subs, cur, px, py = [], [], 0.0, 0.0
    for cmd, args in toks:
        n = [float(v) for v in re.findall(r'-?\d*\.?\d+', args)]
        if cmd in 'Mm':
            if cur: subs.append(cur); cur = []
            for i in range(0, len(n), 2):
                px, py = (n[i], n[i+1]) if cmd == 'M' else (px+n[i], py+n[i+1])
                cur.append((px, py))
        elif cmd in 'Ll':
            for i in range(0, len(n), 2):
                px, py = (n[i], n[i+1]) if cmd == 'L' else (px+n[i], py+n[i+1])
                cur.append((px, py))
        elif cmd in 'Cc':
            for i in range(0, len(n), 6):
                px, py = (n[i+4], n[i+5]) if cmd == 'C' else (px+n[i+4], py+n[i+5])
                cur.append((px, py))
        elif cmd in 'Zz':
            if cur: subs.append(cur); cur = []
    if cur: subs.append(cur)
    # transform="translate(0,1600) scale(0.1,-0.1)"
    return [np.array([(x*0.1, 1600 - y*0.1) for x, y in sp]) for sp in subs]

# --- 2. Limpiar cada contorno ------------------------------------------------

def resample(P, step):
    """Remuestrea el poligono cerrado a puntos equiespaciados por arco."""
    Q = np.vstack([P, P[:1]])
    seg = np.linalg.norm(np.diff(Q, axis=0), axis=1)
    s = np.concatenate([[0], np.cumsum(seg)])
    total = s[-1]
    m = max(16, int(round(total / step)))
    t = np.linspace(0, total, m, endpoint=False)
    return np.column_stack([np.interp(t, s, Q[:, 0]), np.interp(t, s, Q[:, 1])])

def smooth(P, sigma):
    """Gaussiana circular: quita el ondulado sin mover el centro de masa."""
    if sigma <= 0: return P
    return np.column_stack([
        gaussian_filter1d(P[:, 0], sigma, mode='wrap'),
        gaussian_filter1d(P[:, 1], sigma, mode='wrap'),
    ])

def detail_weight(P, k=3, soft=18.0):
    """0 en tramos lisos, 1 donde el contorno tiene detalle real.

    Es lo que permite tratar una pieza como #11, que es grande y ondulada en
    casi todo su recorrido pero lleva la silueta del ciclista incrustada en un
    trozo del borde: si se suaviza entero, el ciclista se derrite.
    """
    n = len(P)
    a = P[np.arange(n)] - P[np.arange(n) - k]
    b = P[(np.arange(n) + k) % n] - P[np.arange(n)]
    na = np.linalg.norm(a, axis=1); nb = np.linalg.norm(b, axis=1)
    ok = (na > 1e-9) & (nb > 1e-9)
    cos = np.ones(n)
    cos[ok] = np.clip((a[ok]*b[ok]).sum(1) / (na[ok]*nb[ok]), -1, 1)
    ang = np.degrees(np.arccos(cos))
    w = np.clip(ang / soft, 0, 1) ** 2
    # Se ensancha un poco para que el detalle no quede con el borde cortado.
    w = gaussian_filter1d(w, 2.0, mode='wrap')
    return np.clip(w / max(w.max(), 1e-9), 0, 1)

def adaptive_smooth(P, sigma, k=3, soft=18.0):
    """Gaussiana normal, devuelta hacia el original donde hay detalle."""
    if sigma <= 0: return P
    S = smooth(P, sigma)
    w = detail_weight(P, k, soft)[:, None]
    return P * w + S * (1 - w)

def corner_mask(P, k, thresh_deg):
    """True donde el contorno gira mas de `thresh_deg` mirando k puntos atras
    y adelante. Son las puntas que hay que preservar."""
    n = len(P)
    a = P[np.arange(n)] - P[np.arange(n) - k]
    b = P[(np.arange(n) + k) % n] - P[np.arange(n)]
    na = np.linalg.norm(a, axis=1); nb = np.linalg.norm(b, axis=1)
    ok = (na > 1e-9) & (nb > 1e-9)
    cos = np.ones(n)
    cos[ok] = np.clip((a[ok]*b[ok]).sum(1) / (na[ok]*nb[ok]), -1, 1)
    ang = np.degrees(np.arccos(cos))
    return ang > thresh_deg

def pick_keypoints(P, eps, corners):
    """Douglas-Peucker circular que nunca tira una esquina."""
    n = len(P)
    keep = np.zeros(n, bool)
    keep[corners] = True
    idx = np.flatnonzero(keep)
    if len(idx) < 2:
        keep[0] = keep[n//2] = True
        idx = np.flatnonzero(keep)
    for a, b in zip(idx, np.roll(idx, -1)):
        seg = np.arange(a, b+1) if b > a else np.concatenate([np.arange(a, n), np.arange(0, b+1)])
        _rdp(P, seg, eps, keep)
    return np.flatnonzero(keep)

def _rdp(P, seg, eps, keep):
    if len(seg) < 3: return
    A, B = P[seg[0]], P[seg[-1]]
    AB = B - A; L = np.linalg.norm(AB)
    if L < 1e-9:
        d = np.linalg.norm(P[seg] - A, axis=1)
    else:
        d = np.abs(np.cross(np.tile(AB, (len(seg), 1)), P[seg] - A)) / L
    i = int(np.argmax(d))
    if d[i] > eps:
        keep[seg[i]] = True
        _rdp(P, seg[:i+1], eps, keep)
        _rdp(P, seg[i:], eps, keep)

def _n(v):
    """Numero lo mas corto posible: sin ceros de relleno ni el 0 delante."""
    s = f"{v:.1f}".rstrip("0").rstrip(".")
    if s in ("-0", ""): s = "0"
    if s.startswith("0.") : s = s[1:]
    elif s.startswith("-0."): s = "-" + s[2:]
    return s

def _args(vals):
    """Une numeros omitiendo el separador solo cuando el siguiente empieza por
    signo menos, que es el unico caso siempre seguro."""
    out = ""
    for v in vals:
        t = _n(v)
        if out and not t.startswith("-"):
            out += " "
        out += t
    return out

def to_bezier(P, sharp):
    """Catmull-Rom -> cubicas relativas. En las esquinas se corta la tangente
    para que la punta siga siendo punta y no se redondee."""
    n = len(P)
    out = ["M" + _args([P[0][0], P[0][1]])]
    cur = P[0].copy()
    for i in range(n):
        p0, p1 = P[i], P[(i+1) % n]
        pm1, p2 = P[i-1], P[(i+2) % n]
        c1 = p0 + (p1 - pm1) / 6.0
        c2 = p1 - (p2 - p0) / 6.0
        if sharp[i]:            c1 = p0 + (p1 - p0) / 3.0
        if sharp[(i+1) % n]:    c2 = p1 - (p1 - p0) / 3.0
        out.append("c" + _args([c1[0]-cur[0], c1[1]-cur[1],
                                c2[0]-cur[0], c2[1]-cur[1],
                                p1[0]-cur[0], p1[1]-cur[1]]))
        cur = p1.copy()
    out.append("z")
    return "".join(out)

def redraw(P, step, sigma, eps, corner_k, corner_deg, soft=18.0):
    R = resample(P, step)
    S = adaptive_smooth(R, sigma, soft=soft)
    C = corner_mask(S, corner_k, corner_deg)
    idx = pick_keypoints(S, eps, C)
    return to_bezier(S[idx], C[idx])

def area(P):
    x, y = P[:, 0], P[:, 1]
    return 0.5 * np.sum(x*np.roll(y, -1) - np.roll(x, -1)*y)
