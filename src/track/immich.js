// Immich REST API 客户端（纯 ES Module，同时兼容浏览器与 Node.js 22 CLI 脚本）。
// 拉取策略（三级自适应）：
//   1. GET /api/timeline/buckets + /api/timeline/bucket?withCoordinates=true（快、带时间、支持中国 bbox 预过滤）
//   2. POST /api/search/metadata（withExif: true，Stable 兜底，兼容 nextCursor 与旧版 nextPage）
//   3. GET /api/map/markers（仅 map.read 权限或手动选极速模式时兜底，不含拍摄时间）

export const CHINA_BBOX = '73,3.3,135.5,54';

export class ImmichError extends Error {
  constructor(code, detail = '', status = 0) {
    super(detail || code);
    this.name = 'ImmichError';
    this.code = code;
    this.detail = detail;
    this.status = status;
  }
}

export const normalizeBaseUrl = raw => {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  let u;
  try {
    u = new URL(trimmed);
  } catch {
    return '';
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
  const path = u.pathname.replace(/\/+$/, '').replace(/\/api$/i, '');
  return `${u.origin}${path}`;
};

export const isMixedContent = baseUrl => (
  typeof location === 'object'
  && location.protocol === 'https:'
  && typeof baseUrl === 'string'
  && baseUrl.startsWith('http://')
);

const validCoord = (lat, lon) => (
  typeof lat === 'number' && typeof lon === 'number'
  && Number.isFinite(lat) && Number.isFinite(lon)
  && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
  && !(Math.abs(lat) < 1e-6 && Math.abs(lon) < 1e-6) // 过滤 Null Island (0, 0)
);

const toEpochSec = raw => {
  if (!raw) return NaN;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms / 1000 : NaN;
};

const parseBound = (raw, endOfDay = false) => {
  if (!raw) return NaN;
  const s = String(raw).trim();
  if (!s) return NaN;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return Date.parse(`${s}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}+08:00`) / 1000;
  }
  const ms = Date.parse(s);
  return Number.isFinite(ms) ? ms / 1000 : NaN;
};

const toIsoBound = (sec, endOfDay = false) => (
  Number.isFinite(sec) ? new Date(sec * 1000).toISOString() : undefined
);

export const immichRequest = async (cfg, apiPath, { method = 'GET', body = null, responseType = 'json', signal } = {}) => {
  const baseUrl = normalizeBaseUrl(cfg?.baseUrl);
  if (!baseUrl) throw new ImmichError('invalid-url', 'Invalid Immich server URL');
  const proxyBase = cfg?.proxyBase ? String(cfg.proxyBase).replace(/\/+$/, '') : '';
  if (!proxyBase && isMixedContent(baseUrl)) {
    throw new ImmichError('mixed-content', 'HTTPS page cannot request HTTP Immich server directly');
  }
  const url = proxyBase ? `${proxyBase}${apiPath}` : `${baseUrl}${apiPath}`;
  const headers = {
    Accept: responseType === 'blob' ? 'image/*,*/*' : 'application/json',
  };
  if (cfg?.apiKey) headers['x-api-key'] = String(cfg.apiKey).trim();
  if (proxyBase) headers['x-immich-target'] = baseUrl;
  if (body != null) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: body != null ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError' || signal?.aborted) throw new ImmichError('aborted', 'Request aborted');
    throw new ImmichError('cors-or-network', String(err?.message ?? err));
  }

  if (!res.ok) {
    let detail = '';
    try {
      const text = await res.text();
      if (text) {
        try {
          const parsed = JSON.parse(text);
          detail = parsed?.message || parsed?.error || text.slice(0, 200);
        } catch {
          detail = text.slice(0, 200);
        }
      }
    } catch { /* 忽略读取错误体失败 */ }
    if (Array.isArray(detail)) detail = detail.join('; ');
    if (res.status === 401) throw new ImmichError('unauthorized', detail || 'Invalid API key', 401);
    if (res.status === 403) throw new ImmichError('forbidden', detail || 'Insufficient API key permission', 403);
    if (res.status === 404) throw new ImmichError('not-found', detail || 'Endpoint not found', 404);
    if (res.status === 502 && proxyBase) throw new ImmichError('cors-or-network', detail || 'Upstream unreachable', 502);
    throw new ImmichError('http', detail || `HTTP ${res.status}`, res.status);
  }

  if (responseType === 'blob') return res.blob();
  if (responseType === 'text') return res.text();
  if (res.status === 204) return null;
  return res.json();
};

