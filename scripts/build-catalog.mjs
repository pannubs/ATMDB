import fs from "node:fs/promises";
import path from "node:path";

const TMDB_BASE = "https://api.themoviedb.org/3";
const READ_TOKEN = (process.env.TMDB_READ_TOKEN || "").trim();
const API_KEY = (process.env.TMDB_API_KEY || "").trim();

if (!READ_TOKEN && !API_KEY) {
  console.error("Missing TMDB_READ_TOKEN or TMDB_API_KEY environment variable.");
  process.exit(1);
}

const DATA_DIR = path.resolve("public/data");
const DETAILS_DIR = path.join(DATA_DIR, "details");

async function tmdbGet(endpoint, params = {}) {
  const url = new URL(`${TMDB_BASE}${endpoint}`);
  url.searchParams.set("language", "en-US");
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, String(v));
  }
  const headers = { Accept: "application/json" };
  if (READ_TOKEN) headers.Authorization = `Bearer ${READ_TOKEN}`;
  else url.searchParams.set("api_key", API_KEY);

  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`TMDB ${endpoint} failed (${res.status})`);
  return res.json();
}

function slimCard(raw, fallbackType) {
  const type = raw.media_type || fallbackType || (raw.first_air_date ? "tv" : "movie");
  if (type !== "movie" && type !== "tv") return null;
  return {
    id: raw.id,
    type,
    title: raw.title || raw.name || "Untitled",
    release_date: raw.release_date || raw.first_air_date || "",
    vote_average: typeof raw.vote_average === "number" ? Number(raw.vote_average.toFixed(1)) : 0,
    poster_path: raw.poster_path || null,
    genre_ids: (raw.genre_ids || []).slice(0, 3),
  };
}

function slimDetails(data, type) {
  const trailer =
    (data.videos?.results || []).find((v) => v.site === "YouTube" && v.type === "Trailer") ||
    (data.videos?.results || []).find((v) => v.site === "YouTube") ||
    null;

  const out = {
    id: data.id,
    type,
    title: type === "tv" ? data.name : data.title,
    date: type === "tv" ? data.first_air_date || "" : data.release_date || "",
    poster_path: data.poster_path || null,
    backdrop_path: data.backdrop_path || null,
    vote_average: typeof data.vote_average === "number" ? Number(data.vote_average.toFixed(1)) : 0,
    runtime: data.runtime || null,
    number_of_seasons: data.number_of_seasons || null,
    genres: (data.genres || []).slice(0, 3).map((g) => g.name),
    overview: data.overview || "",
    trailerKey: trailer ? trailer.key : null,
  };

  if (type === "tv") {
    out.seasons = (data.seasons || [])
      .filter((s) => s.season_number > 0)
      .map((s) => ({ season_number: s.season_number, episode_count: s.episode_count || 1 }));

    const s1 = data["season/1"];
    if (s1 && Array.isArray(s1.episodes)) {
      out.season1Episodes = s1.episodes.map((e) => ({
        episode_number: e.episode_number,
        name: e.name || "",
      }));
    }
  }

  return out;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  console.log("Fetching TMDB catalog lists...");
  const [
    nowP1,
    popP1, popP2,
    trendAllP1, trendAllP2,
    trendMovieP1, trendMovieP2,
    trendTvP1, trendTvP2,
    tvPopP1, tvPopP2,
  ] = await Promise.all([
    tmdbGet("/movie/now_playing", { page: 1 }),
    tmdbGet("/movie/popular", { page: 1 }),
    tmdbGet("/movie/popular", { page: 2 }),
    tmdbGet("/trending/all/week", { page: 1 }),
    tmdbGet("/trending/all/week", { page: 2 }),
    tmdbGet("/trending/movie/week", { page: 1 }),
    tmdbGet("/trending/movie/week", { page: 2 }),
    tmdbGet("/trending/tv/week", { page: 1 }),
    tmdbGet("/trending/tv/week", { page: 2 }),
    tmdbGet("/tv/popular", { page: 1 }),
    tmdbGet("/tv/popular", { page: 2 }),
  ]);

  const toList = (pages, fallbackType) => {
    const seen = new Set();
    const out = [];
    for (const p of pages) {
      for (const r of p.results || []) {
        const item = slimCard(r, fallbackType);
        if (!item) continue;
        const key = `${item.type}-${item.id}`;
        if (!seen.has(key)) {
          seen.add(key);
          out.push(item);
        }
      }
    }
    return out;
  };

  const lists = {
    now_playing: toList([nowP1], "movie"),
    popular: toList([popP1, popP2], "movie"),
    trending_all: toList([trendAllP1, trendAllP2], null),
    trending_movie: toList([trendMovieP1, trendMovieP2], "movie"),
    trending_tv: toList([trendTvP1, trendTvP2], "tv"),
    tv_popular: toList([tvPopP1, tvPopP2], "tv"),
  };

  // Deduplicated local search index across all fetched lists
  const uniqueMap = new Map();
  for (const arr of Object.values(lists)) {
    for (const item of arr) {
      const key = `${item.type}-${item.id}`;
      if (!uniqueMap.has(key)) uniqueMap.set(key, item);
    }
  }
  const allUnique = Array.from(uniqueMap.values());
  console.log(`Found ${allUnique.length} unique catalog titles. Fetching full details...`);

  await fs.rm(DETAILS_DIR, { recursive: true, force: true });
  await fs.mkdir(DETAILS_DIR, { recursive: true });

  const prebuiltKeys = [];
  const BATCH_SIZE = 10;

  for (let i = 0; i < allUnique.length; i += BATCH_SIZE) {
    const batch = allUnique.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async (item) => {
        try {
          const append = item.type === "tv" ? "videos,season/1" : "videos";
          const raw = await tmdbGet(`/${item.type}/${item.id}`, { append_to_response: append });
          const clean = slimDetails(raw, item.type);
          const key = `${item.type}-${item.id}`;
          await fs.writeFile(path.join(DETAILS_DIR, `${key}.json`), JSON.stringify(clean));
          prebuiltKeys.push(key);
        } catch (err) {
          console.warn(`Skipped ${item.type}-${item.id}: ${err.message}`);
        }
      })
    );
    await sleep(300);
  }

  const catalog = {
    generatedAt: new Date().toISOString(),
    ...lists,
    index: allUnique,
    prebuilt: prebuiltKeys,
  };

  await fs.writeFile(path.join(DATA_DIR, "catalog.json"), JSON.stringify(catalog));
  console.log(`Done! Saved catalog.json + ${prebuiltKeys.length} static detail files.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
