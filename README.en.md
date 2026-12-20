# CN City Level

<p align="center"><a href="README.md">简体中文</a> · <b>English</b> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>

Mark every city in China you’ve been to and get a travel map that’s all yours.

**Try it online: [china.loveyou.moe/en/](https://china.loveyou.moe/en/)**

<p align="center"><img src="docs/readme/en/country.jpg" alt="Country view: visited cities colored by level, with your Lv and a per-level count at the bottom left" width="720"></p>

## Features

### Two-level map: country ⇄ province

Click a province in the country view and the map zooms smoothly into it, so you can give each city a level. Click a neighboring province to jump straight there. Click the sea, press Back or Esc, or keep zooming out past the minimum to return to the whole country. Mouse wheel, trackpad and pinch-to-zoom all work.

<p align="center"><img src="docs/readme/en/province.jpg" alt="Province view: the cities of Zhejiang colored by level, with the brush and the city list on the right" width="600"></p>

### Five levels

The level names and criteria follow [JapanEx](https://zhung.com.tw/japanex/), the classic “how much of Japan have you seen” map:

| Level | Meaning | Points |
|---|---|---|
| Lived | You lived there | 5 |
| Stayed | You stayed at least one night | 4 |
| Visited | You walked around and saw the place | 3 |
| Alighted | You set foot there — a rest stop, a transfer | 2 |
| Passed | You passed through | 1 |

Each city is colored by its level, and the points of all your cities add up to your **Lv**. In the province view, pick a level with the brush and tap city after city to paint a whole province quickly.

### Shareable images

- **Country view**: export a map of China with your Lv and a count for each level.
- **Province view**: export a portrait “Conquer …” image with every city labeled. Light up the whole province and it gets an “ALL CLEAR” stamp.

<table align="center">
  <tr>
    <td align="center"><img src="docs/readme/en/export-country.jpg" alt="China map export" width="340"></td>
    <td align="center"><img src="docs/readme/en/export-province.jpg" alt="Province export: all of Zhejiang lit up, with the ALL CLEAR stamp" width="240"></td>
  </tr>
  <tr>
    <td align="center">China map</td>
    <td align="center">Province map</td>
  </tr>
</table>

### Achievements

The trophy button at the top right opens the achievements page. There are 50 achievements in six categories, shown as cards in four rarities: bronze, silver, gold and legend. They unlock automatically as you mark cities. Newly unlocked cards carry a NEW tag, and you can tap a card to see it up close.

<p align="center"><img src="docs/readme/en/achievements.jpg" alt="Achievements page: unlocked cards in bronze, silver and other rarities; locked ones show progress" width="600"></p>

### Share a link

The share button at the top right creates a link, optionally with your nickname. Copy it and send it to friends; on phones it opens the system share sheet.

Your friends open the link in **view mode**: they see your map, Lv, level counts and achievements, and can open each province. View mode is read-only and never touches their own marks. A button at the bottom lets them start their own map.

<table align="center">
  <tr>
    <td align="center"><img src="docs/readme/en/share.jpg" alt="Share dialog: enter a nickname and copy the link" width="220"></td>
    <td align="center"><img src="docs/readme/en/view.jpg" alt="View mode: what a friend sees after opening the link" width="220"></td>
  </tr>
  <tr>
    <td align="center">Create a share link</td>
    <td align="center">View mode for friends</td>
  </tr>
</table>

### Import your travel history

If your travels are already recorded in another website or app, tap “Import” in the stats panel and choose or drop the exported files. Each city’s level is worked out from how many nights and how long you spent there:

- Track files: GPX, KML / KMZ, TCX, FIT, GeoJSON, NMEA, IGC, and CSV from location-logging apps
- Google Maps Timeline (Timeline.json from your phone, or Location History from Google Takeout) and Fog of World (.fwss snapshots or the Sync folder)
- Archives (.zip, .gz) and several files at once
- **Immich photo library**: connect directly to a self-hosted Immich server to fetch photo GPS and timestamps, or drop in JSON exported by the offline script

You get a preview first: switch between Relaxed / Standard / Strict rules, change any city’s level, tune thresholds and the coordinate system under “Custom settings”, then merge or replace. Tracks are processed only in your browser and never uploaded; only cities and levels are saved.

### Immich photo library integration

- **API fetch & photo mode**: open “Import → Import from Immich” and enter your server URL and API key (`asset.read` recommended plus optional `asset.view`, or `map.read` alone for fast coordinates only). A 3-tier adaptive fetcher (monthly timeline → metadata search → map markers) reads geotagged photos with date range, archived, and partner-shared filters, and scores cities using dedicated “photo mode” parameters (active days, date span, and single-day span) tailored for sparse snapshots.
- **Map-to-photo linking**: after importing, open the photo dialog for any province or city from the province view button, city-list photo dot, or city picker. Content adapts across three tiers:
  1. Direct Immich search links (`/search?query=...`) built from captured `city`/`state` metadata (falling back to English place names);
  2. A lazy-loaded thumbnail wall when a key with `asset.view` permission is saved and reachable;
  3. Automatic fallback to date-grouped `/photos/{id}` deep links when no key is saved, permission is missing, or CORS blocks API requests.
- **Offline export script (no CORS needed)**: zero-dependency script (Node.js 22+) that exports coordinates and the photo index to a local JSON file you can drop into the web app:

```bash
IMMICH_URL="http://192.168.1.10:2283" IMMICH_API_KEY="YOUR_KEY" \
  node scripts/immich-export.mjs -o immich-footprint.json
```

- **Local isolation**: your Immich URL, optionally remembered API key, and city photo index are stored strictly in this browser (`localStorage` and `IndexedDB`). They are never included in share links or JSON backups, never exposed in view mode, and can be cleared in one click from the import dialog.

### Your data stays with you

Your marks are saved only in your own browser and never uploaded. Before switching devices or clearing browser data, export a JSON backup, then import it to restore. All four language versions share the same data, links and backups. Immich settings and photo indexes also stay strictly local and are excluded from share links and backups.

## How the 370 cities are counted

A “city” here means a **prefecture-level division**, plus a few units treated as one place each. Following the official administrative divisions of China, there are 370:

| Type | Count | Notes |
|---|---|---|
| Prefecture-level cities | 293 | e.g. Hangzhou, Suzhou, Sansha |
| Autonomous prefectures | 30 | e.g. Yanbian, Dali, Ili |
| Prefectures | 7 | Daxing’anling, Ngari, Aksu, Kashgar, Hotan, Tacheng, Altay |
| Leagues | 3 | Hinggan, Xilingol, Alxa |
| **Subtotal: prefecture-level divisions** | **333** | |
| County-level units directly under a province | 30 | Not part of any prefecture-level city, so counted separately: Jiyuan in Henan; Xiantao, Qianjiang, Tianmen and the Shennongjia Forestry District in Hubei; 15 cities and counties in Hainan, such as Qionghai and Wenchang; and 10 cities of the Xinjiang Production and Construction Corps, such as Shihezi |
| Municipalities, SARs and Taiwan | 7 | Beijing, Tianjin, Shanghai, Chongqing, Hong Kong, Macao and Taiwan each count as one, without splitting into districts |
| **Total** | **370** | |

Note:

- **County-level cities don’t count separately.** Kunshan, Yiwu and Zhangjiagang belong to Suzhou, Jinhua and Suzhou respectively, so just mark those.
- **Municipalities aren’t split into districts.** Any district of Beijing counts as Beijing.
- **Names follow English usage.** The list follows China’s administrative divisions, but places are labeled the way English speakers know them (Tibet, Inner Mongolia). Pinyin (Xizang), historical spellings (Peking, Canton) and Chinese names are searchable too.
- **Divisions are as of when the data was collected.** Boundary data comes from Alibaba DataV GeoAtlas; later changes will be synced in future updates.

## Run locally

A purely static site. Requires Node.js 22.12 or later:

```bash
npm ci
npm run dev                  # http://localhost:5173/en/
node tests/immich.test.mjs   # run Immich integration & i18n tests
npm run build                # builds Chinese and every other language version
```

`npm run dev` includes a serve-only local proxy (`/__immich_proxy`, excluded from production `dist/` builds) for testing Immich locally without CORS or mixed-content restrictions.

Each language is built separately under its own folder (`/en/`, `/ja/`, `/ko/`), with its own fonts and label layout. Translations live in `i18n/<language>/`.

## Self-hosted deployment (Docker / Nginx)

[`.github/workflows/release-dist.yml`](.github/workflows/release-dist.yml) automatically runs tests, builds all four languages, and publishes `china-ex-city-dist.tar.gz` plus `.sha256` to GitHub Releases (`releases/latest`) on pushes to `main`, `v*` tags, or manual dispatch.

No Node.js is required on the server — deploy or update in one command via [`deploy/install.sh`](deploy/install.sh):

```bash
# Docker mode (recommended, runs nginx:alpine) + same-origin Immich reverse proxy (no CORS)
curl -fsSL https://raw.githubusercontent.com/dingba809/china-ex-city/main/deploy/install.sh \
  | bash -s -- --docker -p 9000 --immich http://192.168.1.10:2283

# Host Nginx mode (installs and configures Nginx automatically if missing)
curl -fsSL https://raw.githubusercontent.com/dingba809/china-ex-city/main/deploy/install.sh \
  | bash -s -- -p 9000 --immich http://192.168.1.10:2283
```

With `--immich`, Nginx forwards `/immich-api/api/` to that fixed upstream server and serves `/immich-proxy.json`, which the frontend auto-detects on open. You do not need to modify Immich or expose an open proxy. Re-run the same command to atomically update `dist/` to the latest release.

| Option | Description |
|---|---|
| `-p, --port <port>` | Listening port (default `8088`) |
| `-d, --dir <path>` | Install directory (default `/opt/china-ex-city`) |
| `--docker` | Serve via `nginx:alpine` container (with optional `--image` / `--name`) |
| `--immich <url>` | Configure fixed-upstream same-origin Immich reverse proxy (no CORS) |
| `--mirror <prefix>` | GitHub download mirror prefix |
| `--tarball <file>` | Offline install from a local `china-ex-city-dist.tar.gz` |
| `--no-nginx` / `--force-nginx` / `--uninstall` | Static files only / overwrite existing Nginx config / uninstall |

## Credits

Inspired by [itorr/china-ex](https://github.com/itorr/china-ex); level names and criteria follow [JapanEx](https://zhung.com.tw/japanex/). The code is released under the [MIT](LICENSE) license; see [NOTICE](NOTICE) for font and map data licenses.