export const testImmichConnection = async (cfg, signal) => {
  const baseUrl = normalizeBaseUrl(cfg?.baseUrl);
  if (!baseUrl) throw new ImmichError('invalid-url', 'Invalid Immich server URL');
  let userName = '';
  let version = null;
  let canReadUser = false;
  let canReadAsset = false;
  let canReadMap = false;

  try {
    const me = await immichRequest(cfg, '/api/users/me', { signal });
    userName = me?.name || me?.email || '';
    canReadUser = true;
  } catch (err) {
    if (err.code !== 'forbidden' && err.code !== 'not-found') throw err;
  }

  try {
    const v = await immichRequest(cfg, '/api/server/version', { signal });
    if (v && Number.isFinite(v.major)) version = `v${v.major}.${v.minor}.${v.patch}`;
  } catch (err) {
    if (err.code === 'aborted' || err.code === 'unauthorized') throw err;
  }

  try {
    await immichRequest(cfg, '/api/timeline/buckets?isTrashed=false&withCoordinates=true', { signal });
    canReadAsset = true;
  } catch (err) {
    if (err.code === 'aborted' || err.code === 'unauthorized') throw err;
    if (err.code === 'not-found') {
      // 旧版无 timeline/buckets 时探测 search/metadata
      try {
        await immichRequest(cfg, '/api/search/metadata', { method: 'POST', body: { size: 1, withExif: true }, signal });
        canReadAsset = true;
      } catch (err2) {
        if (err2.code === 'aborted' || err2.code === 'unauthorized') throw err2;
      }
    }
  }

  try {
    await immichRequest(cfg, '/api/map/markers?isFavorite=true', { signal });
    canReadMap = true;
  } catch (err) {
    if (err.code === 'aborted' || err.code === 'unauthorized') throw err;
  }

  if (!canReadUser && !canReadAsset && !canReadMap) {
    throw new ImmichError('forbidden', 'API key needs asset.read or map.read permission', 403);
  }
  return { ok: true, baseUrl, userName, version, canReadUser, canReadAsset, canReadMap };
};

