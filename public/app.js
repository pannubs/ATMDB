const DOWNLOAD_ORIGIN = "https://streamrip.fun";
const IMG_POSTER = "https://image.tmdb.org/t/p/w342";
const IMG_THUMB = "https://image.tmdb.org/t/p/w92";
const IMG_BACKDROP = "https://image.tmdb.org/t/p/w1280";

const PLACEHOLDER_POSTER =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='450'%3E%3Crect width='100%25' height='100%25' fill='%23141722'/%3E%3Ctext x='50%25' y='50%25' fill='%2364748b' font-family='sans-serif' font-size='16' text-anchor='middle'%3ENo Poster%3C/text%3E%3C/svg%3E";

const GENRE_MAP = {
  28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime",
  99: "Documentary", 18: "Drama", 10751: "Family", 14: "Fantasy", 36: "History",
  27: "Horror", 10402: "Music", 9648: "Mystery", 10749: "Romance", 878: "Sci-Fi",
  10770: "TV Movie", 53: "Thriller", 10752: "War", 37: "Western",
  10759: "Action & Adventure", 10765: "Sci-Fi & Fantasy", 10768: "War & Politics",
};

const SERVERS = [
  {
    id: "server1",
    name: "Server 1 (Premium)",
    getUrl: ({ type, id, title, season, episode }) =>
      type === "tv"
        ? `https://embed.vidrift.net/embed/tv/${id}/${season}/${episode}`
        : `https://embed.vidrift.net/embed/movie/${id}?title=${encodeURIComponent(title)}&brand=CineStream&brandColor=e11d48&download=1`,
  },
  {
    id: "server2",
    name: "Server 2",
    getUrl: ({ type, id, season, episode }) =>
      type === "tv"
        ? `https://player.vidmario.net/embed/tv/${id}/${season}/${episode}`
        : `https://player.vidmario.net/embed/movie/${id}`,
  },
  {
    id: "server3",
    name: "Server 3 (Gold)",
    getUrl: ({ type, id, season, episode }) =>
      type === "tv"
        ? `https://player.vidgold.net/embed/tv/${id}/${season}/${episode}`
        : `https://player.vidgold.net/embed/movie/${id}?primarycolor=e11d48&secondarycolor=0b0c11&iconcolor=eef3fb&iconsize=1.3&font=Verdana`,
  },
  {
    id: "server4",
    name: "Server 4",
    getUrl: ({ type, id, season, episode }) =>
      type === "tv"
        ? `https://vidqueen.st/embed/tv/${id}/${season}/${episode}`
        : `https://vidqueen.st/embed/movie/${id}`,
  },
  {
    id: "server5",
    name: "Server 5 (Premium)",
    getUrl: ({ type, id, season, episode }) =>
      type === "tv"
        ? `https://vidbolt.xyz/tv/${id}/${season}/${episode}`
        : `https://vidbolt.xyz/movie/${id}`,
  },
];

// Browser Cache Helper (cuts repeat Function calls to 0)
const CACHE_PREFIX = "cs_cache_";
const MAX_CACHE_ENTRIES = 100;

function readCache(key) {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const entry = JSON.parse(raw);
    if (Date.now() > entry.exp) {
      localStorage.removeItem(CACHE_PREFIX + key);
      return null;
    }
    return entry.val;
  } catch {
    return null;
  }
}

function writeCache(key, val, ttlMs) {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX)) keys.push(k);
    }
    if (keys.length >= MAX_CACHE_ENTRIES) {
      keys.slice(0, 20).forEach((k) => localStorage.removeItem(k));
    }
    localStorage.setItem(
      CACHE_PREFIX + key,
      JSON.stringify({ exp: Date.now() + ttlMs, val })
    );
  } catch {
    // Ignore storage quota errors
  }
}

// App State
const state = {
  activeTab: "home",
  previousView: "home",
  // Pre-built static catalog
  staticCatalog: null,
  prebuiltSet: new Set(),
  localIndex: [],
  // Home view state
  homeType: "all",
  homeSort: "default",
  homePage: 1,
  homeTotalPages: 1,
  homeTrending: [],
  cachedNowShowing: [],
  cachedPopular: [],
  cachedTvPopular: [],
  // Grid view state
  gridMode: "search",
  gridQuery: "",
  gridType: "multi",
  gridSort: "default",
  gridPage: 1,
  gridTotalPages: 1,
  gridItems: [],
  isSearching: false,
  // Local dropdown state
  suggItems: [],
  suggIndex: -1,
  // Active detail media
  media: null,
  workspaceMode: "watch",
  serverId: SERVERS[0].id,
};

