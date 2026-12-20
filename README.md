# 城市制霸

<p align="center"><b>简体中文</b> · <a href="README.en.md">English</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>

标记你去过的每一座中国城市，生成属于你的城市足迹地图。

**在线使用：[china.loveyou.moe](https://china.loveyou.moe)**

<p align="center"><img src="docs/readme/country.jpg" alt="全国视图：去过的城市按等级上色，左下角是分数与各等级统计" width="720"></p>

## 功能

### 全国 ⇄ 省，两级地图

全国视图点击省份，地图平滑放大到该省，给每个城市标记等级；点邻省直接切换，点海面、按返回键，或者缩到最小后继续往外缩，都能回到全国。支持滚轮、触控板和双指缩放。

<p align="center"><img src="docs/readme/province.jpg" alt="省视图：浙江省各城市按等级上色，右侧是画笔与城市列表" width="600"></p>

### 五个等级

| 等级 | 含义 |
|---|---|
| 居住 | 住过一年以上 |
| 短居 | 住过一个月以上 |
| 游玩 | 旅行过 |
| 出差 | 去过但没怎么玩 |
| 路过 | 路过或经停 |

每个城市按等级上色，自动统计总分和各等级数量。省视图里还可以用"画笔"选好等级后连续点击，快速涂完一个省。

### 保存分享图

- **全国视图**：导出全国足迹图，带分数和各等级统计。
- **省视图**：导出该省的"XX制霸"竖图，标出每个城市的名字；全省点亮会盖上"全制霸"印章。

<table align="center">
  <tr>
    <td align="center"><img src="docs/readme/export-country.jpg" alt="全国足迹图" width="340"></td>
    <td align="center"><img src="docs/readme/export-province.jpg" alt="单省制霸图：浙江全省点亮，盖有全制霸印章" width="240"></td>
  </tr>
  <tr>
    <td align="center">全国足迹图</td>
    <td align="center">单省制霸图</td>
  </tr>
</table>

### 成就

右上角的奖杯按钮打开成就页：50 个成就按足迹、省份、等级、区域、山河、分数分类，以铜、银、金、传说四档稀有度的卡牌展示，标记城市时自动解锁；新解锁的卡片带 NEW 标记，点开可以放大欣赏。

<p align="center"><img src="docs/readme/achievements.jpg" alt="成就页：已解锁的卡牌带铜、银等稀有度，未解锁的显示进度" width="600"></p>

### 分享链接

右上角的分享按钮生成一条链接（可以附上昵称），复制发给朋友即可；手机上还能复制后直接打开微信或 QQ。

对方打开链接进入**查看模式**：看到你的城市制霸图、分数、各等级数量和成就统计，也可以点进各省查看。查看模式只读，不会改动对方自己的标记；底部的按钮可以开始创建自己的制霸图。

<table align="center">
  <tr>
    <td align="center"><img src="docs/readme/share.jpg" alt="分享弹窗：填写昵称、复制链接" width="220"></td>
    <td align="center"><img src="docs/readme/view.jpg" alt="查看模式：朋友打开链接后看到的制霸图与成就统计" width="220"></td>
  </tr>
  <tr>
    <td align="center">生成分享链接</td>
    <td align="center">朋友打开后的查看模式</td>
  </tr>
</table>

### 导入足迹

如果你的足迹记录在其他网站或 App 里，可以在统计卡片里点"导入"，选择或拖入导出的文件，网站会按你在每座城市过夜、停留的时间自动判断等级：

- 轨迹文件：GPX、KML / KMZ、TCX、FIT、GeoJSON、NMEA、IGC，以及一生足迹等 App 导出的 CSV
- Google 地图时间轴（手机导出的 Timeline.json、Google Takeout 位置记录）、世界迷雾（.fwss 快照或同步文件夹）
- 压缩包（.zip、.gz）和多个文件可以一次导入
- **Immich 相册**：直连自建 Immich 服务器拉取照片 GPS 与拍摄时间，或拖入离线脚本导出的 JSON

导入前先预览：可以切换宽松 / 标准 / 严格三档标准、逐个改城市等级、在"自定义参数"里调门槛和坐标系，再选择合并或替换。轨迹只在浏览器里计算，不上传，导入后只保存城市和等级。

### Immich 相册联动

- **API 拉取与照片模式**：在「导入 → 从 Immich 相册导入」中填写服务器地址与 API Key（推荐 `asset.read` + 可选 `asset.view`，或仅 `map.read` 极速拉取坐标），采用三级自适应策略（按月时间线 → 元数据搜索 → 地图坐标）读取带 GPS 照片，支持日期范围、归档与伴侣共享照片筛选，并用专为离散照片设计的「照片模式」参数（拍摄天数、日期跨度、单日跨度）评估城市等级。
- **地图区域联动查看照片**：导入后，在省视图顶部（「本省 Immich 照片」）、城市列表照片标记点及城市弹窗里均可一键打开对应省/市的照片弹窗，三层自适应展示：
  1. 顶部提供基于真实采集 `city`/`state` 标签（缺失时回退英文地名）的 Immich 搜索直达入口（`/search?query=...`）；
  2. 已保存具备 `asset.view` 权限的 API Key 且接口可达时，弹窗内懒加载展示缩略图墙；
  3. 无 Key / 缺权限或跨域受阻时，自动降级为按拍摄日期分组的 `/photos/{id}` 原图直达链接列表。
- **离线导出脚本（无需配置 CORS）**：零第三方依赖（Node.js 22+），可将坐标与照片索引导出为本地 JSON 后拖入网页导入：

```bash
IMMICH_URL="http://192.168.1.10:2283" IMMICH_API_KEY="YOUR_KEY" \
  node scripts/immich-export.mjs -o immich-footprint.json
```

- **本地隔离**：Immich 服务器地址、可选记住的 API Key 与城市照片索引仅保存在本机浏览器的 `localStorage` 与 `IndexedDB` 中，不写入分享链接和 JSON 备份，也不会在查看模式中暴露；可随时在导入界面一键清除。

### 数据保存

标记数据只保存在你自己的浏览器里，不上传任何服务器。换设备或清理浏览器数据前，可以先导出为 JSON 文件备份，之后再导入恢复。Immich 配置与照片索引同样只保存在本机，不会随分享链接或备份文件导出。

## 370 座城市是怎么算的

这里的"城市"指**地级行政区**，以及与地级同样被视为一个"地方"的单位，按民政部行政区划划分，共 370 个：

| 类别 | 数量 | 说明 |
|---|---|---|
| 地级市 | 293 | 如杭州、苏州、三沙 |
| 自治州 | 30 | 如延边、大理、伊犁 |
| 地区 | 7 | 大兴安岭、阿里、阿克苏、喀什、和田、塔城、阿勒泰 |
| 盟 | 3 | 兴安盟、锡林郭勒盟、阿拉善盟 |
| **以上合计：地级行政区** | **333** | |
| 省直辖县级单位 | 30 | 不属于任何地级市，单独计入：河南济源；湖北仙桃、潜江、天门、神农架林区；海南五指山、琼海、文昌、万宁、东方及定安、屯昌、澄迈、临高、白沙、昌江、乐东、陵水、保亭、琼中；新疆兵团 10 市（石河子、阿拉尔、图木舒克、五家渠、北屯、铁门关、双河、可克达拉、昆玉、胡杨河） |
| 直辖市、特别行政区、台湾 | 7 | 北京、天津、上海、重庆、香港、澳门、台湾各算一个，不再细分到区县 |
| **总计** | **370** | |

需要注意：

- **县级市不单独计算**：如昆山、义乌、张家港，分别属于苏州、金华、苏州，标记所在的地级市即可。
- **直辖市不细分区县**：去过北京任何一个区，都算去过北京。
- **行政区划以数据采集时为准**：边界数据来自阿里 DataV GeoAtlas，行政区划此后如有调整，会在后续更新中同步。

## 本地运行

纯静态网站，需要 Node.js 22.12 或以上版本：

```bash
npm ci
npm run dev
node tests/immich.test.mjs   # 运行 Immich 集成与多语言完整性测试
npm run build
```

`npm run dev` 内置仅在开发模式生效的本地代理 `/__immich_proxy`（不会打进生产 `dist/` 产物），方便本地测试 Immich 时绕过 CORS 或内网 HTTP 限制。

## 自托管部署（Docker / Nginx）

[`.github/workflows/release-dist.yml`](.github/workflows/release-dist.yml) 会在每次推送到 `main`、`v*` 标签或手动触发时自动运行测试、构建四语静态站点，并将 `china-ex-city-dist.tar.gz` 与 `.sha256` 发布到 GitHub Releases（`releases/latest`）。

服务器无需安装 Node.js，直接用 [`deploy/install.sh`](deploy/install.sh) 一键部署或更新：

```bash
# Docker 模式（推荐，自动运行 nginx:alpine 容器）+ 同源 Immich 反代（免配 CORS）
curl -fsSL https://raw.githubusercontent.com/dingba809/china-ex-city/main/deploy/install.sh \
  | bash -s -- --docker -p 9000 --immich http://192.168.1.10:2283

# 宿主机 Nginx 模式（未安装 Nginx 时自动安装并配置）
curl -fsSL https://raw.githubusercontent.com/dingba809/china-ex-city/main/deploy/install.sh \
  | bash -s -- -p 9000 --immich http://192.168.1.10:2283
```

传入 `--immich` 后，Nginx 会将 `/immich-api/api/` 固定转发到指定 Immich 服务器并提供 `/immich-proxy.json`；前端打开时会自动识别并默认启用同源反代，无需改动 Immich 服务，也不会开放任意目标代理。再次执行同一条命令即可原子更新 `dist/` 到最新 Release。

| 参数 | 说明 |
|---|---|
| `-p, --port <端口>` | 监听端口（默认 `8088`） |
| `-d, --dir <路径>` | 安装目录（默认 `/opt/china-ex-city`） |
| `--docker` | 使用 `nginx:alpine` 容器托管（可配合 `--image` / `--name`） |
| `--immich <地址>` | 配置固定上游同源 Immich 反代，免配 CORS |
| `--mirror <前缀>` | GitHub 下载镜像前缀 |
| `--tarball <文件>` | 使用本地已下载的 `china-ex-city-dist.tar.gz` 离线安装 |
| `--no-nginx` / `--force-nginx` / `--uninstall` | 仅部署静态文件 / 覆盖已有 Nginx 配置 / 卸载 |

## 其他

网站另有英文、日文、韩文版（[/en/](https://china.loveyou.moe/en/)、[/ja/](https://china.loveyou.moe/ja/)、[/ko/](https://china.loveyou.moe/ko/)），各语言单独构建，译文在 `i18n/<语言>/`。

灵感来自 [itorr/china-ex](https://github.com/itorr/china-ex)。代码以 [MIT](LICENSE) 许可证开源，字体与地图数据的授权见 [NOTICE](NOTICE)。