const runPool = async (items, limit, worker, signal) => {
  let cursor = 0;
  const n = Math.min(limit, items.length);
  const runners = Array.from({ length: n }, async () => {
    while (cursor < items.length) {
      if (signal?.aborted) throw new ImmichError('aborted', 'Request aborted');
      const idx = cursor++;
      await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
};

const pushTimelinePayload = (data, opts, out) => {
  if (!data) return;
  const { includeArchived, afterSec, beforeSec } = opts;
  const keepItem = (id, lat, lon, t, trashed, vis, archived, city, state) => {
    if (!id || trashed) return;
    if (vis === 'LOCKED') return;
    if (!includeArchived && (vis === 'ARCHIVE' || archived)) return;
    if (!validCoord(lat, lon)) return;
    if (Number.isFinite(afterSec) && Number.isFinite(t) && t < afterSec) return;
    if (Number.isFinite(beforeSec) && Number.isFinite(t) && t > beforeSec) return;
    out.push({ id: String(id), lat, lon, t, city: city || '', state: state || '' });
  };

  if (Array.isArray(data)) {
    for (const item of data) {
      const ex = item?.exifInfo ?? {};
      const lat = item?.latitude ?? ex.latitude;
      const lon = item?.longitude ?? ex.longitude;
      const t = toEpochSec(item?.fileCreatedAt || ex.dateTimeOriginal || item?.localDateTime);
      keepItem(item?.id, lat, lon, t, item?.isTrashed, item?.visibility, item?.isArchived, ex.city ?? item?.city, ex.state ?? item?.state);
    }
    return;
  }

  // Immich v1.133+ 列式数组结构
  if (Array.isArray(data.id)) {
    const ids = data.id;
    const lats = data.latitude;
    const lons = data.longitude;
    if (!Array.isArray(lats) || !Array.isArray(lons)) return;
    const times = data.fileCreatedAt;
    const trashed = data.isTrashed;
    const vis = data.visibility;
    const cities = data.city;
    const states = data.state;
    for (let i = 0; i < ids.length; i++) {
      const lat = lats[i];
      const lon = lons[i];
      const t = Array.isArray(times) ? toEpochSec(times[i]) : NaN;
      keepItem(
        ids[i],
        lat,
        lon,
        t,
        Array.isArray(trashed) ? trashed[i] : false,
        Array.isArray(vis) ? vis[i] : '',
        false,
        Array.isArray(cities) ? cities[i] : '',
        Array.isArray(states) ? states[i] : '',
      );
    }
  }
};

const monthKey = iso => (typeof iso === 'string' && iso.length >= 7 ? iso.slice(0, 7) : '');

const fetchViaTimeline = async (cfg, opts, onProgress, signal) => {
  const mkParams = useBbox => {
    const p = new URLSearchParams({ isTrashed: 'false', withCoordinates: 'true' });
    if (useBbox) p.set('bbox', CHINA_BBOX);
    if (cfg.withPartners) p.set('withPartners', 'true');
    if (!opts.includeArchived) p.set('visibility', 'timeline');
    return p;
  };

  let useBbox = true;
  let useVisibility = !opts.includeArchived;
  let buckets;
  const loadBuckets = async () => {
    const p = mkParams(useBbox);
    if (!useVisibility) p.delete('visibility');
    return immichRequest(cfg, `/api/timeline/buckets?${p.toString()}`, { signal });
  };
  try {
    buckets = await loadBuckets();
  } catch (err) {
    if (err.code === 'http' && err.status === 400) {
      // 旧版 Immich 可能不支持 bbox 或 visibility 参数
      useBbox = false;
      try {
        buckets = await loadBuckets();
      } catch (err2) {
        if (err2.code === 'http' && err2.status === 400 && useVisibility) {
          useVisibility = false;
          buckets = await loadBuckets();
        } else throw err2;
      }
    } else throw err;
  }

  if (!Array.isArray(buckets)) throw new ImmichError('http', 'Unexpected timeline buckets response');
  const afterMonth = monthKey(opts.afterRaw);
  const beforeMonth = monthKey(opts.beforeRaw);
  const filtered = buckets.filter(b => {
    const tb = b?.timeBucket;
    if (typeof tb !== 'string') return false;
    const mk = monthKey(tb);
    if (afterMonth && mk < afterMonth) return false;
    if (beforeMonth && mk > beforeMonth) return false;
    return true;
  });

  const out = [];
  let done = 0;
  const total = filtered.length;
  onProgress?.({ phase: 'fetch', strategy: 'timeline', done: 0, total, label: '', count: 0 });

  await runPool(filtered, 4, async b => {
    const p = mkParams(useBbox);
    if (!useVisibility) p.delete('visibility');
    p.set('timeBucket', b.timeBucket);
    const data = await immichRequest(cfg, `/api/timeline/bucket?${p.toString()}`, { signal });
    pushTimelinePayload(data, opts, out);
    done++;
    onProgress?.({ phase: 'fetch', strategy: 'timeline', done, total, label: b.timeBucket.slice(0, 7), count: out.length });
  }, signal);

  return { assets: out, strategy: 'timeline', hasTime: true, totalFetched: out.length };
};

const fetchViaSearch = async (cfg, opts, onProgress, signal) => {
  const { includeArchived, afterSec, beforeSec } = opts;
  const out = [];
  const seenIds = new Set();
  const seenTokens = new Set();
  let nextCursor = null;
  let nextPage = 1;
  let useCursor = true;
  let totalFetched = 0;
  const MAX_PAGES = 500;

  for (let i = 0; i < MAX_PAGES; i++) {
    if (signal?.aborted) throw new ImmichError('aborted', 'Request aborted');
    const body = { withExif: true, size: 1000, withDeleted: false };
    if (Number.isFinite(afterSec)) body.takenAfter = toIsoBound(afterSec);
    if (Number.isFinite(beforeSec)) body.takenBefore = toIsoBound(beforeSec, true);
    if (useCursor && nextCursor) body.cursor = nextCursor;
    else if (!useCursor && nextPage > 1) body.page = nextPage;
    else if (i > 0) break;

    let res;
    try {
      res = await immichRequest(cfg, '/api/search/metadata', { method: 'POST', body, signal });
    } catch (err) {
      // 如果旧版不支持 cursor，改用 page 重试第一页
      if (i === 0 && err.code === 'http' && err.status === 400 && useCursor) {
        useCursor = false;
        res = await immichRequest(cfg, '/api/search/metadata', {
          method: 'POST',
          body: { withExif: true, size: 1000, page: 1 },
          signal,
        });
      } else throw err;
    }

    const items = res?.assets?.items;
    if (!Array.isArray(items) || !items.length) break;

    let addedThisPage = 0;
    for (const item of items) {
      const id = item?.id ? String(item.id) : '';
      if (!id || seenIds.has(id)) continue;
      seenIds.add(id);
      addedThisPage++;
      totalFetched++;
      if (item.isTrashed || item.visibility === 'LOCKED') continue;
      if (!includeArchived && (item.isArchived || item.visibility === 'ARCHIVE')) continue;
      const ex = item.exifInfo ?? {};
      const lat = ex.latitude ?? item.latitude;
      const lon = ex.longitude ?? item.longitude;
      if (!validCoord(lat, lon)) continue;
      const t = toEpochSec(item.fileCreatedAt || ex.dateTimeOriginal || item.localDateTime);
      if (Number.isFinite(afterSec) && Number.isFinite(t) && t < afterSec) continue;
      if (Number.isFinite(beforeSec) && Number.isFinite(t) && t > beforeSec) continue;
      out.push({ id, lat, lon, t, city: ex.city || '', state: ex.state || '' });
    }

    onProgress?.({ phase: 'fetch', strategy: 'search', done: i + 1, total: 0, label: String(totalFetched), count: out.length });

    // 防护某些旧版本 Immich 分页重复返回第 1 页的死循环 Bug
    if (addedThisPage === 0) break;

    if (res?.assets?.nextCursor) {
      useCursor = true;
      const tok = `c:${res.assets.nextCursor}`;
      if (seenTokens.has(tok)) break;
      seenTokens.add(tok);
      nextCursor = res.assets.nextCursor;
    } else if (res?.assets?.nextPage != null && res.assets.nextPage !== '') {
      useCursor = false;
      const tok = `p:${res.assets.nextPage}`;
      if (seenTokens.has(tok)) break;
      seenTokens.add(tok);
      nextPage = Number(res.assets.nextPage);
      if (!Number.isFinite(nextPage)) break;
    } else {
      break;
    }
  }

  return { assets: out, strategy: 'search', hasTime: true, totalFetched };
};

const fetchViaMarkers = async (cfg, opts, onProgress, signal) => {
  const { includeArchived, afterSec, beforeSec } = opts;
  const p = new URLSearchParams();
  if (!includeArchived) p.set('isArchived', 'false');
  if (cfg.withPartners) p.set('withPartners', 'true');
  if (Number.isFinite(afterSec)) p.set('fileCreatedAfter', toIsoBound(afterSec));
  if (Number.isFinite(beforeSec)) p.set('fileCreatedBefore', toIsoBound(beforeSec, true));
  const qs = p.toString();
  onProgress?.({ phase: 'fetch', strategy: 'markers', done: 0, total: 1, label: '', count: 0 });
  const list = await immichRequest(cfg, `/api/map/markers${qs ? `?${qs}` : ''}`, { signal });
  if (!Array.isArray(list)) throw new ImmichError('http', 'Unexpected map markers response');
  const out = [];
  for (const m of list) {
    if (!m?.id || !validCoord(m.lat, m.lon)) continue;
    out.push({ id: String(m.id), lat: m.lat, lon: m.lon, t: NaN, city: m.city || '', state: m.state || '' });
  }
  onProgress?.({ phase: 'fetch', strategy: 'markers', done: 1, total: 1, label: '', count: out.length });
  return { assets: out, strategy: 'markers', hasTime: false, totalFetched: list.length };
};

const dedupeAssets = assets => {
  const seen = new Set();
  const out = [];
  for (const a of assets) {
    if (!a.id || seen.has(a.id)) continue;
    seen.add(a.id);
    out.push(a);
  }
  return out;
};

/**
 * 自适应拉取 Immich 带 GPS 坐标的照片列表。
 * @returns {Promise<{ assets: Array<{id,lat,lon,t,city,state}>, strategy: 'timeline'|'search'|'markers', hasTime: boolean, totalFetched: number }>}
 */
export const fetchImmichAssets = async (cfg, onProgress, signal) => {
  const opts = {
    includeArchived: Boolean(cfg?.includeArchived),
    afterRaw: cfg?.after || '',
    beforeRaw: cfg?.before || '',
    afterSec: parseBound(cfg?.after, false),
    beforeSec: parseBound(cfg?.before, true),
  };

  if (cfg?.mode === 'markers') {
    const res = await fetchViaMarkers(cfg, opts, onProgress, signal);
    return { ...res, assets: dedupeAssets(res.assets) };
  }

  const fatal = err => err.code === 'aborted' || err.code === 'invalid-url' || err.code === 'mixed-content' || err.code === 'cors-or-network' || err.code === 'unauthorized';

  try {
    const res = await fetchViaTimeline(cfg, opts, onProgress, signal);
    return { ...res, assets: dedupeAssets(res.assets) };
  } catch (err) {
    if (fatal(err)) throw err;
    if (err.code === 'forbidden') {
      const res = await fetchViaMarkers(cfg, opts, onProgress, signal);
      return { ...res, assets: dedupeAssets(res.assets) };
    }
    try {
      const res = await fetchViaSearch(cfg, opts, onProgress, signal);
      return { ...res, assets: dedupeAssets(res.assets) };
    } catch (err2) {
      if (fatal(err2)) throw err2;
      if (err2.code === 'forbidden') {
        const res = await fetchViaMarkers(cfg, opts, onProgress, signal);
        return { ...res, assets: dedupeAssets(res.assets) };
      }
      throw err2;
    }
  }
};

export const fetchImmichThumbnail = async (cfg, assetId, signal) => {
  if (!assetId) throw new ImmichError('invalid-url', 'Missing asset ID');
  return immichRequest(cfg, `/api/assets/${encodeURIComponent(String(assetId))}/thumbnail?size=thumbnail`, {
    responseType: 'blob',
    signal,
  });
};