const $ = (id) => document.getElementById(id);
const els = {
  topBar: $("top-bar"),
  bottomNav: $("bottom-nav"),
  brandHome: $("brand-home"),
  searchForm: $("search-form"),
  searchInput: $("search-input"),
  searchBtn: $("search-btn"),
  clearSearch: $("clear-search"),
  suggestions: $("suggestions"),
  recentRow: $("recent-row"),

  homeView: $("home-view"),
  nowShowingRow: $("now-showing-row"),
  seeAllNow: $("see-all-now"),
  homeTypePills: $("home-type-pills"),
  homeSortSelect: $("home-sort-select"),
  trendingGrid: $("trending-grid"),
  homeLoadMore: $("home-load-more"),
  popularList: $("popular-list"),
  seeAllPopular: $("see-all-popular"),

  gridView: $("grid-view"),
  gridTitle: $("grid-title"),
  gridStatus: $("grid-status"),
  gridTypePills: $("grid-type-pills"),
  gridSortSelect: $("grid-sort-select"),
  gridBackBtn: $("grid-back-btn"),
  gridContainer: $("grid-container"),
  gridLoadMore: $("grid-load-more"),

  detailView: $("detail-view"),
  detailBackdrop: $("detail-backdrop"),
  detailBack: $("detail-back"),
  detailBookmark: $("detail-bookmark"),
  detailTypeBadge: $("detail-type-badge"),
  detailTitle: $("detail-title"),
  detailGenres: $("detail-genres"),
  detailRating: $("detail-rating"),
  detailDurationLabel: $("detail-duration-label"),
  detailDuration: $("detail-duration"),
  detailIdLabel: $("detail-id-label"),
  detailOverview: $("detail-overview"),
  btnTrailer: $("btn-trailer"),
  ctaWatch: $("cta-watch"),
  ctaDownload: $("cta-download"),

  episodeBar: $("episode-bar"),
  tvSeasonWrap: $("tv-season-wrap"),
  tvEpisodeWrap: $("tv-episode-wrap"),
  seasonSelect: $("season-select"),
  episodeSelect: $("episode-select"),
  animeEpWrap: $("anime-ep-wrap"),
  animeEpInput: $("anime-ep-input"),

  workspacePanel: $("workspace-panel"),
  tabWatch: $("tab-watch"),
  tabDownload: $("tab-download"),
  watchPane: $("watch-pane"),
  downloadPane: $("download-pane"),
  videoPlayer: $("video-player"),
  serverButtons: $("server-buttons"),
  playerNotice: $("player-notice"),

  sandboxToggle: $("sandbox-toggle"),
  openDirectTab: $("open-direct-tab"),
  downloadShell: $("download-shell"),
};

// Utilities
const escapeHtml = (str = "") =>
  String(str).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));

