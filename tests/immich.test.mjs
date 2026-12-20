import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const runFile = promisify(execFile);
import { CityIndex } from '../src/track/geo.js';
import { Points } from '../src/track/parse.js';
import { analyze } from '../src/track/analyze.js';
import { defaults, classify, withAnalyzeDefaults } from '../src/track/rules.js';
import { parseJson } from '../src/track/json.js';
import { fetchImmichAssets, testImmichConnection, fetchImmichThumbnail } from '../src/track/immich.js';

const fine = JSON.parse(fs.readFileSync(new URL('../src/map-fine.json', import.meta.url), 'utf8'));
const cityIndex = new CityIndex({ proj: fine.proj, units: fine.units });

// 1x1 valid transparent PNG
const TINY_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9kAAAAASUVORK5CYII=', 'base64');

const mkIso = (year, month, day, hour = 10) => new Date(Date.UTC(year, month - 1, day, hour - 8, 0, 0)).toISOString();

const sampleAssets = () => {
  const list = [];
  // 北京：100 个不同日期 → 居住 (5)
  for (let i = 0; i < 100; i++) {
    const d = new Date(Date.UTC(2024, 0, 1 + i, 2, 0, 0));
    list.push({
      id: `11111111-1111-4111-8111-${String(i).padStart(12, '0')}`,
      lat: 39.9042 + (i % 5) * 0.002,
      lon: 116.4074 + (i % 3) * 0.002,
      fileCreatedAt: d.toISOString(),
      city: 'Beijing',
      state: 'Beijing',
      isTrashed: false,
      visibility: 'TIMELINE',
    });
  }
  // 成都：3 天旅游，每天只在不同景点拍 1 张（距离 >5km、无夜间点）→ 照片模式应判「游玩 (3)」，而非轨迹模式的「路过 (1)」
  const cdSpots = [
    [30.657, 104.065, mkIso(2025, 5, 1, 10)],
    [30.573, 104.066, mkIso(2025, 5, 2, 14)],
    [30.733, 104.144, mkIso(2025, 5, 3, 16)],
  ];
  cdSpots.forEach(([lat, lon, t], i) => {
    list.push({ id: `22222222-2222-4222-8222-${String(i).padStart(12, '0')}`, lat, lon, fileCreatedAt: t, city: 'Chengdu', state: 'Sichuan', isTrashed: false, visibility: 'TIMELINE' });
  });
  // 杭州：包含 Hangzhou 与 Yuhang 两个 Immich city 标签，单日跨度 3 小时
  list.push(
    { id: '33333333-3333-4333-8333-000000000001', lat: 30.2741, lon: 120.1551, fileCreatedAt: mkIso(2025, 6, 10, 9), city: 'Hangzhou', state: 'Zhejiang', isTrashed: false, visibility: 'TIMELINE' },
    { id: '33333333-3333-4333-8333-000000000002', lat: 30.419, lon: 120.299, fileCreatedAt: mkIso(2025, 6, 10, 12), city: 'Yuhang', state: 'Zhejiang', isTrashed: false, visibility: 'TIMELINE' },
  );
  // 上海：仅 1 张照片 → 路过 (1)
  list.push({ id: '44444444-4444-4444-8444-000000000001', lat: 31.2304, lon: 121.4737, fileCreatedAt: mkIso(2025, 7, 1, 15), city: 'Shanghai', state: 'Shanghai', isTrashed: false, visibility: 'TIMELINE' });
  // 脏数据：Null Island、回收站、归档、东京（海外）
  list.push(
    { id: '99999999-9999-4999-8999-000000000001', lat: 0, lon: 0, fileCreatedAt: mkIso(2025, 8, 1, 10), city: '', state: '', isTrashed: false, visibility: 'TIMELINE' },
    { id: '99999999-9999-4999-8999-000000000002', lat: 23.1291, lon: 113.2644, fileCreatedAt: mkIso(2025, 8, 2, 10), city: 'Guangzhou', state: 'Guangdong', isTrashed: true, visibility: 'TIMELINE' },
    { id: '99999999-9999-4999-8999-000000000003', lat: 35.6762, lon: 139.6503, fileCreatedAt: mkIso(2025, 8, 3, 10), city: 'Tokyo', state: 'Tokyo', isTrashed: false, visibility: 'TIMELINE' },
  );
  return list;
};

