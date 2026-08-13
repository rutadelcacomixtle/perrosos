#!/usr/bin/env python3
"""Genera el logo y los iconos de PerroSOS a partir del trazado original.

    python3 tools/logo/build.py        # desde la raiz del repo

Escribe public/perrosos-logo.svg, public/icon.svg y public/icon-maskable.svg.
Los PNG se rinden aparte con inkscape (ver README de esta carpeta).

Por que existe esto: `original-potrace.svg` es un autotrazado de una imagen, y
sus 2 285 curvas no describen la forma sino el ruido del original (bordes
ondulados, puntas mordidas, motas sueltas). Aqui cada contorno se remuestrea, se
le quita ese ondulado sin tocar las esquinas que si son intencionadas, y se
reajustan curvas limpias. Ver redraw.py para el metodo.

El resultado sale ademas partido en piezas nombradas, que es lo que permite
construir variantes (avatares) recoloreando o sustituyendo una parte.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from redraw import subpaths_from_svg, redraw  # noqa: E402

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, "..", ".."))
FUENTE = os.path.join(AQUI, "original-potrace.svg")
PUBLIC = os.path.join(RAIZ, "public")

ROJO = "#F3443F"
FONDO = "#0e0f11"

# Que subtrazo del original es cada cosa. Los indices salen de recorrer el path
# en orden; si algun dia se cambia la fuente hay que volver a mapearlos.
GRUPOS = {
    "silueta": [0],                       # el contorno de la pata
    "escena": [11, 24, 18],               # ventana del cojin, cresta y montana
    "garras": [5, 6, 7, 8, 13],           # las cinco marcas de garra
    "puntas": [1, 2, 3, 4, 9],            # muescas en la punta de los dedos
    "pelaje": [12, 14],                   # separaciones de los lobulos laterales
    "hocico": [26, 27],                   # hocico y linea de la boca
    "ciclista": [22, 23, 16, 15, 19, 20, 21],  # vacios de la bici y del cuadro
}

# Motas del autotrazado: puntos sueltos en zonas vacias, de area 2 a 37 sobre un
# logo de 610 000. No son diseno.
BASURA = [10, 17, 25]

# El ciclista NO es una pieza propia: su cuerpo rojo es el hueco que deja el
# borde de la ventana (#11) al rodearlo. Todo lo listado aqui es hueco.
HUECOS = ["escena", "garras", "puntas", "pelaje", "hocico", "ciclista"]


def parametros(P):
    """Grano del remuestreo segun el tamano de la pieza.

    El suavizado es adaptativo (ver redraw.detail_weight), asi que no hace falta
    afinar pieza por pieza: lo unico que se ajusta es el paso, para no
    remuestrear una garra de 100 px con el mismo grano que la silueta de 900.
    """
    d = max(P[:, 0].max() - P[:, 0].min(), P[:, 1].max() - P[:, 1].min())
    if d > 400:
        return dict(step=2.5, sigma=3.5, eps=1.6, corner_k=5, corner_deg=44)
    if d > 150:
        return dict(step=2.0, sigma=3.0, eps=1.3, corner_k=4, corner_deg=40)
    if d > 60:
        return dict(step=1.6, sigma=2.2, eps=1.0, corner_k=4, corner_deg=38)
    return dict(step=1.2, sigma=1.4, eps=0.7, corner_k=3, corner_deg=36)


def construir_piezas():
    subs = subpaths_from_svg(FUENTE)
    piezas, total = {}, 0
    for nombre, idxs in GRUPOS.items():
        ds = [redraw(subs[i], **parametros(subs[i])) for i in idxs if i not in BASURA]
        total += sum(d.count("c") for d in ds)
        piezas[nombre] = "".join(ds)
    return piezas, total


def cuerpo(piezas, sufijo=""):
    """Mascara + silueta. La mascara reproduce el evenodd del original: lo negro
    se vacia. Las piezas quedan como elementos con id propio para poder
    recolorearlas o sacarlas al construir variantes."""
    mid = f"huecos{sufijo}"
    huecos = "\n".join(
        f'    <path id="{n}{sufijo}" d="{piezas[n]}" fill="#000"/>' for n in HUECOS
    )
    return (
        f'  <mask id="{mid}" maskUnits="userSpaceOnUse" x="0" y="0" width="1563" height="1600">\n'
        f'    <rect width="1563" height="1600" fill="#fff"/>\n'
        f"{huecos}\n"
        f"  </mask>\n"
        f'  <path id="silueta{sufijo}" d="{piezas["silueta"]}" fill="{ROJO}" mask="url(#{mid})"/>'
    )


def escribir(ruta, contenido):
    with open(ruta, "w") as f:
        f.write(contenido)
    print(f"  {os.path.relpath(ruta, RAIZ):40} {os.path.getsize(ruta) // 1024:>3} kB")


def main():
    piezas, total = construir_piezas()
    print(f"redibujado: {total} segmentos")

    escribir(
        os.path.join(PUBLIC, "perrosos-logo.svg"),
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1563 1600" '
        'width="1563" height="1600">\n' + cuerpo(piezas) + "\n</svg>\n",
    )

    # Los dos iconos son el mismo logo escalado y recolocado sobre el fondo base.
    # El maskable va mas pequeno porque Android le recorta los bordes.
    for nombre, transform in (
        ("icon.svg", "translate(-83.855,-87.939) scale(0.429924)"),
        ("icon-maskable.svg", "translate(16.557,13.679) scale(0.302901)"),
    ):
        escribir(
            os.path.join(PUBLIC, nombre),
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" '
            'width="512" height="512">\n'
            f'  <rect width="512" height="512" fill="{FONDO}"/>\n'
            f'  <g transform="{transform}">\n'
            + cuerpo(piezas, sufijo="-icono")
            + "\n  </g>\n</svg>\n",
        )


if __name__ == "__main__":
    main()