function formatRuntime(minutes) {
  if (!minutes) return "N/A";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function normalizeItem(raw, fallbackType = "movie") {
  const mediaType =
    raw.media_type ||
    raw.type ||
    (fallbackType !== "multi" && fallbackType !== "all"
      ? fallbackType
      : raw.first_air_date
      ? "tv"
      : "movie");

  if (mediaType !== "movie" && mediaType !== "tv") return null;

  const date = raw.release_date || raw.first_air_date || raw.date || "";
  return {
    id: Number(raw.id),
    type: mediaType,
    title: raw.title || raw.name || "Untitled",
    year: date ? date.slice(0, 4) : "—",
    date,
    rating: typeof raw.vote_average === "number" ? raw.vote_average : 0,
    poster_path: raw.poster_path || null,
    backdrop_path: raw.backdrop_path || null,
    overview: raw.overview || "",
    poster: raw.poster_path ? `${IMG_POSTER}${raw.poster_path}` : PLACEHOLDER_POSTER,
    backdrop: raw.backdrop_path
      ? `${IMG_BACKDROP}${raw.backdrop_path}`
      : raw.poster_path
      ? `${IMG_BACKDROP}${raw.poster_path}`
      : PLACEHOLDER_POSTER,
    thumb: raw.poster_path ? `${IMG_THUMB}${raw.poster_path}` : PLACEHOLDER_POSTER,
    genre_ids: raw.genre_ids || [],
  };
}

function sortItems(items, sortBy) {
  const copy = [...items];
  if (sortBy === "rating") copy.sort((a, b) => b.rating - a.rating);
  else if (sortBy === "newest") copy.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  return copy;
}

// Dynamic API Wrapper (with localStorage cache + friendly quota message)
async function apiTmdb(action, params = {}, cacheTtlMs = 0) {
  const qs = new URLSearchParams({ action, ...params }).toString();
  if (cacheTtlMs > 0) {
    const hit = readCache(qs);
    if (hit) return hit;
  }

  const res = await fetch(`/api/tmdb?${qs}`);
  if (res.status === 429 || res.status === 503) {
    throw new Error("Live search is temporarily busy. You can still browse the catalog or enter a TMDB ID directly.");
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Request failed (${res.status})`);
  }

  const data = await res.json();
  if (cacheTtlMs > 0) writeCache(qs, data, cacheTtlMs);
  return data;
}

// Watchlist & Recent Searches
function getWatchlist() {
  try { return JSON.parse(localStorage.getItem("cinestream_watchlist") || "[]"); }
  catch { return []; }
}

function isInWatchlist(id, type) {
  return getWatchlist().some((i) => i.id === id && i.type === type);
}

function toggleWatchlist(media) {
  if (!media || media.type === "anime") return;
  const list = getWatchlist();
  const idx = list.findIndex((i) => i.id === media.id && i.type === media.type);
  if (idx >= 0) {
    list.splice(idx, 1);
  } else {
    list.unshift({
      id: media.id,
      type: media.type,
      title: media.title,
      poster_path: media.poster_path,
      vote_average: media.rating,
      release_date: media.date,
    });
  }
  localStorage.setItem("cinestream_watchlist", JSON.stringify(list));
  els.detailBookmark.classList.toggle("saved", isInWatchlist(media.id, media.type));
  syncHeroSaveButton();
}

function getRecent() {
  try { return JSON.parse(localStorage.getItem("cinestream_recent") || "[]"); }
  catch { return []; }
}

function saveRecent(query) {
  if (!query || query.length < 2) return;
  const updated = [query, ...getRecent().filter((q) => q.toLowerCase() !== query.toLowerCase())].slice(0, 6);
  localStorage.setItem("cinestream_recent", JSON.stringify(updated));
  renderRecent();
}

function renderRecent() {
  const list = getRecent();
  if (!list.length) {
    els.recentRow.classList.add("hidden");
    return;
  }
  els.recentRow.classList.remove("hidden");
  els.recentRow.innerHTML =
    `<span>Recent:</span>` +
    list.map((q) => `<button type="button" class="recent-chip" data-q="${escapeHtml(q)}">${escapeHtml(q)}</button>`).join("");
}

// Card Markup
function cardMarkup(item, cls = "grid-card") {
  return `
    <article class="${cls}" data-id="${item.id}" data-type="${item.type}">
      <div class="poster-wrap">
        <img src="${item.poster}" alt="${escapeHtml(item.title)}" loading="lazy" />
        <span class="type-tag">${item.type}</span>
        ${item.rating > 0 ? `<span class="score-tag">&#9733; ${item.rating.toFixed(1)}</span>` : ""}
      </div>
      <div class="card-title">${escapeHtml(item.title)}</div>
      <div class="card-sub">
        <span>${item.year}</span>
        <span>#${item.id}</span>
      </div>
    </article>
  `;
}

// Navigation
function setActiveNav(tab) {
  state.activeTab = tab;
  document.querySelectorAll(".nav-btn, .dnav-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tab);
  });
}

function teardownEmbeds() {
  els.videoPlayer.src = "";
  els.downloadShell.innerHTML = "";
}

function showHome() {
  teardownEmbeds();
  state.previousView = "home";
  setActiveNav("home");
  els.topBar.classList.remove("hidden");
  els.bottomNav.classList.remove("hidden");
  els.homeView.classList.remove("hidden");
  els.gridView.classList.add("hidden");
  els.detailView.classList.add("hidden");
  syncHeroSaveButton();
  window.scrollTo(0, 0);
}

function showGridView({ title, status = "", showTypeFilter = false, showBack = false }) {
  teardownEmbeds();
  state.previousView = "grid";
  els.topBar.classList.remove("hidden");
  els.bottomNav.classList.remove("hidden");
  els.homeView.classList.add("hidden");
  els.detailView.classList.add("hidden");
  els.gridView.classList.remove("hidden");

  els.gridTitle.textContent = title;
  els.gridStatus.textContent = status;
  els.gridTypePills.classList.toggle("hidden", !showTypeFilter);
  els.gridBackBtn.classList.toggle("hidden", !showBack);
  window.scrollTo(0, 0);
}

function renderGridContainer(emptyMsg = "Nothing to display.") {
  const list = sortItems(state.gridItems, state.gridSort);
  if (!list.length) {
    els.gridContainer.innerHTML = `<p class="status-text">${escapeHtml(emptyMsg)}</p>`;
    return;
  }
  els.gridContainer.innerHTML = list.map((item) => cardMarkup(item, "grid-card")).join("");
}

// Static-First Home Initialization (0 Cloudflare Function Calls!)
async function initHome() {
  renderRecent();

  try {
    const staticRes = await fetch("/data/catalog.json");
    if (staticRes.ok) {
      const cat = await staticRes.json();
      state.staticCatalog = cat;
      state.prebuiltSet = new Set(cat.prebuilt || []);
      state.localIndex = (cat.index || []).map((i) => normalizeItem(i, i.type)).filter(Boolean);
      state.cachedNowShowing = (cat.now_playing || []).map((i) => normalizeItem(i, "movie")).filter(Boolean);
      state.cachedPopular = (cat.popular || []).map((i) => normalizeItem(i, "movie")).filter(Boolean);
      state.cachedTvPopular = (cat.tv_popular || []).map((i) => normalizeItem(i, "tv")).filter(Boolean);

      renderHomeCarousels();
      loadHomeTrending(true);
      return;
    }
  } catch {
    // Static catalog not built yet; fall back cleanly to /api/tmdb
  }

  // Fallback if GitHub Action has not run yet
  try {
    const [nowData, popData] = await Promise.all([
      apiTmdb("now_playing", {}, 3600000),
      apiTmdb("popular", {}, 3600000),
    ]);
    state.cachedNowShowing = (nowData.results || []).map((m) => normalizeItem(m, "movie")).filter(Boolean);
    state.cachedPopular = (popData.results || []).map((m) => normalizeItem(m, "movie")).filter(Boolean);
    state.localIndex = [...state.cachedNowShowing, ...state.cachedPopular];
    renderHomeCarousels();
    loadHomeTrending(true);
  } catch (err) {
    els.nowShowingRow.innerHTML = `<p class="status-text">${escapeHtml(err.message)}</p>`;
  }
}

function renderHomeCarousels() {
  els.nowShowingRow.innerHTML = state.cachedNowShowing
    .slice(0, 12)
    .map((item) => cardMarkup(item, "carousel-card"))
    .join("");

  els.popularList.innerHTML = state.cachedPopular
    .slice(0, 10)
    .map((movie) => {
      const pills = movie.genre_ids
        .slice(0, 3)
        .filter((gid) => GENRE_MAP[gid])
        .map((gid) => `<span class="genre-pill">${GENRE_MAP[gid]}</span>`)
        .join("");
      return `
        <article class="popular-item" data-id="${movie.id}" data-type="movie">
          <img class="popular-thumb" src="${movie.poster}" alt="${escapeHtml(movie.title)}" loading="lazy" />
          <div class="popular-info">
            <h3>${escapeHtml(movie.title)}</h3>
            <div class="card-sub">
              <span>&#9733; ${movie.rating ? movie.rating.toFixed(1) : "N/A"} TMDB</span>
              <span>${movie.year} &bull; #${movie.id}</span>
            </div>
            <div class="genre-pills">${pills}</div>
          </div>
        </article>
      `;
    })
    .join("");

  initHeroCarousel();
}

async function loadHomeTrending(reset = true) {
  const staticKey = `trending_${state.homeType}`;
  if (reset && state.staticCatalog && Array.isArray(state.staticCatalog[staticKey])) {
    state.homePage = 2;
    state.homeTotalPages = 5;
    state.homeTrending = state.staticCatalog[staticKey]
      .map((i) => normalizeItem(i, state.homeType))
      .filter(Boolean);
    els.homeLoadMore.classList.remove("hidden");
    renderHomeTrending();
    return;
  }

  if (reset) {
    state.homePage = 1;
    state.homeTrending = [];
    els.trendingGrid.innerHTML = `<p class="status-text">Loading trending...</p>`;
  }

  try {
    const data = await apiTmdb("trending", { type: state.homeType, page: state.homePage }, 3600000);
    const parsed = (data.results || []).map((r) => normalizeItem(r, state.homeType)).filter(Boolean);
    state.homeTrending = reset ? parsed : [...state.homeTrending, ...parsed];
    state.homeTotalPages = data.total_pages || 1;
    els.homeLoadMore.classList.toggle("hidden", state.homePage >= state.homeTotalPages);
    renderHomeTrending();
  } catch (err) {
    els.trendingGrid.innerHTML = `<p class="status-text">${escapeHtml(err.message)}</p>`;
  }
}

function renderHomeTrending() {
  const sorted = sortItems(state.homeTrending, state.homeSort);
  els.trendingGrid.innerHTML = sorted.map((item) => cardMarkup(item, "grid-card")).join("");
}

// Search — Strictly Triggered on Submit / Click Search (ZERO keystroke API calls)
async function runSearch(query, reset = true) {
  const clean = query.trim();
  if (!clean) {
    showHome();
    return;
  }
  if (state.isSearching) return;

  state.isSearching = true;
  els.searchBtn.disabled = true;
  state.gridMode = "search";
  state.gridQuery = clean;
  setActiveNav("explore");

  if (reset) {
    state.gridPage = 1;
    state.gridItems = [];
    saveRecent(clean);
    showGridView({
      title: `Results for "${clean}"`,
      status: "Searching TMDB...",
      showTypeFilter: true,
    });
    els.gridContainer.innerHTML = "";
  }

  try {
    // 6-hour browser cache on identical searches
    const data = await apiTmdb(
      "search",
      { query: clean, type: state.gridType, page: state.gridPage },
      6 * 3600 * 1000
    );
    const parsed = (data.results || []).map((r) => normalizeItem(r, state.gridType)).filter(Boolean);
    state.gridItems = reset ? parsed : [...state.gridItems, ...parsed];
    state.gridTotalPages = data.total_pages || 1;
    els.gridStatus.textContent = data.total_results
      ? `${data.total_results.toLocaleString()} titles found`
      : "No matches found.";
    els.gridLoadMore.classList.toggle("hidden", state.gridPage >= state.gridTotalPages);
    renderGridContainer("No movies or TV shows matched your search.");
  } catch (err) {
    // Graceful fallback: show local static catalog matches if live search is rate-limited
    const localHits = filterLocalCatalog(clean);
    if (reset && localHits.length) {
      state.gridItems = localHits;
      els.gridStatus.textContent = `${err.message} Showing ${localHits.length} catalog matches:`;
      els.gridLoadMore.classList.add("hidden");
      renderGridContainer();
    } else {
      els.gridStatus.textContent = err.message;
    }
  } finally {
    state.isSearching = false;
    els.searchBtn.disabled = false;
  }
}

async function loadPopularTv(reset = true) {
  state.gridMode = "tv";
  setActiveNav("tv");

  if (reset && state.cachedTvPopular.length) {
    state.gridPage = 2;
    state.gridTotalPages = 5;
    state.gridItems = state.cachedTvPopular;
    showGridView({ title: "Popular TV Shows" });
    els.gridLoadMore.classList.remove("hidden");
    renderGridContainer("No TV shows available.");
    return;
  }

  if (reset) {
    state.gridPage = 1;
    state.gridItems = [];
    showGridView({ title: "Popular TV Shows", status: "Loading TV shows..." });
    els.gridContainer.innerHTML = "";
  }

  try {
    const data = await apiTmdb("tv_popular", { page: state.gridPage }, 3600000);
    const parsed = (data.results || []).map((r) => normalizeItem(r, "tv")).filter(Boolean);
    state.gridItems = reset ? parsed : [...state.gridItems, ...parsed];
    state.gridTotalPages = data.total_pages || 1;
    els.gridStatus.textContent = "";
    els.gridLoadMore.classList.toggle("hidden", state.gridPage >= state.gridTotalPages);
    renderGridContainer("Could not load TV shows.");
  } catch (err) {
    els.gridStatus.textContent = err.message;
  }
}

// Local-Only Instant Filtering (0 Network / 0 Function Calls While Typing)
function filterLocalCatalog(query) {
  const needle = query.toLowerCase();
  return state.localIndex
    .filter((item) => item.title.toLowerCase().includes(needle))
    .slice(0, 6);
}

els.searchInput.addEventListener("input", () => {
  const q = els.searchInput.value.trim();
  els.clearSearch.classList.toggle("hidden", !q);

  if (!q) {
    closeSuggestions();
    return;
  }

  const directItems = [];
  if (/^\d+$/.test(q)) {
    const num = Number(q);
    directItems.push(
      { id: num, type: "movie", title: `Open Movie #${num} (Watch & Download)`, year: "Direct ID", thumb: PLACEHOLDER_POSTER, rating: 0 },
      { id: num, type: "tv", title: `Open TV Show #${num} (Watch & Download)`, year: "Direct ID", thumb: PLACEHOLDER_POSTER, rating: 0 },
      { id: num, type: "anime", title: `Open Anime #${num} (AniList Download)`, year: "Direct ID", thumb: PLACEHOLDER_POSTER, rating: 0 }
    );
  }

  const localHits = filterLocalCatalog(q);
  state.suggItems = [...directItems, ...localHits];
  state.suggIndex = -1;
  renderSuggestions(q);
});

