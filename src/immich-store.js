// Immich 本地配置与城市→照片索引存储（与分享链接和 viewing 查看模式完全隔离）。
// - 配置（服务器地址、可选记住的 API Key、拉取偏好）与轻量城市汇总存 localStorage；
// - 每个城市对应的照片清单（id、拍摄时间、Immich 原始城市/省份）存 IndexedDB，避免撑爆 localStorage。
import { viewing } from './store.js';

const CFG_KEY = 'china-ex-city:immich-config';
const SUM_KEY = 'china-ex-city:immich-summary';
const DB_NAME = 'china-ex-city-immich';
const DB_VER = 1;
const STORE = 'cityAssets';
const MAX_ASSETS_PER_CITY = 5000;

const IS_DEV = Boolean(import.meta.env?.DEV);

let sessionApiKey = '';
const listeners = new Set();
let dbPromise = null;

/** 只接受合法的 http/https 地址，去掉末尾斜杠与 /api */
export const safeHttpUrl = raw => {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    const path = u.pathname.replace(/\/+$/, '').replace(/\/api$/i, '');
    return `${u.origin}${path}`;
  } catch {
    return '';
  }
};

export const immichPhotoUrl = (baseUrl, assetId) => {
  const base = safeHttpUrl(baseUrl);
  if (!base || !assetId) return '';
  return `${base}/photos/${encodeURIComponent(String(assetId))}`;
};

export const immichSearchUrl = (baseUrl, queryObj) => {
  const base = safeHttpUrl(baseUrl);
  if (!base || !queryObj || typeof queryObj !== 'object') return '';
  return `${base}/search?query=${encodeURIComponent(JSON.stringify(queryObj))}`;
};

const defaultConfig = () => ({
  url: '',
  apiKey: '',
  rememberKey: true,
  useDevProxy: IS_DEV,
  useServerProxy: true,
  withPartners: false,
  includeArchived: false,
});

let serverProxyPromise = null;

export const detectServerProxy = () => {
  if (IS_DEV || viewing || typeof fetch !== 'function') return Promise.resolve(null);
  if (!serverProxyPromise) {
    const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(1500)
      : undefined;
    serverProxyPromise = fetch('/immich-proxy.json', {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal,
    })
      .then(async res => {
        if (!res.ok) return null;
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('json')) return null;
        const data = await res.json();
        const proxyBase = typeof data?.proxyBase === 'string' ? data.proxyBase.trim().replace(/\/+$/, '') : '';
        if (!proxyBase || !proxyBase.startsWith('/') || proxyBase.startsWith('//')) return null;
        return { proxyBase, url: safeHttpUrl(data?.url) };
      })
      .catch(() => null);
  }
  return serverProxyPromise;
};

const readJson = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const writeJson = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { /* 隐私模式等写不进去时静默降级 */ }
};

const removeKey = key => {
  try {
    localStorage.removeItem(key);
  } catch { /* 忽略 */ }
};

const notify = () => {
  listeners.forEach(fn => fn());
};

export const onImmichChange = fn => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const getImmichConfig = () => {
  if (viewing) return defaultConfig();
  const saved = readJson(CFG_KEY, null);
  const base = defaultConfig();
  if (!saved || typeof saved !== 'object') {
    return { ...base, apiKey: sessionApiKey };
  }
  const rememberKey = typeof saved.rememberKey === 'boolean' ? saved.rememberKey : true;
  const savedKey = rememberKey && typeof saved.apiKey === 'string' ? saved.apiKey : '';
  return {
    url: safeHttpUrl(saved.url),
    apiKey: sessionApiKey || savedKey,
    rememberKey,
    useDevProxy: IS_DEV ? (typeof saved.useDevProxy === 'boolean' ? saved.useDevProxy : true) : false,
    useServerProxy: typeof saved.useServerProxy === 'boolean' ? saved.useServerProxy : true,
    withPartners: Boolean(saved.withPartners),
    includeArchived: Boolean(saved.includeArchived),
  };
};

