// 地图区域 → Immich 照片联动弹窗（按需加载，挂在 #immich-photos-dialog）。
// 三层自适应：
//   - 层级 2：顶部展示真实采集到的 Immich city/state 搜索链接（/search?query={"city":"..."}）
//   - 层级 3：若已保存 API Key 且具备 asset.view 权限并可连通 API，则懒加载缩略图墙
//   - 层级 1：无 Key / 无 asset.view / 跨域受阻时自动优雅降级为按日期分组的 /photos/{id} 直达列表
import { viewing } from './store.js';
import { unitByCode, provinceByCode, unitsOf } from './map.js';
import { esc } from './dom.js';
import { t, num } from './i18n.js';
import {
  getImmichConfig, getImmichEffectiveUrl, getImmichCitySummary, getImmichSummary,
  getImmichCityAssets, getImmichProvinceAssets, immichPhotoUrl, immichSearchUrl, detectServerProxy,
} from './immich-store.js';
import { fetchImmichThumbnail } from './track/immich.js';

const IS_DEV = Boolean(import.meta.env?.DEV);
const DEV_PROXY_PATH = IS_DEV ? '/__immich_proxy' : '';
const PAGE_SIZE = 24;
const MAX_CONCURRENCY = 6;
const CAM_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8.5A2 2 0 0 1 6 6.5h2l1.4-2h5.2L16 6.5h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.5" r="3.4"/></svg>';

const dialog = document.getElementById('immich-photos-dialog');
let abortCtrl = null;
let observer = null;
let blobUrls = [];
let activeQueue = [];
let inFlight = 0;
let thumbMode = false;
let fallbackMsg = '';
let state = null;
let bound = false;

const cleanup = () => {
  abortCtrl?.abort();
  abortCtrl = null;
  observer?.disconnect();
  observer = null;
  activeQueue = [];
  inFlight = 0;
  for (const u of blobUrls) URL.revokeObjectURL(u);
  blobUrls = [];
};

const bindOnce = () => {
  if (bound || !dialog) return;
  bound = true;
  dialog.addEventListener('close', () => {
    cleanup();
    state = null;
  });
  dialog.addEventListener('click', e => {
    if (e.target === dialog) return dialog.close();
    const more = e.target.closest('[data-action="more"]');
    if (more && state) {
      state.shown += PAGE_SIZE;
      renderBody();
      return;
    }
    const closeBtn = e.target.closest('[data-action="close"]');
    if (closeBtn) dialog.close();
  });
};

const fmtDate = s => (Number.isFinite(s) ? new Date((s + 8 * 3600) * 1000).toISOString().slice(0, 10) : '');
const fmtTime = s => (Number.isFinite(s) ? new Date((s + 8 * 3600) * 1000).toISOString().slice(11, 16) : '');

const groupByDate = assets => {
  const groups = new Map();
  for (const a of assets) {
    const k = fmtDate(a.t) || '';
    let list = groups.get(k);
    if (!list) groups.set(k, list = []);
    list.push(a);
  }
  return [...groups.entries()];
};

const fallbackReason = err => {
  switch (err?.code) {
    case 'forbidden': return t('未加载缩略图：API Key 缺少 asset.view 权限，点击下方条目仍可直接打开 Immich。');
    case 'unauthorized': return t('未加载缩略图：API Key 无效或已过期，点击下方条目仍可直接打开 Immich。');
    case 'mixed-content': return t('未加载缩略图：HTTPS 页面无法直接请求 HTTP Immich，点击下方条目仍可直接打开 Immich。');
    case 'cors-or-network': return t('未加载缩略图：跨域（CORS）受阻或服务器不可达，点击下方条目仍可直接打开 Immich。');
    default: return '';
  }
};

const pumpQueue = () => {
  if (!state || !thumbMode || !abortCtrl) return;
  const { reqCfg } = state;
  const myCtrl = abortCtrl;
  while (inFlight < MAX_CONCURRENCY && activeQueue.length) {
    const img = activeQueue.shift();
    if (!img?.isConnected || img.dataset.loaded) continue;
    img.dataset.loaded = 'loading';
    const assetId = img.dataset.assetId;
    inFlight++;
    fetchImmichThumbnail(reqCfg, assetId, myCtrl.signal)
      .then(blob => {
        if (myCtrl !== abortCtrl || !img.isConnected) return;
        const url = URL.createObjectURL(blob);
        blobUrls.push(url);
        state?.thumbCache?.set(assetId, url);
        img.src = url;
        img.hidden = false;
        img.dataset.loaded = '1';
        img.nextElementSibling?.setAttribute('hidden', '');
      })
      .catch(err => {
        if (myCtrl !== abortCtrl || err?.code === 'aborted') return;
        img.dataset.loaded = 'err';
        const reason = fallbackReason(err);
        if (reason) {
          // 权限/CORS/混合内容属于全局性错误：立即中止其余请求并降级到日期链接列表
          thumbMode = false;
          fallbackMsg = reason;
          cleanup();
          renderBody();
        }
      })
      .finally(() => {
        if (myCtrl === abortCtrl) {
          inFlight--;
          pumpQueue();
        }
      });
  }
};