function renderSuggestions(query) {
  const rows = state.suggItems
    .map(
      (item, idx) => `
      <div class="sugg-item ${idx === state.suggIndex ? "active" : ""}" data-idx="${idx}">
        <img class="sugg-thumb" src="${item.thumb}" alt="" />
        <div class="sugg-meta">
          <div class="sugg-title">${escapeHtml(item.title)}</div>
          <div class="sugg-sub">${item.type.toUpperCase()} &bull; ${item.year} &bull; #${item.id}${item.rating ? ` &bull; &#9733; ${item.rating.toFixed(1)}` : ""}</div>
        </div>
      </div>`
    )
    .join("");

  const footer = `<div class="sugg-footer" id="sugg-run-search">Click Search to find "${escapeHtml(query)}" across all of TMDB &rarr;</div>`;
  els.suggestions.innerHTML = rows + footer;
  els.suggestions.classList.add("open");
}

function closeSuggestions() {
  els.suggestions.classList.remove("open");
  state.suggItems = [];
  state.suggIndex = -1;
}

// Unified Detail Workspace (Static Prebuilt JSON -> localStorage -> /api/tmdb)
async function fetchTitleDetails(id, type) {
  const key = `${type}-${id}`;

  // 1. Static pre-built JSON (0 Function calls!)
  if (state.prebuiltSet.has(key)) {
    try {
      const res = await fetch(`/data/details/${key}.json`);
      if (res.ok) return { fromStatic: true, data: await res.json() };
    } catch {
      // Fall through to dynamic
    }
  }

  // 2. Dynamic /api/tmdb with 24-hour localStorage cache
  const raw = await apiTmdb("details", { id, type }, 24 * 3600 * 1000);
  const trailer =
    (raw.videos?.results || []).find((v) => v.site === "YouTube" && v.type === "Trailer") ||
    (raw.videos?.results || []).find((v) => v.site === "YouTube") ||
    null;

  return {
    fromStatic: false,
    data: {
      id: raw.id,
      type,
      title: type === "tv" ? raw.name : raw.title,
      date: type === "tv" ? raw.first_air_date || "" : raw.release_date || "",
      poster_path: raw.poster_path || null,
      backdrop_path: raw.backdrop_path || null,
      vote_average: raw.vote_average || 0,
      runtime: raw.runtime || null,
      number_of_seasons: raw.number_of_seasons || null,
      genres: (raw.genres || []).slice(0, 3).map((g) => g.name),
      overview: raw.overview || "",
      trailerKey: trailer ? trailer.key : null,
      seasons: (raw.seasons || []).filter((s) => s.season_number > 0),
      season1Episodes: raw["season/1"]?.episodes || null,
    },
  };
}

async function openDetails(id, type) {
  closeSuggestions();
  teardownEmbeds();

  els.topBar.classList.add("hidden");
  els.bottomNav.classList.add("hidden");
  els.homeView.classList.add("hidden");
  els.gridView.classList.add("hidden");
  els.detailView.classList.remove("hidden");
  els.workspacePanel.classList.add("hidden");
  els.episodeBar.classList.add("hidden");
  window.scrollTo(0, 0);

  state.media = {
    id: Number(id),
    type,
    title: `Loading #${id}...`,
    poster_path: null,
    rating: 0,
    date: "",
    season: 1,
    episode: 1,
    seasons: [],
    season1Episodes: null,
    trailerKey: null,
  };

  els.detailTypeBadge.textContent = type.toUpperCase();
  els.detailTitle.textContent = state.media.title;
  els.detailGenres.textContent = "";
  els.detailRating.textContent = "--";
  els.detailDuration.textContent = "--";
  els.detailIdLabel.textContent = `#${id}`;
  els.detailOverview.textContent = "";
  els.detailBackdrop.src = PLACEHOLDER_POSTER;
  els.detailBookmark.classList.toggle("hidden", type === "anime");

  if (type === "anime") {
    state.media.title = `Anime #${id}`;
    els.detailTitle.textContent = `Anime (AniList #${id})`;
    els.detailDurationLabel.textContent = "Source";
    els.detailDuration.textContent = "AniList";
    els.detailOverview.textContent = "Direct episode download lookup via AniList ID.";
    els.btnTrailer.classList.add("hidden");
    els.ctaWatch.classList.add("hidden");
    els.tabWatch.classList.add("hidden");
    els.episodeBar.classList.remove("hidden");
    els.tvSeasonWrap.classList.add("hidden");
    els.tvEpisodeWrap.classList.add("hidden");
    els.animeEpWrap.classList.remove("hidden");
    els.animeEpInput.value = 1;
    activateWorkspace("download");
    return;
  }

  els.btnTrailer.classList.remove("hidden");
  els.ctaWatch.classList.remove("hidden");
  els.tabWatch.classList.remove("hidden");
  els.animeEpWrap.classList.add("hidden");

  try {
    const { data } = await fetchTitleDetails(id, type);
    state.media = {
      ...state.media,
      title: data.title || `TMDB #${id}`,
      poster_path: data.poster_path,
      rating: data.vote_average || 0,
      date: data.date || "",
      seasons: data.seasons || [],
      season1Episodes: data.season1Episodes || null,
      trailerKey: data.trailerKey || null,
    };

    const heroImg = data.backdrop_path || data.poster_path;
    els.detailBackdrop.src = heroImg ? `${IMG_BACKDROP}${heroImg}` : PLACEHOLDER_POSTER;
    els.detailTitle.textContent = state.media.title;
    els.detailGenres.innerHTML = data.genres?.length
      ? data.genres.map((g) => `<span>${escapeHtml(g)}</span>`).join(`<span class="dot">&bull;</span>`)
      : `<span>${type === "tv" ? "TV Series" : "Movie"}</span>`;

    els.detailRating.textContent = data.vote_average ? `${Number(data.vote_average).toFixed(1)}/10` : "N/A";
    els.detailOverview.textContent = data.overview || "No overview available.";
    els.detailBookmark.classList.toggle("saved", isInWatchlist(state.media.id, type));

    if (type === "tv") {
      els.detailDurationLabel.textContent = "Seasons";
      const sCount = data.number_of_seasons || Math.max(1, state.media.seasons.length);
      els.detailDuration.textContent = `${sCount} ${sCount === 1 ? "Season" : "Seasons"}`;
      await setupTvSeasons();
    } else {
      els.detailDurationLabel.textContent = "Duration";
      els.detailDuration.textContent = formatRuntime(data.runtime);
      els.episodeBar.classList.add("hidden");
    }
  } catch (err) {
    // Direct ID fallback: Watch & Download STILL work even if TMDB metadata fails
    els.detailTitle.textContent = `${type.toUpperCase()} #${id}`;
    els.detailOverview.textContent = `${err.message} You can still use Watch Online or Download below.`;
    if (type === "tv") {
      state.media.seasons = [{ season_number: 1, episode_count: 24 }];
      await setupTvSeasons();
    }
  }
}