const toColumnar = items => ({
  id: items.map(x => x.id),
  latitude: items.map(x => x.lat),
  longitude: items.map(x => x.lon),
  fileCreatedAt: items.map(x => x.fileCreatedAt),
  isTrashed: items.map(x => x.isTrashed),
  visibility: items.map(x => x.visibility),
  city: items.map(x => x.city),
  state: items.map(x => x.state),
});

const startMock = mode => new Promise(resolve => {
  const all = sampleAssets();
  const byMonth = new Map();
  for (const a of all) {
    const mk = `${a.fileCreatedAt.slice(0, 7)}-01T00:00:00.000Z`;
    if (!byMonth.has(mk)) byMonth.set(mk, []);
    byMonth.get(mk).push(a);
  }
  const server = http.createServer(async (req, res) => {
    const key = req.headers['x-api-key'];
    const u = new URL(req.url, 'http://127.0.0.1');
    const json = (code, data) => {
      res.statusCode = code;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(data));
    };
    if (key !== 'good-key' && key !== 'markers-only-key') return json(401, { message: 'Unauthorized' });

    if (u.pathname === '/api/users/me') {
      if (key === 'markers-only-key') return json(403, { message: 'Forbidden' });
      return json(200, { name: 'Tester' });
    }
    if (u.pathname === '/api/server/version') return json(200, { major: 3, minor: 4, patch: 1 });
    if (u.pathname === '/api/timeline/buckets') {
      if (key === 'markers-only-key') return json(403, { message: 'Forbidden' });
      if (mode !== 'timeline') return json(404, { message: 'Not found' });
      return json(200, [...byMonth.keys()].map(tb => ({ timeBucket: tb, count: byMonth.get(tb).length })));
    }
    if (u.pathname === '/api/timeline/bucket') {
      const tb = u.searchParams.get('timeBucket');
      return json(200, toColumnar(byMonth.get(tb) ?? []));
    }
    if (u.pathname === '/api/search/metadata' && req.method === 'POST') {
      if (key === 'markers-only-key') return json(403, { message: 'Forbidden' });
      let raw = '';
      for await (const c of req) raw += c;
      const body = raw ? JSON.parse(raw) : {};
      const valid = all.filter(x => !x.isTrashed);
      const wrap = x => ({
        id: x.id,
        fileCreatedAt: x.fileCreatedAt,
        isTrashed: x.isTrashed,
        visibility: x.visibility,
        exifInfo: { latitude: x.lat, longitude: x.lon, city: x.city, state: x.state },
      });
      if (mode === 'search-broken-loop') {
        return json(200, { assets: { items: valid.slice(0, 3).map(wrap), nextPage: '2' } });
      }
      if (mode === 'search-page') {
        const page = Number(body.page || 1);
        const start = (page - 1) * 40;
        const slice = valid.slice(start, start + 40);
        return json(200, { assets: { items: slice.map(wrap), nextPage: start + 40 < valid.length ? String(page + 1) : null } });
      }
      // search-cursor (v3.2+)
      const start = body.cursor ? Number(body.cursor) : 0;
      const slice = valid.slice(start, start + 40);
      return json(200, { assets: { items: slice.map(wrap), nextCursor: start + 40 < valid.length ? String(start + 40) : null } });
    }
    if (u.pathname === '/api/map/markers') {
      const list = all.filter(x => !x.isTrashed).map(x => ({ id: x.id, lat: x.lat, lon: x.lon, city: x.city, state: x.state, country: 'China' }));
      return json(200, list);
    }
    if (/^\/api\/assets\/[^/]+\/thumbnail$/.test(u.pathname)) {
      if (key === 'markers-only-key') return json(403, { message: 'Missing asset.view' });
      res.statusCode = 200;
      res.setHeader('Content-Type', 'image/png');
      res.end(TINY_PNG);
      return;
    }
    json(404, { message: 'Unknown route' });
  });
  server.listen(0, '127.0.0.1', () => {
    const { port } = server.address();
    resolve({ server, url: `http://127.0.0.1:${port}` });
  });
});

