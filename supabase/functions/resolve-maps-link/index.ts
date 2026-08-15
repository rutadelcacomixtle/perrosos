// Resuelve enlaces cortos de Google Maps (maps.app.goo.gl, goo.gl/maps).
//
// Existe porque el acortador de Google no manda ninguna cabecera CORS, asi que
// el navegador no puede seguir el redirect ni leer la respuesta. Aqui, del lado
// del servidor, no hay CORS que valga: seguimos la cadena de redirects y
// devolvemos la URL final para que el cliente la parsee.
//
// Desplegar con:  supabase functions deploy resolve-maps-link

const CORS_HEADERS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers":
    "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "POST, OPTIONS",
};

// Sin este filtro la funcion seria un proxy abierto: cualquiera podria pedirle
// que golpee una IP interna o un servicio ajeno desde nuestra infraestructura.
// El redirect sale a dominios por pais (www.google.com.mx), no solo a .com.
const ALLOWED_HOST = /^(?:[\w-]+\.)*(?:google\.[a-z]{2,3}(?:\.[a-z]{2})?|goo\.gl|g\.co)$/i;

// Cuidado al tocar esto: con un user agent de Chrome de escritorio, el acortador
// contesta una pagina intersticial de Firebase (sin coordenadas en ninguna
// parte) en vez del redirect. Con cualquier otro — curl, movil, o este —
// devuelve un 302 limpio a la URL larga. Verificado con un enlace real.
const USER_AGENT = "PerroSOS-MTB/1.0 (+https://github.com/perrosos)";

const MAX_REDIRECTS = 6;

function hostAllowed(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  return ALLOWED_HOST.test(url.hostname.toLowerCase());
}

const NUM = "-?\\d+(?:\\.\\d+)?";

function hasCoords(url: string): boolean {
  return (
    new RegExp(`!3d${NUM}!4d${NUM}`).test(url) ||
    new RegExp(`@${NUM},${NUM}`).test(url) ||
    new RegExp(`[?&](?:q|query|ll|center|destination|daddr|sll)=(?:loc:)?${NUM}(?:,|%2C)`, "i").test(url)
  );
}

/**
 * Ultimo recurso: algunos enlaces terminan en una pagina de consentimiento o de
 * app sin coordenadas en la URL. El HTML si las trae, en el blob de datos que
 * Maps usa para pintar el mapa.
 */
function coordsFromHtml(html: string): { lat: number; lng: number } | null {
  const patterns = [
    new RegExp(`\\[null,null,(${NUM}),(${NUM})\\]`),
    new RegExp(`"latitude":\\s*(${NUM}),\\s*"longitude":\\s*(${NUM})`),
    new RegExp(`@(${NUM}),(${NUM})`),
    new RegExp(`center=(${NUM})(?:,|%2C)(${NUM})`),
  ];
  for (const pattern of patterns) {
    const m = html.match(pattern);
    if (m && m[1] && m[2]) {
      const lat = parseFloat(m[1]);
      const lng = parseFloat(m[2]);
      if (
        Number.isFinite(lat) && Number.isFinite(lng) &&
        lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 &&
        !(lat === 0 && lng === 0)
      ) {
        return { lat, lng };
      }
    }
  }
  return null;
}

/**
 * La pagina de Maps puede pesar megas y llega sin content-length; el
 * intersticial que si interesa leer son ~35 kB, asi que cortamos ahi.
 */
async function readCapped(res: Response, limit = 262_144): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < limit) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.length;
    }
  }
  await reader.cancel().catch(() => {});
  const buffer = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.length;
  }
  return new TextDecoder().decode(buffer);
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "content-type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }
  if (req.method !== "POST") {
    return json({ error: "method_not_allowed" }, 405);
  }

  let input: string;
  try {
    const body = await req.json();
    input = typeof body?.url === "string" ? body.url.trim() : "";
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  if (!input || !hostAllowed(input)) {
    return json({ error: "unsupported_url" }, 400);
  }

  let current = input;
  let html = "";

  try {
    for (let hop = 0; hop < MAX_REDIRECTS; hop++) {
      const res = await fetch(current, {
        redirect: "manual",
        headers: {
          "user-agent": USER_AGENT,
          "accept-language": "es-MX,es;q=0.9",
          accept: "text/html,application/xhtml+xml",
        },
      });

      const location = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && location) {
        const next = new URL(location, current).toString();
        // Un redirect fuera de Google significa que el enlace no era de Maps.
        if (!hostAllowed(next)) return json({ error: "unsupported_url" }, 400);
        current = next;
        res.body?.cancel();
        if (hasCoords(current)) break;
        continue;
      }

      if (res.ok) html = await readCapped(res);
      else res.body?.cancel();
      break;
    }
  } catch {
    return json({ error: "fetch_failed" }, 502);
  }

  if (hasCoords(current)) return json({ url: current });

  // Algunos interstitials guardan el destino real en un meta refresh o un href.
  if (html) {
    const link = html.match(/https:\/\/(?:www\.)?google\.[a-z.]+\/maps[^"'<\s\\]+/);
    if (link?.[0]) {
      const candidate = link[0].replace(/&amp;/g, "&");
      if (hasCoords(candidate)) return json({ url: candidate });
    }
    const coords = coordsFromHtml(html);
    if (coords) return json({ url: current, ...coords });
  }

  return json({ url: current });
});