export const saveImmichConfig = patch => {
  if (viewing) return;
  const cur = getImmichConfig();
  const next = {
    url: 'url' in patch ? safeHttpUrl(patch.url) : cur.url,
    apiKey: 'apiKey' in patch ? String(patch.apiKey ?? '').trim() : cur.apiKey,
    rememberKey: 'rememberKey' in patch ? Boolean(patch.rememberKey) : cur.rememberKey,
    useDevProxy: IS_DEV && 'useDevProxy' in patch ? Boolean(patch.useDevProxy) : cur.useDevProxy,
    useServerProxy: 'useServerProxy' in patch ? Boolean(patch.useServerProxy) : cur.useServerProxy,
    withPartners: 'withPartners' in patch ? Boolean(patch.withPartners) : cur.withPartners,
    includeArchived: 'includeArchived' in patch ? Boolean(patch.includeArchived) : cur.includeArchived,
  };
  sessionApiKey = next.apiKey;
  writeJson(CFG_KEY, {
    url: next.url,
    apiKey: next.rememberKey ? next.apiKey : '',
    rememberKey: next.rememberKey,
    useDevProxy: next.useDevProxy,
    useServerProxy: next.useServerProxy,
    withPartners: next.withPartners,
    includeArchived: next.includeArchived,
  });
  notify();
};

const emptySummary = () => ({ serverUrl: '', updatedAt: 0, cities: {} });

export const getImmichSummary = () => {
  if (viewing) return null;
  const raw = readJson(SUM_KEY, null);
  if (!raw || typeof raw !== 'object' || typeof raw.cities !== 'object') return null;
  return {
    serverUrl: safeHttpUrl(raw.serverUrl),
    updatedAt: Number(raw.updatedAt) || 0,
    cities: raw.cities,
  };
};

export const getImmichCitySummary = code => {
  if (viewing || !code) return null;
  const s = getImmichSummary();
  return s?.cities?.[code] ?? null;
};

export const getImmichProvinceCount = unitCodes => {
  if (viewing || !Array.isArray(unitCodes)) return 0;
  const s = getImmichSummary();
  if (!s) return 0;
  let total = 0;
  for (const code of unitCodes) total += s.cities[code]?.count ?? 0;
  return total;
};

export const getImmichEffectiveUrl = () => {
  if (viewing) return '';
  return getImmichConfig().url || getImmichSummary()?.serverUrl || '';
};

/** 统计每个城市的照片汇总（轻量，可存入 localStorage） */
const summarizeAssets = assets => {
  const cityCounts = new Map();
  const stateCounts = new Map();
  let first = Infinity;
  let last = -Infinity;
  for (const a of assets) {
    if (Number.isFinite(a.t)) {
      if (a.t < first) first = a.t;
      if (a.t > last) last = a.t;
    }
    if (a.city) cityCounts.set(a.city, (cityCounts.get(a.city) ?? 0) + 1);
    if (a.state) stateCounts.set(a.state, (stateCounts.get(a.state) ?? 0) + 1);
  }
  const sortTop = m => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
  return {
    count: assets.length,
    first: Number.isFinite(first) ? first : null,
    last: Number.isFinite(last) ? last : null,
    cities: sortTop(cityCounts),
    states: sortTop(stateCounts),
  };
};

const normalizeAssets = list => {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const a of list) {
    if (!a || !a.id) continue;
    const id = String(a.id);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      t: Number.isFinite(a.t) ? a.t : NaN,
      city: typeof a.city === 'string' ? a.city : '',
      state: typeof a.state === 'string' ? a.state : '',
    });
  }
  out.sort((a, b) => {
    const at = Number.isFinite(a.t) ? a.t : -Infinity;
    const bt = Number.isFinite(b.t) ? b.t : -Infinity;
    return bt - at;
  });
  return out.length > MAX_ASSETS_PER_CITY ? out.slice(0, MAX_ASSETS_PER_CITY) : out;
};

// ---------- IndexedDB ----------
const openDb = () => {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise(resolve => {
    let req;
    try {
      req = indexedDB.open(DB_NAME, DB_VER);
    } catch {
      return resolve(null);
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'code' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
    req.onblocked = () => resolve(null);
  });
  return dbPromise;
};

const idbGet = (db, code) => new Promise(resolve => {
  if (!db) return resolve(null);
  try {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(code);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => resolve(null);
  } catch {
    resolve(null);
  }
});

const idbGetAll = db => new Promise(resolve => {
  if (!db) return resolve([]);
  try {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result ?? []);
    req.onerror = () => resolve([]);
  } catch {
    resolve([]);
  }
});

