// Vista previa de los enlaces en WhatsApp, Telegram, Facebook, etc.
//
// Esas apps piden la pagina, leen las etiquetas Open Graph y no ejecutan
// JavaScript, asi que del index.html de una SPA no sacan nada. Vercel corre este
// archivo antes de servir `/`: a esos robots les contesta un HTML minimo con los
// datos del evento, y a las personas no las toca.
//
// Si algo falla se deja pasar la peticion: peor que quedarse sin vista previa es
// tirar el calendario.
//
// No importa nada de src/ a proposito. Se compila aparte, fuera de Vite, y los
// modulos de la app usan import.meta.env, que aqui no existe.

export const config = { matcher: "/", runtime: "nodejs" };

declare const process: { env: Record<string, string | undefined> };

// iMessage se anuncia como facebookexternalhit.
const PREVIEW_BOTS =
  /whatsapp|facebookexternalhit|facebot|telegrambot|twitterbot|slackbot|discordbot|linkedinbot|skypeuripreview/i;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

interface EventRow {
  title: string;
  date: string;
  type: "comunidad" | "equipo";
  time: string | null;
  place: string | null;
  image_url: string | null;
  distance: string | null;
  elevation: string | null;
}

interface Preview {
  title: string;
  description: string;
  image: string;
  url: string;
}

async function fetchEvent(id: string): Promise<EventRow | null> {
  const base = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!base || !key) return null;

  const res = await fetch(
    `${base}/rest/v1/eventos?id=eq.${id}&select=title,date,type,time,place,image_url,distance,elevation`,
    // WhatsApp no espera mucho: mejor la vista generica que ninguna.
    { headers: { apikey: key }, signal: AbortSignal.timeout(3000) }
  );
  if (!res.ok) throw new Error(`Supabase respondio ${res.status}`);
  const rows = (await res.json()) as EventRow[];
  return rows[0] ?? null;
}

// Mismos formatos que src/lib/format.ts.
function longDate(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

function time12(time: string): string {
  const [h, m] = time.split(":").map(Number);
  if (h == null || m == null || isNaN(h) || isNaN(m)) return time;
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "p.m." : "a.m."}`;
}

function eventPreview(event: EventRow, id: string, origin: string): Preview {
  const date = longDate(event.date);
  const details = [
    date.charAt(0).toUpperCase() + date.slice(1),
    event.time && time12(event.time),
    event.type === "equipo" && event.distance && `${event.distance} km`,
    event.type === "equipo" && event.elevation && `+${event.elevation} m`,
    // Al final: suele ser una direccion larga y WhatsApp recorta.
    event.place,
  ];
  return {
    title: event.title,
    description: details.filter(Boolean).join(" · "),
    // Las fotos llegan a pesar 2 MB y WhatsApp descarta las de mas de ~600 kB sin
    // avisar. El optimizador de Vercel (ver vercel.json) las entrega reducidas.
    image: event.image_url
      ? `${origin}/_vercel/image?url=${encodeURIComponent(event.image_url)}&w=1200&q=75`
      : `${origin}/icon-512.png`,
    url: `${origin}/?evento=${id}`,
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function previewHtml(p: Preview): string {
  const og = (property: string, content: string) =>
    `<meta property="og:${property}" content="${escapeHtml(content)}" />`;
  return `<!doctype html>
<html lang="es" prefix="og: https://ogp.me/ns#">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(p.title)}</title>
<meta name="description" content="${escapeHtml(p.description)}" />
${og("site_name", "PerroSOS MTB")}
${og("type", "website")}
${og("locale", "es_MX")}
${og("title", p.title)}
${og("description", p.description)}
${og("image", p.image)}
${og("url", p.url)}
<meta name="twitter:card" content="summary_large_image" />
</head>
<body><a href="${escapeHtml(p.url)}">${escapeHtml(p.title)}</a></body>
</html>`;
}

export default async function middleware(request: Request): Promise<Response | undefined> {
  if (!PREVIEW_BOTS.test(request.headers.get("user-agent") ?? "")) return undefined;

  try {
    const { origin, searchParams } = new URL(request.url);
    const id = searchParams.get("evento");

    let preview: Preview = {
      title: "PerroSOS MTB",
      description: "Calendario de rodadas y eventos MTB",
      image: `${origin}/icon-512.png`,
      url: `${origin}/`,
    };

    if (id && UUID.test(id)) {
      try {
        const event = await fetchEvent(id);
        if (event) preview = eventPreview(event, id, origin);
      } catch (e) {
        console.error("Vista previa sin datos del evento:", e);
      }
    }

    return new Response(previewHtml(preview), {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
      },
    });
  } catch (e) {
    console.error("Vista previa fallida:", e);
    return undefined;
  }
}
