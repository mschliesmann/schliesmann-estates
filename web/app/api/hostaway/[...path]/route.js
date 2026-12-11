// Hostaway relay. The booking API on Cloud Run calls api.hostaway.com from
// Google's shared egress IPs, and on 2026-09-30 Hostaway's edge started
// answering every one of those calls with an empty 403 (token creation and
// plain API calls alike) while the same key worked from anywhere else. This
// route lets the booking API reach Hostaway through Netlify's egress instead:
// set HOSTAWAY_BASE=https://schliesmannestates.com/api/hostaway and
// HOSTAWAY_PROXY_KEY on the Cloud Run service, and the same HOSTAWAY_PROXY_KEY
// here (Netlify > Project configuration > Environment variables).
//
// It is a dumb pipe: same method, path, query, body, Authorization header,
// and status code, nothing cached, nothing logged beyond the status. Without
// a matching x-se-proxy-key it refuses, so it cannot be used as an open relay.

export const dynamic = "force-dynamic";

const UPSTREAM = "https://api.hostaway.com";
const FORWARD_REQUEST_HEADERS = ["authorization", "content-type", "accept", "cache-control"];
const FORWARD_RESPONSE_HEADERS = ["content-type", "x-ratelimit-limit", "x-ratelimit-remaining", "x-ratelimit-retry-after"];

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

async function relay(request, context) {
  const expectedKey = (process.env.HOSTAWAY_PROXY_KEY || "").trim();
  const providedKey = (request.headers.get("x-se-proxy-key") || "").trim();
  if (!expectedKey || !providedKey || providedKey !== expectedKey) {
    return json(403, { ok: false, error: "forbidden" });
  }

  const params = await context.params;
  const segments = Array.isArray(params?.path) ? params.path : [];
  if (!segments.length || segments.some((s) => s === "." || s === "..")) {
    return json(400, { ok: false, error: "bad_path" });
  }

  const incoming = new URL(request.url);
  const target = `${UPSTREAM}/${segments.map(encodeURIComponent).join("/")}${incoming.search}`;

  const headers = {};
  for (const name of FORWARD_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers[name] = value;
  }

  const method = request.method.toUpperCase();
  const hasBody = !["GET", "HEAD"].includes(method);
  const body = hasBody ? Buffer.from(await request.arrayBuffer()) : undefined;

  let upstream;
  try {
    upstream = await fetch(target, { method, headers, body, redirect: "manual", cache: "no-store" });
  } catch (err) {
    return json(502, { ok: false, error: "upstream_unreachable", detail: String(err?.message || err) });
  }

  const responseHeaders = { "cache-control": "no-store" };
  for (const name of FORWARD_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders[name] = value;
  }
  const payload = Buffer.from(await upstream.arrayBuffer());
  return new Response(payload, { status: upstream.status, headers: responseHeaders });
}

export const GET = relay;
export const POST = relay;
export const PUT = relay;
export const PATCH = relay;
export const DELETE = relay;