const observeImages = container => {
  if (!thumbMode) return;
  observer?.disconnect();
  abortCtrl?.abort();
  abortCtrl = new AbortController();
  activeQueue = [];
  inFlight = 0;

  const imgs = [...container.querySelectorAll('img[data-asset-id]:not([data-loaded])')];
  if (!imgs.length) return;
  if (typeof IntersectionObserver !== 'function') {
    activeQueue.push(...imgs);
    pumpQueue();
    return;
  }
  observer = new IntersectionObserver(entries => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      observer.unobserve(en.target);
      const img = en.target.querySelector('img[data-asset-id]:not([data-loaded])');
      if (img) activeQueue.push(img);
    }
    pumpQueue();
  }, { root: dialog, rootMargin: '200px' });
  for (const img of imgs) observer.observe(img.parentElement || img);
};

const renderBody = () => {
  if (!state || !dialog) return;
  const body = dialog.querySelector('.ip-body');
  if (!body) return;
  const { assets, baseUrl, showCityName, shown } = state;

  if (!assets.length) {
    body.innerHTML = `<p class="ip-empty">${esc(t('暂未缓存此地区的具体照片索引。可通过上方链接在 Immich 中搜索，或在「导入 → 从 Immich 相册导入」中同步。'))}</p>`;
    return;
  }

  const slice = assets.slice(0, shown);
  const groups = groupByDate(slice);
  const noteHtml = fallbackMsg ? `<p class="ip-note">${esc(fallbackMsg)}</p>` : '';

  const content = groups.map(([date, list]) => {
    const heading = date ? esc(date) : esc(t('未记录拍摄时间'));
    if (thumbMode) {
      const tiles = list.map(a => {
        const href = immichPhotoUrl(baseUrl, a.id);
        const cap = [
          showCityName && a.code ? unitByCode.get(a.code)?.short : '',
          fmtTime(a.t),
          a.city,
        ].filter(Boolean).join(' · ');
        const reused = state.thumbCache?.get(a.id);
        return `<a class="ip-tile" href="${esc(href)}" target="_blank" rel="noopener noreferrer" title="${esc(cap || heading)}">
          <span class="ip-thumb">
            <img alt="" decoding="async"${reused ? ` src="${reused}" data-loaded="1"` : ` data-asset-id="${esc(a.id)}" hidden`}>
            <span class="ip-ph"${reused ? ' hidden' : ''}>${CAM_SVG}</span>
          </span>
          ${cap ? `<span class="ip-cap">${esc(cap)}</span>` : ''}
        </a>`;
      }).join('');
      return `<section class="ip-day"><h3><b>${heading}</b><small>${esc(t('{0} 张', num(list.length)))}</small></h3><div class="ip-grid">${tiles}</div></section>`;
    }

    const links = list.map(a => {
      const href = immichPhotoUrl(baseUrl, a.id);
      const label = [
        showCityName && a.code ? unitByCode.get(a.code)?.short : '',
        fmtTime(a.t),
        a.city,
      ].filter(Boolean).join(' · ') || a.id.slice(0, 8);
      return `<a class="ip-link-chip" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
    }).join('');
    return `<section class="ip-day"><h3><b>${heading}</b><small>${esc(t('{0} 张', num(list.length)))}</small></h3><div class="ip-day-list">${links}</div></section>`;
  }).join('');

  const remain = assets.length - slice.length;
  const moreBtn = remain > 0
    ? `<button type="button" class="btn ip-more" data-action="more">${esc(t('显示更多（剩余 {0} 张）', num(remain)))}</button>`
    : '';

  body.innerHTML = noteHtml + content + moreBtn;
  if (thumbMode) observeImages(body);
};

const openDialog = ({ title, subtitle, chips, assets, baseUrl, showCityName, serverProxy = null }) => {
  if (!dialog || viewing) return;
  bindOnce();
  cleanup();

  const cfg = getImmichConfig();
  const proxyBase = IS_DEV
    ? (cfg.useDevProxy ? DEV_PROXY_PATH : '')
    : (serverProxy && cfg.useServerProxy ? serverProxy.proxyBase : '');
  const canThumb = Boolean(baseUrl && cfg.apiKey && assets.length > 0);
  thumbMode = canThumb;
  fallbackMsg = !baseUrl && assets.length > 0
    ? t('未配置 Immich 服务器地址，请先在「导入 → 从 Immich 相册导入」中保存地址。')
    : (baseUrl && !cfg.apiKey && assets.length > 0
      ? t('当前未保存 API Key（如通过离线脚本导入），点击下方条目可直接打开 Immich 查看原图。')
      : '');

  state = {
    assets,
    baseUrl,
    showCityName,
    shown: PAGE_SIZE,
    thumbCache: new Map(),
    reqCfg: { baseUrl, apiKey: cfg.apiKey, proxyBase },
  };

  const chipsHtml = baseUrl && chips.length
    ? `<div class="ip-chips">${chips.map(c =>
      `<a class="ip-chip" href="${esc(c.href)}" target="_blank" rel="noopener noreferrer">${CAM_SVG}<span>${esc(c.label)}</span>${c.count ? `<b>${num(c.count)}</b>` : ''}</a>`).join('')}</div>`
    : '';

  dialog.innerHTML = `
    <div class="ip-head">
      <div>
        <h2 id="immich-photos-title">${esc(title)}</h2>
        ${subtitle ? `<p class="ip-sub">${esc(subtitle)}</p>` : ''}
      </div>
      <button type="button" class="btn ip-close" data-action="close">${esc(t('关闭'))}</button>
    </div>
    ${chipsHtml}
    <div class="ip-body"></div>`;

  if (!dialog.open) dialog.showModal();
  renderBody();
};

const loadEnPlaceName = async code => {
  try {
    const mod = await import('../i18n/en/places.js');
    return mod.default?.[code]?.[0] || '';
  } catch {
    return '';
  }
};

const buildChipsFromCounts = (baseUrl, field, pairs) => {
  if (!baseUrl) return [];
  return pairs.slice(0, 8).map(([name, count]) => ({
    label: name,
    count,
    href: immichSearchUrl(baseUrl, { [field]: name }),
  })).filter(c => c.href);
};

export const openCityPhotos = async code => {
  if (viewing) return;
  const u = unitByCode.get(code);
  if (!u) return;
  const serverProxy = IS_DEV ? null : await detectServerProxy();
  const baseUrl = getImmichEffectiveUrl() || serverProxy?.url || '';
  const sum = getImmichCitySummary(code);
  const assets = sum?.count ? await getImmichCityAssets(code) : [];

  let chips = sum?.cities?.length ? buildChipsFromCounts(baseUrl, 'city', sum.cities) : [];
  if (!chips.length && baseUrl) {
    const enName = await loadEnPlaceName(code);
    if (enName) {
      chips = [{ label: t('在 Immich 搜索 {0}', enName), count: 0, href: immichSearchUrl(baseUrl, { city: enName }) }];
    }
  }

  const subParts = [];
  if (assets.length) subParts.push(t('共 {0} 张照片', num(assets.length)));
  if (sum?.first && sum?.last) subParts.push(t('{0} 至 {1}', fmtDate(sum.first), fmtDate(sum.last)));
  openDialog({
    title: t('{0} · Immich 照片', u.name),
    subtitle: subParts.join(' · '),
    chips,
    assets,
    baseUrl,
    showCityName: false,
    serverProxy,
  });
};

export const openProvincePhotos = async provCode => {
  if (viewing) return;
  const p = provinceByCode.get(provCode);
  if (!p) return;
  const serverProxy = IS_DEV ? null : await detectServerProxy();
  const baseUrl = getImmichEffectiveUrl() || serverProxy?.url || '';
  const unitCodes = unitsOf(provCode).map(u => u.code);
  const assets = await getImmichProvinceAssets(unitCodes);
  const allSum = getImmichSummary();

  const stateCounts = new Map();
  let first = Infinity;
  let last = -Infinity;
  for (const c of unitCodes) {
    const cs = allSum?.cities?.[c];
    if (!cs) continue;
    if (Number.isFinite(cs.first) && cs.first < first) first = cs.first;
    if (Number.isFinite(cs.last) && cs.last > last) last = cs.last;
    for (const [st, cnt] of cs.states ?? []) stateCounts.set(st, (stateCounts.get(st) ?? 0) + cnt);
  }
  const sortedStates = [...stateCounts.entries()].sort((a, b) => b[1] - a[1]);
  let chips = buildChipsFromCounts(baseUrl, 'state', sortedStates);
  if (!chips.length && baseUrl) {
    const enName = await loadEnPlaceName(provCode);
    if (enName) {
      chips = [{ label: t('在 Immich 搜索 {0}', enName), count: 0, href: immichSearchUrl(baseUrl, { state: enName }) }];
    }
  }

  const subParts = [];
  if (assets.length) subParts.push(t('共 {0} 张照片', num(assets.length)));
  if (Number.isFinite(first) && Number.isFinite(last)) subParts.push(t('{0} 至 {1}', fmtDate(first), fmtDate(last)));
  openDialog({
    title: t('{0} · Immich 照片', p.name),
    subtitle: subParts.join(' · '),
    chips,
    assets,
    baseUrl,
    showCityName: true,
    serverProxy,
  });
};