const idbWriteBatch = (db, records, clearFirst) => new Promise(resolve => {
  if (!db) return resolve(false);
  try {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    if (clearFirst) store.clear();
    for (const r of records) store.put(r);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => resolve(false);
    tx.onabort = () => resolve(false);
  } catch {
    resolve(false);
  }
});

const idbClear = db => new Promise(resolve => {
  if (!db) return resolve(false);
  try {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).clear();
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => resolve(false);
  } catch {
    resolve(false);
  }
});

/**
 * 保存城市→照片索引。
 * @param {object} opts
 * @param {'merge'|'replace'} opts.mode
 * @param {string} opts.serverUrl
 * @param {Record<string, { assets: Array<{id,t,city,state}> }>} opts.cityAssets
 */
export const saveImmichIndex = async ({ mode = 'merge', serverUrl = '', cityAssets = {} }) => {
  if (viewing) return;
  const db = await openDb();
  const cleanUrl = safeHttpUrl(serverUrl) || getImmichEffectiveUrl();
  const summary = emptySummary();
  summary.serverUrl = cleanUrl;
  summary.updatedAt = Date.now();

  const records = [];
  if (mode === 'merge') {
    const existingRows = await idbGetAll(db);
    const existingMap = new Map(existingRows.map(r => [r.code, r.assets || []]));
    const oldSum = getImmichSummary();
    if (oldSum) {
      for (const [code, s] of Object.entries(oldSum.cities)) {
        if (/^\d{6}$/.test(code) && !(code in cityAssets)) summary.cities[code] = s;
      }
    }
    for (const [code, entry] of Object.entries(cityAssets)) {
      if (!/^\d{6}$/.test(code)) continue;
      const incoming = Array.isArray(entry?.assets) ? entry.assets : [];
      const prev = existingMap.get(code) ?? [];
      const merged = normalizeAssets([...incoming, ...prev]);
      if (!merged.length) continue;
      records.push({ code, assets: merged });
      summary.cities[code] = summarizeAssets(merged);
    }
  } else {
    for (const [code, entry] of Object.entries(cityAssets)) {
      if (!/^\d{6}$/.test(code)) continue;
      const clean = normalizeAssets(entry?.assets ?? []);
      if (!clean.length) continue;
      records.push({ code, assets: clean });
      summary.cities[code] = summarizeAssets(clean);
    }
  }

  await idbWriteBatch(db, records, mode === 'replace');
  writeJson(SUM_KEY, summary);
  notify();
};

export const getImmichCityAssets = async code => {
  if (viewing || !code) return [];
  const db = await openDb();
  const row = await idbGet(db, code);
  return Array.isArray(row?.assets) ? row.assets : [];
};

export const getImmichProvinceAssets = async unitCodes => {
  if (viewing || !Array.isArray(unitCodes) || !unitCodes.length) return [];
  const db = await openDb();
  const rows = await Promise.all(unitCodes.map(c => idbGet(db, c)));
  const out = [];
  for (let i = 0; i < rows.length; i++) {
    const code = unitCodes[i];
    const list = rows[i]?.assets;
    if (!Array.isArray(list)) continue;
    for (const a of list) out.push({ ...a, code });
  }
  out.sort((a, b) => {
    const at = Number.isFinite(a.t) ? a.t : -Infinity;
    const bt = Number.isFinite(b.t) ? b.t : -Infinity;
    return bt - at;
  });
  return out;
};

export const clearImmichIndex = async () => {
  if (viewing) return;
  removeKey(SUM_KEY);
  await idbClear(await openDb());
  notify();
};

export const clearImmichConfig = () => {
  if (viewing) return;
  sessionApiKey = '';
  removeKey(CFG_KEY);
  notify();
};

export const clearAllImmich = async () => {
  if (viewing) return;
  sessionApiKey = '';
  removeKey(CFG_KEY);
  removeKey(SUM_KEY);
  await idbClear(await openDb());
  notify();
};

// 多标签页同步配置与汇总
if (typeof addEventListener === 'function') {
  addEventListener('storage', e => {
    if (viewing) return;
    if (e.key === CFG_KEY || e.key === SUM_KEY || e.key === null) notify();
  });
}