async function setupTvSeasons() {
  const list = state.media.seasons.length
    ? state.media.seasons
    : [{ season_number: 1, episode_count: 10 }];

  els.episodeBar.classList.remove("hidden");
  els.tvSeasonWrap.classList.remove("hidden");
  els.tvEpisodeWrap.classList.remove("hidden");
  els.seasonSelect.innerHTML = list
    .map((s) => `<option value="${s.season_number}">Season ${s.season_number}</option>`)
    .join("");

  await loadSeasonEpisodes(list[0].season_number, false);
}

async function loadSeasonEpisodes(seasonNum, refreshWorkspace = true) {
  if (!state.media) return;
  const sNum = Number(seasonNum);
  state.media.season = sNum;
  state.media.episode = 1;

  // Use bundled Season 1 episodes directly (0 extra Function calls!)
  if (sNum === 1 && Array.isArray(state.media.season1Episodes) && state.media.season1Episodes.length) {
    renderEpisodeOptions(state.media.season1Episodes);
    if (refreshWorkspace && !els.workspacePanel.classList.contains("hidden")) renderActiveWorkspace();
    return;
  }

  try {
    const data = await apiTmdb("season", { id: state.media.id, season: sNum }, 24 * 3600 * 1000);
    renderEpisodeOptions(data.episodes || []);
  } catch {
    const sObj = state.media.seasons.find((s) => s.season_number === sNum);
    const count = Math.max(1, sObj?.episode_count || 1);
    els.episodeSelect.innerHTML = Array.from(
      { length: count },
      (_, i) => `<option value="${i + 1}">Episode ${i + 1}</option>`
    ).join("");
  }

  if (refreshWorkspace && !els.workspacePanel.classList.contains("hidden")) {
    renderActiveWorkspace();
  }
}

