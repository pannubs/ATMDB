export async function onRequest(context) {
  const { request, env, next } = context;
  const reqUrl = new URL(request.url);

  // Double safeguard: never touch non-API routes
  if (!reqUrl.pathname.startsWith("/api/")) {
    return next();
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    return Response.json({ error: "Method not allowed." }, { status: 405 });
  }

  const allowedOrigins = new Set([reqUrl.origin]);
  if (env.ALLOWED_ORIGIN) {
    env.ALLOWED_ORIGIN.split(",")
      .map((o) => o.trim().replace(/\/$/, ""))
      .filter(Boolean)
      .forEach((o) => allowedOrigins.add(o));
  }

  const origin = request.headers.get("Origin");
  const referer = request.headers.get("Referer");
  const secFetchSite = request.headers.get("Sec-Fetch-Site");

  if (origin && !allowedOrigins.has(origin)) {
    return Response.json({ error: "Forbidden origin." }, { status: 403 });
  }

  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "same-site") {
    return Response.json({ error: "Cross-site requests blocked." }, { status: 403 });
  }

  if (!secFetchSite) {
    let validReferer = false;
    if (referer) {
      try {
        validReferer = allowedOrigins.has(new URL(referer).origin);
      } catch {
        validReferer = false;
      }
    }
    if (!validReferer) {
      return Response.json({ error: "Direct API access is not permitted." }, { status: 403 });
    }
  }

  if (env.API_RATE_LIMITER) {
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const { success } = await env.API_RATE_LIMITER.limit({ key: `${ip}:tmdb` });
    if (!success) {
      return Response.json(
        { error: "Too many searches. Please wait a minute." },
        { status: 429, headers: { "Retry-After": "60" } }
      );
    }
  }

  const response = await next();
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "same-origin");

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
