const TMDB_BASE = "https://api.themoviedb.org/3";
const MAX_PAGE = 500;
const MAX_QUERY_LEN = 100;

function jsonError(message, status = 400) {
  return Response.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } }
  );
}

export async function onRequestGet(context) {
  const { request, env } = context;

  const readToken = (env.TMDB_READ_TOKEN || "").trim();
  const apiKey = (env.TMDB_API_KEY || "").trim();
  if (!readToken && !apiKey) {
    return jsonError("Server misconfiguration: TMDB secret missing.", 500);
  }

  const url = new URL(request.url);
  const action = url.searchParams.get("action") || "";
  const rawPage = parseInt(url.searchParams.get("page") || "1", 10);
  const page = Number.isFinite(rawPage) ? Math.min(MAX_PAGE, Math.max(1, rawPage)) : 1;

  let path = "";
  const queryParams = new URLSearchParams({ language: "en-US" });
  let edgeTtl = 10800;

  switch (action) {
    case "trending": {
      const type = url.searchParams.get("type") || "all";
      const safeType = ["all", "movie", "tv"].includes(type) ? type : "all";
      path = `/trending/${safeType}/week`;
      queryParams.set("page", String(page));
      edgeTtl = 7200;
      break;
    }
    case "now_playing": {
      path = "/movie/now_playing";
      queryParams.set("page", String(page));
      edgeTtl = 10800;
      break;
    }
    case "popular": {
      path = "/movie/popular";
      queryParams.set("page", String(page));
      edgeTtl = 10800;
      break;
    }
    case "tv_popular": {
      path = "/tv/popular";
      queryParams.set("page", String(page));
      edgeTtl = 10800;
      break;
    }
    case "search": {
      const query = (url.searchParams.get("query") || "").trim().slice(0, MAX_QUERY_LEN);
      if (!query) {
        return Response.json({ results: [], total_pages: 0, total_results: 0 });
      }
      const filterType = url.searchParams.get("type") || "multi";
      const safeEndpoint = ["movie", "tv", "multi"].includes(filterType) ? filterType : "multi";
      path = `/search/${safeEndpoint}`;
      queryParams.set("query", query);
      queryParams.set("include_adult", "false");
      queryParams.set("page", String(page));
      edgeTtl = 1800; // 30 minutes edge cache for searches
      break;
    }
    case "details": {
      const id = url.searchParams.get("id") || "";
      const type = url.searchParams.get("type") || "movie";
      if (!/^\d{1,10}$/.test(id) || (type !== "movie" && type !== "tv")) {
        return jsonError("Invalid TMDB ID or media type.", 400);
      }
      path = `/${type}/${id}`;
      // Bundle Season 1 episodes for TV so opening a show costs 1 request instead of 2
      queryParams.set("append_to_response", type === "tv" ? "videos,season/1" : "videos");
      edgeTtl = 43200; // 12 hours
      break;
    }
    case "season": {
      const id = url.searchParams.get("id") || "";
      const season = url.searchParams.get("season") || "1";
      if (!/^\d{1,10}$/.test(id) || !/^\d{1,4}$/.test(season)) {
        return jsonError("Invalid TMDB ID or season number.", 400);
      }
      path = `/tv/${id}/season/${season}`;
      edgeTtl = 43200; // 12 hours
      break;
    }
    default:
      return jsonError("Invalid action parameter.", 400);
  }

  // Normalized edge cache key (no secrets in key)
  const cacheKey = new Request(`https://tmdb-cache.internal${path}?${queryParams.toString()}`);
  const cache = caches.default;
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  const upstreamUrl = new URL(`${TMDB_BASE}${path}?${queryParams.toString()}`);
  const upstreamHeaders = { Accept: "application/json" };
  if (readToken) {
    upstreamHeaders.Authorization = `Bearer ${readToken}`;
  } else {
    upstreamUrl.searchParams.set("api_key", apiKey);
  }

  const upstreamRes = await fetch(upstreamUrl.toString(), { headers: upstreamHeaders });
  const bodyText = await upstreamRes.text();

  const browserTtl = action === "search" ? 600 : 3600;
  const response = new Response(bodyText, {
    status: upstreamRes.status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": upstreamRes.ok
        ? `public, max-age=${browserTtl}, s-maxage=${edgeTtl}`
        : "no-store",
    },
  });

  if (upstreamRes.ok) {
    context.waitUntil(cache.put(cacheKey, response.clone()));
  }

  return response;
}