function renderEpisodeOptions(episodes) {
  els.episodeSelect.innerHTML = episodes.length
    ? episodes
        .map((ep) => `<option value="${ep.episode_number}">Ep ${ep.episode_number}${ep.name ? `: ${escapeHtml(ep.name)}` : ""}</option>`)
        .join("")
    : `<option value="1">Episode 1</option>`;
}

// Workspace Switching
function activateWorkspace(mode, scroll = true) {
  if (!state.media) return;
  state.workspaceMode = mode;
  els.workspacePanel.classList.remove("hidden");

  const isWatch = mode === "watch" && state.media.type !== "anime";
  els.tabWatch.classList.toggle("active", isWatch);
  els.tabDownload.classList.toggle("active", !isWatch);
  els.watchPane.classList.toggle("hidden", !isWatch);
  els.downloadPane.classList.toggle("hidden", isWatch);

  renderActiveWorkspace();
  if (scroll) els.workspacePanel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderActiveWorkspace() {
  if (!state.media) return;
  if (state.workspaceMode === "watch" && state.media.type !== "anime") {
    els.downloadShell.innerHTML = "";
    loadStreamPlayer();
  } else {
    els.videoPlayer.src = "";
    loadDownloadPanel();
  }
}

function renderServerButtons() {
  els.serverButtons.innerHTML = SERVERS.map(
    (s) => `<button type="button" class="server-btn" data-server="${s.id}">${escapeHtml(s.name)}</button>`
  ).join("");
}

function updateServerHighlight() {
  els.serverButtons.querySelectorAll(".server-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.server === state.serverId);
  });
}

function loadStreamPlayer() {
  if (!state.media) return;
  if (state.serverId === "trailer") {
    updateServerHighlight();
    if (state.media.trailerKey) {
      els.videoPlayer.src = `https://www.youtube.com/embed/${encodeURIComponent(state.media.trailerKey)}?autoplay=1`;
      els.playerNotice.textContent = "Playing official YouTube trailer.";
    } else {
      els.videoPlayer.src = "";
      els.playerNotice.textContent = "No official YouTube trailer available on TMDB.";
    }
    return;
  }

  const server = SERVERS.find((s) => s.id === state.serverId) || SERVERS[0];
  state.serverId = server.id;
  updateServerHighlight();

  els.videoPlayer.src = server.getUrl(state.media);
  const ep = state.media.type === "tv" ? ` • S${state.media.season}E${state.media.episode}` : "";
  els.playerNotice.textContent = `Streaming via ${server.name}${ep}. Switch servers above if playback buffers.`;
}

function loadDownloadPanel() {
  if (!state.media) return;
  const { type, id, season = 1, episode = 1 } = state.media;
  const path =
    type === "tv"
      ? `/tv/${id}/${season}/${episode}`
      : type === "anime"
      ? `/anime/${id}/${episode}`
      : `/movie/${id}`;

  const directUrl = `${DOWNLOAD_ORIGIN}${path}`;
  els.openDirectTab.href = directUrl;

  const iframe = document.createElement("iframe");
  iframe.src = directUrl;
  iframe.title = "Download Links";
  iframe.referrerPolicy = "no-referrer";
  if (els.sandboxToggle.checked) {
    iframe.sandbox = "allow-scripts allow-same-origin allow-forms allow-downloads";
  }

  els.downloadShell.innerHTML = "";
  els.downloadShell.appendChild(iframe);
}

// =========================================================
// Glassmorphism Hero Carousel & Live Theme Customiser
// =========================================================
let heroSlides = [];
let heroIdx = 0;
let heroTimer = null;

function applyGlassTheme(themeName) {
  const valid = ["nebula", "amber", "cinema"].includes(themeName) ? themeName : "nebula";
  document.documentElement.setAttribute("data-theme", valid);
  localStorage.setItem("cinestream_glass_theme", valid);
  document.querySelectorAll(".theme-dot").forEach((dot) => {
    dot.classList.toggle("active", dot.dataset.theme === valid);
  });
}

