// Immich 相册连接与拉取界面（按需加载，挂在 #import-dialog 的 data-step="immich" 里）。
// 拉取后的城市分析、预览、手动修改与合并/替换全部复用 track-ui.js。
import { esc } from './dom.js';
import { t, num } from './i18n.js';
import { toast } from './toast.js';
import {
  getImmichConfig, saveImmichConfig, getImmichSummary, clearAllImmich, safeHttpUrl, detectServerProxy,
} from './immich-store.js';
import {
  normalizeBaseUrl, isMixedContent, testImmichConnection, fetchImmichAssets,
} from './track/immich.js';

const IS_DEV = Boolean(import.meta.env?.DEV);
const DEV_PROXY_PATH = IS_DEV ? '/__immich_proxy' : '';

let controller = null;
let ctx = null;
let serverProxy = null;

export const cancel = () => {
  controller?.abort();
  controller = null;
};

const errorText = err => {
  switch (err?.code) {
    case 'invalid-url': return t('请输入有效的 Immich 服务器地址（以 http:// 或 https:// 开头）');
    case 'mixed-content': return t('当前网页为 HTTPS，浏览器禁止直接请求 HTTP 地址的 Immich。请使用 HTTPS 反代、本地开发代理，或下方脚本导出 JSON 后拖入导入。');
    case 'cors-or-network': return t('无法连接到 Immich，可能是 CORS 跨域拦截或服务器不可达。可展开下方排查指南配置反向代理，或使用导出脚本。');
    case 'unauthorized': return t('API Key 无效或已过期（HTTP 401）');
    case 'forbidden': return t('API Key 权限不足（HTTP 403），请至少勾选 asset.read 或 map.read');
    case 'not-found': return t('未找到对应的 Immich API 接口（HTTP 404），请确认服务器地址正确');
    case 'aborted': return '';
    default: return t('请求失败：{0}', err?.detail || err?.message || err);
  }
};

const copyText = async (text, btn) => {
  const prev = btn.textContent;
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = t('已复制');
  } catch {
    toast(t('复制失败，请手动选中复制'));
  }
  setTimeout(() => { btn.textContent = prev; }, 1500);
};

const nginxSnippet = () => {
  const origin = typeof location === 'object' ? location.origin : 'https://china.loveyou.moe';
  return `if ($request_method = 'OPTIONS') {
  add_header 'Access-Control-Allow-Origin' '${origin}' always;
  add_header 'Access-Control-Allow-Methods' 'GET, POST, OPTIONS' always;
  add_header 'Access-Control-Allow-Headers' 'x-api-key, Content-Type, Accept' always;
  add_header 'Access-Control-Max-Age' 86400;
  return 204;
}
add_header 'Access-Control-Allow-Origin' '${origin}' always;`;
};

const caddySnippet = () => {
  const origin = typeof location === 'object' ? location.origin : 'https://china.loveyou.moe';
  return `header /api/* {
  Access-Control-Allow-Origin "${origin}"
  Access-Control-Allow-Methods "GET, POST, OPTIONS"
  Access-Control-Allow-Headers "x-api-key, Content-Type, Accept"
}
@preflight {
  method OPTIONS
  path /api/*
}
respond @preflight 204`;
};

const cliSnippet = url => {
  const safe = safeHttpUrl(url) || 'https://immich.example.com';
  return `IMMICH_URL="${safe}" IMMICH_API_KEY="YOUR_KEY" node scripts/immich-export.mjs -o immich-footprint.json`;
};

const strategyLabel = s => ({
  timeline: t('按月时间线'),
  search: t('元数据搜索'),
  markers: t('地图坐标'),
}[s] ?? s);

