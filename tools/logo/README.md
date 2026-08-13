# Logo

`public/perrosos-logo.svg`, `public/icon.svg` y `public/icon-maskable.svg` se
generan; no se editan a mano.

```sh
python3 tools/logo/build.py          # necesita numpy y scipy

cd public                            # los PNG, con inkscape
inkscape icon.svg -w 192 -h 192 -o icon-192.png
inkscape icon.svg -w 512 -h 512 -o icon-512.png
inkscape icon.svg -w 180 -h 180 -o apple-touch-icon.png
inkscape icon-maskable.svg -w 512 -h 512 -o icon-maskable-512.png
```

## De dónde viene

`original-potrace.svg` es el logo tal y como estaba: un autotrazado de una
imagen. Sus 2 285 curvas no describían la forma sino el ruido del original —
bordes ondulados, puntas de pino mordidas y tres motas sueltas (una de área 2
sobre un logo de 610 000). Era pesado y peor a la vez: los nodos de más no
añadían detalle, añadían defectos.

`redraw.py` reconstruye cada contorno: lo remuestrea a paso constante, le quita
el ondulado con una gaussiana circular, y vuelve a ajustar cúbicas limpias.

Dos cosas que hacen que no destroce el dibujo:

- **Suavizado adaptativo.** Una gaussiana a secas derrite el detalle fino. El
  peso de suavizado baja donde el contorno tiene curvatura real, así que las
  zonas que solo ondulan se planchan y las que dibujan algo se respetan. Sin
  esto, el ciclista —que vive incrustado en el borde de la ventana del cojín,
  no como pieza aparte— se convertía en una mancha.
- **Detección de esquinas.** Las puntas de garra y las ramas de los pinos son
  esquinas intencionadas. Se marcan antes de simplificar y la conversión a
  Bézier corta la tangente en ellas para que sigan siendo puntas.

Resultado: 1 120 curvas en vez de 2 285, 25 kB en vez de 43, y un 97.3 % de
coincidencia de píxel con el original (el 2.7 % restante es exactamente el
ondulado que se quitó, repartido como una línea fina por los bordes).

## Piezas nombradas

El SVG sale partido en elementos con `id` propio, que es lo que permite
construir variantes recoloreando o sustituyendo una parte:

| id | qué es |
|---|---|
| `silueta` | el contorno de la pata; es la única forma rellena |
| `escena` | ventana del cojín, cresta diagonal y montaña |
| `garras` | las cinco marcas de garra |
| `puntas` | muescas en la punta de los dedos |
| `pelaje` | separaciones de los lóbulos laterales |
| `hocico` | hocico y línea de la boca |
| `ciclista` | los vacíos de las ruedas y del cuadro |

**El ciclista no es una pieza.** Su cuerpo rojo es el hueco que deja el borde de
la ventana al rodearlo; lo que hay en `ciclista` son los vacíos de dentro. Es el
error que más cuesta ver: pintarlos en blanco creyendo que son el cuerpo
rellena al ciclista y lo deja como una mancha.

Todo salvo `silueta` va dentro de una `<mask>` donde lo negro se vacía. Es lo
que reproduce el `fill-rule="evenodd"` del original manteniendo cada parte
direccionable, y deja los huecos realmente transparentes, así que el logo sigue
funcionando sobre cualquier fondo.

## Si se cambia el original

Los índices de `GRUPOS` en `build.py` son posiciones dentro del path de
`original-potrace.svg`. Con otra fuente hay que volver a mapearlos: el modo
rápido es dibujar cada subtrazo de un color con su número encima y mirarlo.
