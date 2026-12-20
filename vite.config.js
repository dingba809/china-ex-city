import { defineConfig } from 'vite';
import { i18n, langOfMode } from './i18n/vite-plugin.js';

// 样式只有几 KB：构建时直接内联进 index.html，省掉一次阻塞首屏渲染的请求。
// CSS 里的资源路径相对于 assets/，内联到 HTML 后要改成相对于 HTML 所在目录（根目录为 ./assets/，外文版子目录为 ../assets/）
const inlineCss = () => ({
  name: 'inline-css',
  apply: 'build',
  enforce: 'post',
  generateBundle(_, bundle) {
    for (const [htmlName, html] of Object.entries(bundle)) {
      if (!htmlName.endsWith('.html')) continue;
      const up = htmlName.includes('/') ? '../' : './';
      for (const [name, file] of Object.entries(bundle)) {
        if (!name.endsWith('.css')) continue;
        const link = new RegExp(`<link rel="stylesheet"[^>]*href="${up.replace(/\./g, '\\.')}${name.replace(/[.$]/g, '\\$&')}"[^>]*>`);
        if (!link.test(html.source)) continue;
        const css = file.source.replace(/url\(\.\//g, `url(${up}assets/`);
        html.source = html.source.replace(link, () => `<style>${css}</style>`);
        delete bundle[name];
      }
    }
  },
});

// 本地开发专用 Immich 反向代理（apply: 'serve'，生产构建不会包含此逻辑）
// 仅在 npm run dev 时绕过 Immich 生产镜像默认无 CORS 及 HTTPS→HTTP 混合内容限制
const immichDevProxy = () => ({
  name: 'immich-dev-proxy',
  apply: 'serve',
  configureServer(server) {
    const PREFIX = '/__immich_proxy/';
    const MAX_BODY = 2 * 1024 * 1024;
    server.middlewares.use(async (req, res, next) => {
      if (!req.url?.startsWith(PREFIX)) return next();
      const sendJson = (code, data) => {
        res.statusCode = code;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify(data));
      };
      const rawTarget = req.headers['x-immich-target'];
      if (!rawTarget || typeof rawTarget !== 'string') return sendJson(400, { error: 'Missing x-immich-target header' });
      let base;
      try {
        base = new URL(rawTarget.trim());
      } catch {
        return sendJson(400, { error: 'Invalid x-immich-target URL' });
      }
      if (base.protocol !== 'http:' && base.protocol !== 'https:') {
        return sendJson(400, { error: 'Only http:// and https:// targets are allowed' });
      }
      const method = (req.method || 'GET').toUpperCase();
      if (!['GET', 'POST', 'HEAD'].includes(method)) return sendJson(405, { error: 'Method not allowed' });

      const basePath = base.pathname.replace(/\/+$/, '').replace(/\/api$/i, '');
      const rel = req.url.slice(PREFIX.length - 1); // 保留开头的 / 与查询参数
      const upstream = `${base.origin}${basePath}${rel}`;

      try {
        const headers = {};
        if (typeof req.headers['x-api-key'] === 'string') headers['x-api-key'] = req.headers['x-api-key'];
        if (typeof req.headers['accept'] === 'string') headers['accept'] = req.headers['accept'];
        if (typeof req.headers['content-type'] === 'string') headers['content-type'] = req.headers['content-type'];

        let body;
        if (method === 'POST') {
          const chunks = [];
          let total = 0;
          for await (const chunk of req) {
            total += chunk.length;
            if (total > MAX_BODY) return sendJson(413, { error: 'Request body too large' });
            chunks.push(chunk);
          }
          body = Buffer.concat(chunks);
        }

        const resp = await fetch(upstream, {
          method,
          headers,
          body,
          redirect: 'follow',
          signal: AbortSignal.timeout(30000),
        });
        res.statusCode = resp.status;
        const ct = resp.headers.get('content-type');
        const cc = resp.headers.get('cache-control');
        if (ct) res.setHeader('Content-Type', ct);
        if (cc) res.setHeader('Cache-Control', cc);
        if (method === 'HEAD') return res.end();
        res.end(Buffer.from(await resp.arrayBuffer()));
      } catch (err) {
        sendJson(502, { error: String(err?.cause?.message ?? err?.message ?? err) });
      }
    });
  },
});

// 相对路径部署：dist/ 可以放在任意子路径下（如 GitHub Pages 的 /仓库名/）
// 语言：`vite build` 为中文版；`vite build --mode en|ja|ko` 为外文版（见 i18n/vite-plugin.js）
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [i18n(langOfMode(mode)), immichDevProxy(), inlineCss()],
  // 地图数据较大（约 200KB）：整份以 JSON.parse("...") 形式输出，比写成 JS 对象字面量解析更快
  json: { stringify: true },
}));