const run = async () => {
  // 1. Timeline columnar + photo mode classification + thumbnail
  {
    const { server, url } = await startMock('timeline');
    try {
      const info = await testImmichConnection({ baseUrl: url, apiKey: 'good-key' });
      assert.equal(info.ok, true);
      assert.equal(info.userName, 'Tester');
      assert.equal(info.version, 'v3.4.1');

      const res = await fetchImmichAssets({ baseUrl: url, apiKey: 'good-key' });
      assert.equal(res.strategy, 'timeline');
      assert.equal(res.hasTime, true);
      assert.equal(res.assets.length, 107); // 100 BJ + 3 CD + 2 HZ + 1 SH + 1 Tokyo (Null Island & trashed filtered)

      const pts = new Points();
      for (const a of res.assets) pts.push(a.lat, a.lon, a.t);
      const p = defaults('zh', 'photo');
      const analyzed = analyze(pts, cityIndex, withAnalyzeDefaults(p));
      const lv = classify('zh', analyzed.cities, p, 'photo');
      assert.equal(lv.get('110000')?.level, 5, 'Beijing 100 days should be 居住 (5)');
      assert.equal(lv.get('510100')?.level, 3, 'Chengdu 3 sparse days should be 游玩 (3), not 路过');
      assert.equal(lv.get('330100')?.level, 3, 'Hangzhou 3h single-day span should be 游玩 (3)');
      assert.equal(lv.get('310000')?.level, 1, 'Shanghai 1 photo should be 路过 (1)');

      // Check international scheme too
      const pIntl = defaults('intl', 'photo');
      const lvIntl = classify('intl', analyzed.cities, pIntl, 'photo');
      assert.equal(lvIntl.get('110000')?.level, 5, 'intl Beijing -> Lived (5)');
      assert.equal(lvIntl.get('510100')?.level, 4, 'intl Chengdu 3 consecutive days -> Stayed (4)');
      assert.equal(lvIntl.get('330100')?.level, 3, 'intl Hangzhou 3h span -> Visited (3)');
      assert.equal(lvIntl.get('310000')?.level, 1, 'intl Shanghai 1 photo -> Passed (1)');

      // Thumbnail
      const blob = await fetchImmichThumbnail({ baseUrl: url, apiKey: 'good-key' }, res.assets[0].id);
      assert.equal(blob.size, TINY_PNG.length);

      // 401 unauthorized
      await assert.rejects(() => testImmichConnection({ baseUrl: url, apiKey: 'bad' }), err => err.code === 'unauthorized');
      // 403 thumbnail
      await assert.rejects(() => fetchImmichThumbnail({ baseUrl: url, apiKey: 'markers-only-key' }, res.assets[0].id), err => err.code === 'forbidden');

      // CLI export + parseJson round-trip
      const outFile = join(tmpdir(), `immich-test-${Date.now()}.json`);
      await runFile('node', ['scripts/immich-export.mjs', '--url', url, '--key', 'good-key', '-o', outFile]);
      const text = fs.readFileSync(outFile, 'utf8');
      const fakeFile = new Blob([text], { type: 'application/json' });
      const pts2 = new Points();
      const parsed = await parseJson(fakeFile, pts2);
      assert.equal(parsed.format, 'immich');
      assert.equal(parsed.immich.hasTime, true);
      assert.equal(parsed.immich.serverUrl, url);
      assert.equal(parsed.immich.assets.length, 107);
      const hzCities = new Set(parsed.immich.assets.filter(a => a.state === 'Zhejiang').map(a => a.city));
      assert.deepEqual([...hzCities].sort(), ['Hangzhou', 'Yuhang']);
      fs.unlinkSync(outFile);
      console.log('✓ Timeline + photo mode + thumbnail + 401/403 + CLI export round-trip passed');
    } finally {
      server.closeAllConnections?.();
      server.close();
    }
  }

  // 2. Fallback to search/metadata (cursor pagination)
  {
    const { server, url } = await startMock('search-cursor');
    try {
      const res = await fetchImmichAssets({ baseUrl: url, apiKey: 'good-key' });
      assert.equal(res.strategy, 'search');
      assert.equal(res.hasTime, true);
      assert.equal(res.assets.length, 107);
      console.log('✓ Search metadata cursor pagination fallback passed');
    } finally {
      server.closeAllConnections?.();
      server.close();
    }
  }

  // 3. Fallback to search/metadata (legacy page pagination)
  {
    const { server, url } = await startMock('search-page');
    try {
      const res = await fetchImmichAssets({ baseUrl: url, apiKey: 'good-key' });
      assert.equal(res.strategy, 'search');
      assert.equal(res.assets.length, 107);
      console.log('✓ Search metadata legacy page pagination fallback passed');
    } finally {
      server.closeAllConnections?.();
      server.close();
    }
  }

  // 4. Repeating pagination loop guard
  {
    const { server, url } = await startMock('search-broken-loop');
    try {
      const res = await fetchImmichAssets({ baseUrl: url, apiKey: 'good-key' });
      assert.equal(res.strategy, 'search');
      assert.equal(res.assets.length, 3);
      console.log('✓ Broken pagination loop guard passed');
    } finally {
      server.closeAllConnections?.();
      server.close();
    }
  }

  // 5. Fallback to map/markers on 403
  {
    const { server, url } = await startMock('timeline');
    try {
      const res = await fetchImmichAssets({ baseUrl: url, apiKey: 'markers-only-key' });
      assert.equal(res.strategy, 'markers');
      assert.equal(res.hasTime, false);
      assert.equal(res.assets.length, 107);
      const pts = new Points();
      for (const a of res.assets) pts.push(a.lat, a.lon, a.t);
      const p = defaults('zh', 'photo');
      const analyzed = analyze(pts, cityIndex, withAnalyzeDefaults(p));
      const lv = classify('zh', analyzed.cities, p, 'photo');
      assert.equal(lv.get('110000')?.level, 3, 'Beijing 100 undated photos -> 游玩 (3)');
      assert.equal(lv.get('310000')?.level, 1, 'Shanghai 1 undated photo -> 路过 (1)');
      console.log('✓ Map markers 403 fallback passed');
    } finally {
      server.closeAllConnections?.();
      server.close();
    }
  }

  // 6. Trajectory regression test (track mode unaffected)
  {
    const pts = new Points();
    // Chengdu sparse 3 days at >5km apart in TRACK mode should still be 路过 (1)
    pts.push(30.657, 104.065, Date.parse(mkIso(2025, 5, 1, 10)) / 1000);
    pts.push(30.573, 104.066, Date.parse(mkIso(2025, 5, 2, 14)) / 1000);
    pts.push(30.733, 104.144, Date.parse(mkIso(2025, 5, 3, 16)) / 1000);
    // Guangzhou continuous stay 2 hours
    pts.push(23.129, 113.264, Date.parse(mkIso(2025, 5, 5, 10)) / 1000);
    pts.push(23.1295, 113.2645, Date.parse(mkIso(2025, 5, 5, 10)) / 1000 + 1800);
    pts.push(23.13, 113.265, Date.parse(mkIso(2025, 5, 5, 12)) / 1000);
    const pTrack = defaults('zh', 'track');
    const analyzed = analyze(pts, cityIndex, pTrack);
    const lv = classify('zh', analyzed.cities, pTrack, 'track');
    assert.equal(lv.get('510100')?.level, 1, 'track mode sparse Chengdu remains 路过 (1)');
    assert.equal(lv.get('440100')?.level, 3, 'track mode Guangzhou 2h stay? wait 120min gap >45min, idle <=18h & <=1.5km -> 游玩 (3)');
    console.log('✓ Track mode regression test passed');
  }

  // 7. i18n completeness audit
  {
    const files = ['src/immich-ui.js', 'src/immich-photos-ui.js', 'src/track-ui.js', 'src/picker.js', 'src/main.js', 'src/backup-ui.js'];
    const keys = new Set();
    const re = /\bt\('([^']+)'/g;
    for (const f of files) {
      const s = fs.readFileSync(f, 'utf8');
      let m;
      while ((m = re.exec(s))) keys.add(m[1]);
    }
    for (const lang of ['en', 'ja', 'ko']) {
      const dict = (await import(`../i18n/${lang}/strings.js`)).default;
      const missing = [...keys].filter(k => !Object.hasOwn(dict, k));
      assert.deepEqual(missing, [], `Missing i18n keys in ${lang}: ${missing.join(', ')}`);
    }
    console.log('✓ i18n completeness audit passed (en, ja, ko)');
  }
};

run().catch(err => {
  console.error(err);
  process.exit(1);
});