function syncHeroSaveButton() {
  const saveBtn = $("hero-save-btn");
  const item = heroSlides[heroIdx];
  if (saveBtn && item) {
    saveBtn.classList.toggle("saved", isInWatchlist(item.id, item.type));
  }
}

function renderHeroSlide(index) {
  if (!heroSlides.length) return;
  heroIdx = (index + heroSlides.length) % heroSlides.length;
  const item = heroSlides[heroIdx];

  const spotlight = $("hero-spotlight");
  if (!spotlight) return;
  spotlight.classList.remove("hidden");

  $("hero-backdrop").src = item.backdrop || item.poster;
  $("hero-badge").textContent = item.type === "tv" ? "FEATURED SERIES" : "NOW SHOWING";
  $("hero-rating").textContent = item.rating ? `★ ${item.rating.toFixed(1)}` : "★ HD";
  $("hero-year").textContent = item.year || "2026";
  $("hero-title").textContent = item.title;
  $("hero-overview").textContent =
    item.overview || "Stream in HD or open direct download links instantly from the catalog.";

  $("hero-genres").innerHTML = (item.genre_ids || [])
    .slice(0, 3)
    .filter((gid) => GENRE_MAP[gid])
    .map((gid) => `<span>${GENRE_MAP[gid]}</span>`)
    .join("");

  syncHeroSaveButton();

  $("hero-dots").innerHTML = heroSlides
    .map((_, i) => `<button type="button" class="hero-dot ${i === heroIdx ? "active" : ""}" data-idx="${i}" aria-label="Slide ${i + 1}"></button>`)
    .join("");
}

function restartHeroTimer() {
  clearInterval(heroTimer);
  heroTimer = setInterval(() => {
    if (!els.homeView.classList.contains("hidden") && heroSlides.length > 1) {
      renderHeroSlide(heroIdx + 1);
    }
  }, 6500);
}

function initHeroCarousel() {
  heroSlides = (state.cachedNowShowing.length ? state.cachedNowShowing : state.cachedPopular).slice(0, 5);
  if (!heroSlides.length) return;
  renderHeroSlide(0);
  restartHeroTimer();
}

// Event Listeners
document.querySelectorAll(".theme-dot").forEach((dot) => {
  dot.addEventListener("click", () => applyGlassTheme(dot.dataset.theme));
});

$("hero-prev")?.addEventListener("click", () => {
  renderHeroSlide(heroIdx - 1);
  restartHeroTimer();
});

$("hero-next")?.addEventListener("click", () => {
  renderHeroSlide(heroIdx + 1);
  restartHeroTimer();
});

$("hero-dots")?.addEventListener("click", (e) => {
  const dot = e.target.closest(".hero-dot");
  if (!dot) return;
  renderHeroSlide(Number(dot.dataset.idx));
  restartHeroTimer();
});

$("hero-watch-btn")?.addEventListener("click", async () => {
  const item = heroSlides[heroIdx];
  if (!item) return;
  await openDetails(item.id, item.type);
  state.serverId = SERVERS[0].id;
  activateWorkspace("watch");
});

$("hero-dl-btn")?.addEventListener("click", async () => {
  const item = heroSlides[heroIdx];
  if (!item) return;
  await openDetails(item.id, item.type);
  activateWorkspace("download");
});

$("hero-save-btn")?.addEventListener("click", () => {
  const item = heroSlides[heroIdx];
  if (!item) return;
  toggleWatchlist(item);
});

els.brandHome.addEventListener("click", () => {
  els.searchInput.value = "";
  els.clearSearch.classList.add("hidden");
  closeSuggestions();
  showHome();
});

els.searchForm.addEventListener("submit", (e) => {
  e.preventDefault();
  closeSuggestions();
  runSearch(els.searchInput.value, true);
});

els.clearSearch.addEventListener("click", () => {
  els.searchInput.value = "";
  els.clearSearch.classList.add("hidden");
  closeSuggestions();
  showHome();
});

document.addEventListener("keydown", (e) => {
  if (e.key === "/" && document.activeElement !== els.searchInput && els.detailView.classList.contains("hidden")) {
    e.preventDefault();
    els.searchInput.focus();
  } else if (e.key === "Escape") {
    if (!els.detailView.classList.contains("hidden")) els.detailBack.click();
    else closeSuggestions();
  }
});

els.searchInput.addEventListener("keydown", (e) => {
  if (!els.suggestions.classList.contains("open")) return;
  if (e.key === "ArrowDown" && state.suggItems.length) {
    e.preventDefault();
    state.suggIndex = (state.suggIndex + 1) % state.suggItems.length;
    renderSuggestions(els.searchInput.value.trim());
  } else if (e.key === "ArrowUp" && state.suggItems.length) {
    e.preventDefault();
    state.suggIndex = (state.suggIndex - 1 + state.suggItems.length) % state.suggItems.length;
    renderSuggestions(els.searchInput.value.trim());
  } else if (e.key === "Enter" && state.suggIndex >= 0) {
    e.preventDefault();
    const picked = state.suggItems[state.suggIndex];
    closeSuggestions();
    if (picked) openDetails(picked.id, picked.type);
  }
});

els.suggestions.addEventListener("click", (e) => {
  if (e.target.closest("#sugg-run-search")) {
    closeSuggestions();
    runSearch(els.searchInput.value, true);
    return;
  }
  const row = e.target.closest(".sugg-item");
  if (!row) return;
  const picked = state.suggItems[Number(row.dataset.idx)];
  closeSuggestions();
  if (picked) openDetails(picked.id, picked.type);
});

document.addEventListener("click", (e) => {
  if (!e.target.closest(".search-wrap")) closeSuggestions();
});

els.recentRow.addEventListener("click", (e) => {
  const chip = e.target.closest(".recent-chip");
  if (!chip) return;
  els.searchInput.value = chip.dataset.q;
  els.clearSearch.classList.remove("hidden");
  runSearch(chip.dataset.q, true);
});