const render = root => {
  const cfg = getImmichConfig();
  const effectiveUrl = cfg.url || serverProxy?.url || '';
  const sum = getImmichSummary();
  const cachedCities = sum ? Object.keys(sum.cities).length : 0;
  const proxyCheckHtml = IS_DEV
    ? `<label class="im-check"><input id="im-proxy" type="checkbox"${cfg.useDevProxy ? ' checked' : ''}><span>${esc(t('通过本地开发代理转发（免配 CORS / 支持内网 HTTP）'))}</span></label>`
    : (serverProxy
      ? `<label class="im-check"><input id="im-proxy" type="checkbox"${cfg.useServerProxy ? ' checked' : ''}><span>${esc(serverProxy.url ? t('通过本站点反代转发（免配 CORS：{0}）', serverProxy.url) : t('通过本站点反代转发（免配 CORS）'))}</span></label>`
      : '');

  root.innerHTML = `
    <div class="immich-form">
      <div class="im-head">
        <button type="button" class="im-back" data-action="back">${esc(t('‹ 返回文件导入'))}</button>
        <b>${esc(t('从 Immich 相册导入'))}</b>
      </div>
      <p class="im-lead">${esc(t('连接你自己的 Immich 服务器读取照片 GPS 与拍摄时间，数据只在浏览器里计算。'))}</p>
      <label class="im-field">
        <span>${esc(t('服务器地址'))}</span>
        <input id="im-url" type="url" placeholder="https://immich.example.com" autocomplete="url" spellcheck="false" value="${esc(effectiveUrl)}">
      </label>
      <label class="im-field">
        <span>${esc(t('API Key'))}<small>${esc(t('需要 asset.read（可选 asset.view 加载缩略图，或仅 map.read 快速拉取）'))}</small></span>
        <span class="im-key-wrap">
          <input id="im-key" type="password" placeholder="x-api-key" autocomplete="off" spellcheck="false" value="${esc(cfg.apiKey)}">
          <button type="button" class="im-eye" data-action="toggle-key" aria-pressed="false">${esc(t('显示'))}</button>
        </span>
      </label>
      <div class="im-checks">
        <label class="im-check"><input id="im-remember" type="checkbox"${cfg.rememberKey ? ' checked' : ''}><span>${esc(t('在本机记住配置与 API Key'))}</span></label>
        ${proxyCheckHtml}
      </div>
      <details class="im-opts">
        <summary>${esc(t('筛选选项'))}</summary>
        <div class="im-opts-body">
          <div class="im-dates">
            <label class="im-field"><span>${esc(t('开始日期'))}</span><input id="im-after" type="date"></label>
            <label class="im-field"><span>${esc(t('结束日期'))}</span><input id="im-before" type="date"></label>
          </div>
          <label class="im-check"><input id="im-archived" type="checkbox"${cfg.includeArchived ? ' checked' : ''}><span>${esc(t('包含归档照片'))}</span></label>
          <label class="im-check"><input id="im-partners" type="checkbox"${cfg.withPartners ? ' checked' : ''}><span>${esc(t('包含伴侣共享照片'))}</span></label>
          <label class="im-check"><input id="im-markers" type="checkbox"><span>${esc(t('仅快速拉取坐标（不含拍摄时间）'))}</span></label>
        </div>
      </details>
      <div class="im-actions">
        <button type="button" class="btn" data-action="test">${esc(t('测试连接'))}</button>
        <button type="button" class="btn primary" data-action="fetch">${esc(t('拉取照片足迹'))}</button>
      </div>
      <p class="im-status" role="status" hidden></p>
      <p class="im-error" role="alert" hidden></p>
      ${(cachedCities || cfg.url) ? `<div class="im-saved">
        <span>${cachedCities ? esc(t('本机已缓存 {0} 个城市的照片索引', cachedCities)) : esc(t('已保存服务器地址'))}</span>
        <span class="im-saved-btns">
          <button type="button" class="im-link-btn" data-action="save-only">${esc(t('仅保存配置'))}</button>
          <button type="button" class="im-link-btn danger" data-action="clear">${esc(t('清除 Immich 数据'))}</button>
        </span>
      </div>` : ''}
      <details class="im-guide">
        <summary>${esc(t('遇到跨域（CORS）或内网 HTTP 限制怎么办？'))}</summary>
        <div class="im-guide-body">
          <p>${esc(t('Immich 生产版本默认不返回 CORS 响应头。你可以在反向代理中添加以下规则，或使用本地脚本导出 JSON 后拖入网页：'))}</p>
          <div class="im-code-head"><b>Nginx</b><button type="button" class="im-link-btn" data-copy="nginx">${esc(t('复制'))}</button></div>
          <pre class="im-code">${esc(nginxSnippet())}</pre>
          <div class="im-code-head"><b>Caddy</b><button type="button" class="im-link-btn" data-copy="caddy">${esc(t('复制'))}</button></div>
          <pre class="im-code">${esc(caddySnippet())}</pre>
          <div class="im-code-head"><b>${esc(t('离线导出脚本（无需 CORS）'))}</b><button type="button" class="im-link-btn" data-copy="cli">${esc(t('复制'))}</button></div>
          <pre class="im-code" data-cli>${esc(cliSnippet(effectiveUrl))}</pre>
        </div>
      </details>
    </div>`;

  const urlInput = root.querySelector('#im-url');
  const keyInput = root.querySelector('#im-key');
  const remInput = root.querySelector('#im-remember');
  const proxyInput = root.querySelector('#im-proxy');
  const afterInput = root.querySelector('#im-after');
  const beforeInput = root.querySelector('#im-before');
  const archInput = root.querySelector('#im-archived');
  const partInput = root.querySelector('#im-partners');
  const markInput = root.querySelector('#im-markers');
  const statusEl = root.querySelector('.im-status');
  const errEl = root.querySelector('.im-error');
  const guideEl = root.querySelector('.im-guide');
  const cliEl = root.querySelector('[data-cli]');

  const setMsg = (el, msg) => {
    el.textContent = msg;
    el.hidden = !msg;
  };
  const setBusy = busy => {
    for (const b of root.querySelectorAll('.im-actions button')) b.disabled = busy;
  };
  const readForm = () => {
    const baseUrl = normalizeBaseUrl(urlInput.value);
    const apiKey = keyInput.value.trim();
    const useDevProxy = IS_DEV && Boolean(proxyInput?.checked);
    const useServerProxy = !IS_DEV && Boolean(serverProxy && proxyInput?.checked);
    return {
      baseUrl,
      apiKey,
      rememberKey: remInput.checked,
      useDevProxy,
      useServerProxy,
      proxyBase: useDevProxy ? DEV_PROXY_PATH : (useServerProxy ? serverProxy.proxyBase : ''),
      includeArchived: archInput.checked,
      withPartners: partInput.checked,
      after: afterInput.value,
      before: beforeInput.value,
      mode: markInput.checked ? 'markers' : 'auto',
    };
  };
  const persistForm = f => {
    const patch = {
      url: f.baseUrl,
      apiKey: f.apiKey,
      rememberKey: f.rememberKey,
      useDevProxy: f.useDevProxy,
      includeArchived: f.includeArchived,
      withPartners: f.withPartners,
    };
    if (!IS_DEV && serverProxy) patch.useServerProxy = f.useServerProxy;
    saveImmichConfig(patch);
  };

  urlInput.addEventListener('input', () => {
    if (cliEl) cliEl.textContent = cliSnippet(urlInput.value);
  });

  const formEl = root.querySelector('.immich-form');
  formEl.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.matches('input')) {
      e.preventDefault();
      root.querySelector('[data-action="fetch"]')?.click();
    }
  });

  formEl.addEventListener('click', async e => {
    const copyBtn = e.target.closest('[data-copy]');
    if (copyBtn) {
      const k = copyBtn.dataset.copy;
      const text = k === 'nginx' ? nginxSnippet() : k === 'caddy' ? caddySnippet() : cliSnippet(urlInput.value);
      copyText(text, copyBtn);
      return;
    }
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;

    if (action === 'back') {
      cancel();
      ctx?.back();
      return;
    }
    if (action === 'toggle-key') {
      const show = keyInput.type === 'password';
      keyInput.type = show ? 'text' : 'password';
      btn.setAttribute('aria-pressed', String(show));
      btn.textContent = show ? t('隐藏') : t('显示');
      return;
    }
    if (action === 'save-only') {
      const f = readForm();
      if (!f.baseUrl) return setMsg(errEl, errorText({ code: 'invalid-url' }));
      persistForm(f);
      setMsg(errEl, '');
      setMsg(statusEl, t('已保存 Immich 配置'));
      return;
    }
    if (action === 'clear') {
      cancel();
      await clearAllImmich();
      toast(t('已清除本地 Immich 数据'));
      render(root);
      return;
    }

    const f = readForm();
    if (!f.baseUrl) return setMsg(errEl, errorText({ code: 'invalid-url' }));
    if (!f.proxyBase && isMixedContent(f.baseUrl)) {
      guideEl.open = true;
      return setMsg(errEl, errorText({ code: 'mixed-content' }));
    }
    if (!f.apiKey) return setMsg(errEl, t('请输入 API Key'));

    if (action === 'test') {
      cancel();
      controller = new AbortController();
      setMsg(errEl, '');
      setMsg(statusEl, t('正在测试连接…'));
      setBusy(true);
      try {
        const info = await testImmichConnection(f, controller.signal);
        persistForm(f);
        const parts = [t('连接成功')];
        if (info.userName) parts.push(info.userName);
        if (info.version) parts.push(info.version);
        if (!info.canReadAsset && info.canReadMap) parts.push(t('仅坐标权限（无拍摄时间）'));
        setMsg(statusEl, parts.join(' · '));
      } catch (err) {
        setMsg(statusEl, '');
        if (err.code !== 'aborted') {
          setMsg(errEl, errorText(err));
          if (err.code === 'cors-or-network' || err.code === 'mixed-content') guideEl.open = true;
        }
      } finally {
        setBusy(false);
        controller = null;
      }
      return;
    }

    if (action === 'fetch') {
      cancel();
      persistForm(f);
      setMsg(errEl, '');
      setMsg(statusEl, '');
      controller = new AbortController();
      const myCtrl = controller;
      const textEl = ctx.dialog.querySelector('.busy-text');
      const barEl = ctx.dialog.querySelector('.bar i');
      ctx.step('busy');
      textEl.textContent = t('正在连接 Immich…');
      barEl.style.width = '5%';
      try {
        const res = await fetchImmichAssets(f, p => {
          if (myCtrl !== controller) return;
          if (p.strategy === 'timeline' && p.total > 0) {
            const pct = Math.min(82, Math.round((p.done / p.total) * 80) + 2);
            barEl.style.width = `${pct}%`;
            textEl.textContent = t('正在拉取 {0}（{1}/{2} · {3} 张）', p.label || strategyLabel(p.strategy), p.done, p.total, num(p.count));
          } else {
            barEl.style.width = '45%';
            textEl.textContent = t('正在拉取照片（{0} · {1} 张）', strategyLabel(p.strategy), num(p.count));
          }
        }, myCtrl.signal);
        if (myCtrl !== controller) return;
        controller = null;
        if (!res.assets.length) {
          ctx.step('immich');
          setMsg(errEl, t('没有在 Immich 中找到带 GPS 的照片'));
          return;
        }
        ctx.onFetched({
          serverUrl: f.baseUrl,
          strategy: res.strategy,
          hasTime: res.hasTime,
          assets: res.assets,
        });
      } catch (err) {
        if (myCtrl !== controller) return;
        controller = null;
        if (err.code === 'aborted') return;
        ctx.step('immich');
        setMsg(errEl, errorText(err));
        if (err.code === 'cors-or-network' || err.code === 'mixed-content') guideEl.open = true;
      }
    }
  });
};

export const open = async handlers => {
  ctx = handlers;
  const root = ctx.dialog.querySelector('.imp-step[data-step="immich"]');
  if (!IS_DEV) {
    serverProxy = await detectServerProxy();
    if (!ctx?.dialog?.open) return;
  }
  render(root);
  ctx.step('immich');
  const urlEl = root.querySelector('#im-url');
  const keyEl = root.querySelector('#im-key');
  if (urlEl?.value && !keyEl?.value) keyEl?.focus();
  else urlEl?.focus();
};
