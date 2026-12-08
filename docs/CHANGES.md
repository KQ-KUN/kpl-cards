# 修改文件清单

| 路径 | 内容 |
| --- | --- |
| `index.html`、`style.css` | 刊头、开包台、卡面、市场、收藏图鉴和响应式样式 |
| `src/app.mjs`、`src/render.mjs` | 页内导航、撕包与逐卡翻面、结果、筛选、卡牌详情和存档交互 |
| `src/engine.mjs`、`src/batch.mjs` | 主题卡池、权重、经验、批次账本、存档校验、连抽统计 |
| `src/share.mjs`、`src/sound.mjs` | 本地 PNG 分享图和可关闭的合成音效 |
| `data/cards.json`、`data/teams.json`、`data/packs.json`、`data/rarities.json` | 20 张卡牌快照、战队主题、19 种卡包与五档稀有度 |
| `assets/portraits/`、`assets/teams/`、`assets/pack/` | 20 个透明像素头像、11 个时期徽记、4 个卡包图案 |
| `tools/import-cards.mjs`、`tools/selection.json`、`tools/portraits.json`、`tools/generate_pixel_avatars.py` | KPL2K 快照导入、首刊赛季选材、头像参数与批量绘制 |
| `tools/build.mjs`、`tools/serve.mjs`、`package.json`、`.gitignore` | 独立构建、子路径预览和测试命令 |
| `tests/engine.test.mjs`、`tests/browser.mjs` | 抽卡、存档与 Playwright 操作回归 |
| `README.md`、`UPSTREAM_RESEARCH.md`、`docs/`、`licenses/eric-thy-MIT.txt` | 使用方法、来源和复用、扩充清单、版本记录和许可证 |

参考游戏截图位于 `docs/ui-reference/`，交付截图及分享样卡位于 `verification/`。两处均作为本地验收资料。新增源码与素材集中在独立仓库 `cards/`。

## 场馆取材卡面

| 路径 | 内容 |
| --- | --- |
| `assets/illustrations/`、`data/art.json` | 四处场馆插画、通用场馆、三张像素小人，按卡牌时期绑定场馆和来源 |
| `src/art.mjs`、`src/app.mjs`、`src/render.mjs`、`src/share.mjs`、`style.css` | 共用横幅场馆和透明人物定位，详情显示场馆取材来源 |
| `tests/browser.mjs`、`docs/SOURCES.md`、`docs/TEST_REPORT.md` | 检查场馆链接、图像尺寸、画幅和人物比例，记录依据和验收结果 |

## 开卡动效

`src/app.mjs` 逐帧更新手势、处理回位并准备当前和下一张卡的图片。`style.css` 调整封口离开与卡背接续，统一卡背和正面位置。`tests/browser.mjs` 测量手势收尾、出卡交接与翻转角度。`UPSTREAM_RESEARCH.md` 和 `docs/TEST_REPORT.md` 记录社区版源码及验收证据。

## V0.2 测试版

| 文件 | 内容 |
| --- | --- |
| `data/packs.json`、`data/rarities.json`、`src/engine.mjs` | 固定主题掉率、八小时轮换、配额与发放账本、V0.1 存档迁移 |
| `data/champions.json`、`src/collections.mjs`、`src/app.mjs`、`style.css` | 市场和冠军阵容、生涯、成就的界面及统计 |
| `assets/sprites-v02/`、`data/art.json`、`src/share.mjs` | 20 个透明小人和统一场景比例，SSR/UR 分享图荣誉栏和工艺边框 |
| `tools/normalize_avatar_sheets.py`、`tools/avatar-sheet-order.json` | 本地编号参考板与角色表切分导出 |
| `tools/selection.json`、`tools/import-cards.mjs`、`data/cards.json`、`tools/audit-history.mjs` | 可追溯的赛季荣誉、故事与首发可导入候选 |
| `tools/audit-probabilities.mjs`、`tools/simulate.mjs`、`tests/`、`docs/V02-*`、`docs/v0.2/` | 可复现模拟、报告、浏览器验证和精简证据 |
