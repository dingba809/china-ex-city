#!/usr/bin/env node
// 零第三方依赖 Immich GPS 足迹导出脚本（Node.js 22+）。
// 适合公网访问但不想在 Immich 反向代理配置 CORS 的用户：在本地/内网运行导出脱敏坐标 JSON，再拖入「城市制霸 → 导入」。
//
// 用法：
//   IMMICH_URL=http://192.168.1.10:2283 IMMICH_API_KEY=xxx node scripts/immich-export.mjs -o immich-footprint.json
//   node scripts/immich-export.mjs --url http://192.168.1.10:2283 --key xxx --after 2020-01-01 -o footprint.json
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { normalizeBaseUrl, fetchImmichAssets } from '../src/track/immich.js';

const HELP = `Usage: node scripts/immich-export.mjs [options]

Options:
  --url <url>        Immich server URL (env: IMMICH_URL)
  --key <key>        Immich API key (env: IMMICH_API_KEY)
  -o, --out <file>   Output JSON path (default: immich-footprint.json)
  --after <date>     Start date YYYY-MM-DD (optional)
  --before <date>    End date YYYY-MM-DD (optional)
  --partners         Include partner-shared assets
  --archived         Include archived assets
  --markers          Use fast /api/map/markers (no timestamps)
  -h, --help         Show this help
`;

const args = process.argv.slice(2);
const opts = {
  url: process.env.IMMICH_URL || '',
  key: process.env.IMMICH_API_KEY || '',
  out: 'immich-footprint.json',
  after: '',
  before: '',
  withPartners: false,
  includeArchived: false,
  mode: 'auto',
};

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '-h' || a === '--help') { console.log(HELP); process.exit(0); }
  else if (a === '--url') opts.url = args[++i] ?? '';
  else if (a === '--key') opts.key = args[++i] ?? '';
  else if (a === '-o' || a === '--out') opts.out = args[++i] ?? opts.out;
  else if (a === '--after') opts.after = args[++i] ?? '';
  else if (a === '--before') opts.before = args[++i] ?? '';
  else if (a === '--partners') opts.withPartners = true;
  else if (a === '--archived') opts.includeArchived = true;
  else if (a === '--markers') opts.mode = 'markers';
  else { console.error(`Unknown option: ${a}\n${HELP}`); process.exit(1); }
}

const baseUrl = normalizeBaseUrl(opts.url);
if (!baseUrl) { console.error('Missing or invalid --url (or IMMICH_URL).'); process.exit(1); }
if (!opts.key) { console.error('Missing --key (or IMMICH_API_KEY).'); process.exit(1); }

const res = await fetchImmichAssets({
  baseUrl,
  apiKey: opts.key,
  after: opts.after,
  before: opts.before,
  withPartners: opts.withPartners,
  includeArchived: opts.includeArchived,
  mode: opts.mode,
}, p => {
  const tail = p.total ? `${p.done}/${p.total}` : String(p.done);
  process.stderr.write(`\r[${p.strategy}] ${p.label ? `${p.label} ` : ''}(${tail}) — ${p.count} assets`);
});
process.stderr.write('\n');

const outPath = resolve(process.cwd(), opts.out);
const payload = {
  source: 'immich',
  version: 1,
  serverUrl: baseUrl,
  exportedAt: new Date().toISOString(),
  strategy: res.strategy,
  hasTime: res.hasTime,
  assets: res.assets.map(a => ({
    id: a.id,
    lat: a.lat,
    lon: a.lon,
    t: Number.isFinite(a.t) ? Math.round(a.t) : null,
    city: a.city || '',
    state: a.state || '',
  })),
};

await writeFile(outPath, JSON.stringify(payload), 'utf8');
console.log(`Exported ${payload.assets.length} geotagged assets (${res.strategy}, hasTime=${res.hasTime}) -> ${outPath}`);