[els.nowShowingRow, els.trendingGrid, els.popularList, els.gridContainer].forEach((container) => {
  container.addEventListener("click", (e) => {
    const card = e.target.closest("[data-id][data-type]");
    if (card) openDetails(card.dataset.id, card.dataset.type);
  });
});

els.homeTypePills.addEventListener("click", (e) => {
  const pill = e.target.closest(".pill");
  if (!pill) return;
  els.homeTypePills.querySelectorAll(".pill").forEach((p) => p.classList.remove("active"));
  pill.classList.add("active");
  state.homeType = pill.dataset.type;
  loadHomeTrending(true);
});

els.homeSortSelect.addEventListener("change", () => {
  state.homeSort = els.homeSortSelect.value;
  renderHomeTrending();
});

els.homeLoadMore.addEventListener("click", () => {
  state.homePage += 1;
  loadHomeTrending(false);
});

els.seeAllNow.addEventListener("click", () => {
  state.gridMode = "static";
  state.gridItems = state.cachedNowShowing;
  state.gridSort = "default";
  els.gridSortSelect.value = "default";
  els.gridLoadMore.classList.add("hidden");
  showGridView({ title: "Now Showing", showBack: true });
  renderGridContainer();
});

els.seeAllPopular.addEventListener("click", () => {
  state.gridMode = "static";
  state.gridItems = state.cachedPopular;
  state.gridSort = "default";
  els.gridSortSelect.value = "default";
  els.gridLoadMore.classList.add("hidden");
  showGridView({ title: "Popular Movies", showBack: true });
  renderGridContainer();
});

els.gridTypePills.addEventListener("click", (e) => {
  const pill = e.target.closest(".pill");
  if (!pill) return;
  els.gridTypePills.querySelectorAll(".pill").forEach((p) => p.classList.remove("active"));
  pill.classList.add("active");
  state.gridType = pill.dataset.type;
  if (state.gridMode === "search" && state.gridQuery) runSearch(state.gridQuery, true);
});

els.gridSortSelect.addEventListener("change", () => {
  state.gridSort = els.gridSortSelect.value;
  renderGridContainer();
});

els.gridLoadMore.addEventListener("click", () => {
  state.gridPage += 1;
  if (state.gridMode === "search") runSearch(state.gridQuery, false);
  else if (state.gridMode === "tv") loadPopularTv(false);
});

els.gridBackBtn.addEventListener("click", showHome);

document.querySelectorAll(".nav-btn, .dnav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const tab = btn.dataset.tab;
    if (tab === "home") showHome();
    else if (tab === "explore") {
      setActiveNav("explore");
      state.gridMode = "search";
      state.gridItems = [];
      els.gridLoadMore.classList.add("hidden");
      showGridView({
        title: "Search Movies, TV & IDs",
        status: "Type a title and click Search, or enter a TMDB / AniList ID.",
        showTypeFilter: true,
      });
      els.gridContainer.innerHTML = "";
      els.searchInput.focus();
    } else if (tab === "tv") {
      loadPopularTv(true);
    } else if (tab === "watchlist") {
      setActiveNav("watchlist");
      state.gridMode = "watchlist";
      state.gridItems = getWatchlist().map((i) => normalizeItem(i, i.type)).filter(Boolean);
      els.gridLoadMore.classList.add("hidden");
      showGridView({ title: "My Watchlist" });
      renderGridContainer("Your watchlist is empty. Tap the bookmark icon on any title to save it.");
    }
  });
});

els.detailBack.addEventListener("click", () => {
  teardownEmbeds();
  els.detailView.classList.add("hidden");
  els.topBar.classList.remove("hidden");
  els.bottomNav.classList.remove("hidden");
  if (state.previousView === "grid") {
    els.gridView.classList.remove("hidden");
    if (state.gridMode === "watchlist") {
      state.gridItems = getWatchlist().map((i) => normalizeItem(i, i.type)).filter(Boolean);
      renderGridContainer("Your watchlist is empty.");
    }
  } else {
    els.homeView.classList.remove("hidden");
    syncHeroSaveButton();
  }
});

els.detailBookmark.addEventListener("click", () => toggleWatchlist(state.media));
els.ctaWatch.addEventListener("click", () => {
  state.serverId = SERVERS[0].id;
  activateWorkspace("watch");
});
els.ctaDownload.addEventListener("click", () => activateWorkspace("download"));
els.btnTrailer.addEventListener("click", () => {
  state.serverId = "trailer";
  activateWorkspace("watch");
});
els.tabWatch.addEventListener("click", () => {
  if (state.serverId === "trailer") state.serverId = SERVERS[0].id;
  activateWorkspace("watch", false);
});
els.tabDownload.addEventListener("click", () => activateWorkspace("download", false));

els.serverButtons.addEventListener("click", (e) => {
  const btn = e.target.closest(".server-btn");
  if (!btn) return;
  state.serverId = btn.dataset.server;
  loadStreamPlayer();
});

els.seasonSelect.addEventListener("change", () => loadSeasonEpisodes(els.seasonSelect.value, true));
els.episodeSelect.addEventListener("change", () => {
  if (!state.media) return;
  state.media.episode = Number(els.episodeSelect.value);
  if (!els.workspacePanel.classList.contains("hidden")) renderActiveWorkspace();
});
els.animeEpInput.addEventListener("change", () => {
  if (!state.media) return;
  state.media.episode = Math.max(1, Number(els.animeEpInput.value) || 1);
  if (!els.workspacePanel.classList.contains("hidden")) renderActiveWorkspace();
});
els.sandboxToggle.addEventListener("change", () => {
  if (state.workspaceMode === "download") loadDownloadPanel();
});

// Boot
applyGlassTheme(localStorage.getItem("cinestream_glass_theme") || "nebula");
renderServerButtons();
initHome();
