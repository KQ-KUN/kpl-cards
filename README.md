# 赛场卡册 V0.1

KPL GAME 的免费选手抽卡收藏游戏。首刊包含 20 张赛季卡、10 支战队和 N、R、SR、SSR、UR 五档。点击或向右拖动封口开一包，十连可逐张翻面，也可一次查看。图鉴可按收录状态、战队及稀有度筛选。

## 本地运行

在此目录使用 Node.js 22 或更新版本。

```powershell
npm test
npm run build
npm run dev -- --dist
```

打开 [http://127.0.0.1:4179/cards/](http://127.0.0.1:4179/cards/)。开发时运行 `npm run dev` 直接读取源码。任一支持静态文件的主机都可将 `dist/` 的内容直接挂载在 `/cards/`。市场和图鉴使用页内路由，服务器只需为该目录提供 `index.html`。

游戏在浏览器内保存数据。换设备或端口前，可在右上角「设置与存档」导出 JSON。导入时会显示存档卡数，确认后覆盖当前进度。音效与减少动画也在这里设置。

## 数据和素材

- [上游研究](UPSTREAM_RESEARCH.md)
- [素材与数据来源](docs/SOURCES.md)
- [扩充材料清单](docs/EXPANSION.md)
- [修改清单](docs/CHANGES.md) · [浏览器验收](docs/TEST_REPORT.md)
- [稀有度配置](data/rarities.json) · [卡包配置](data/packs.json) · [战队主题](data/teams.json)
- [头像批处理](tools/generate_pixel_avatars.py) · [造型参数](tools/portraits.json)

卡面包含原创全身像素角色与战队色赛场。重绘需要 Python 与 Pillow，可运行 `python tools/generate_pixel_avatars.py --samples verification/v03-sprite-samples.png`。动画提供跟随系统、完整动画、减少动画三种设置。开包实录对照见 [像素角色与开包演出](docs/SPRITES_AND_OPENING.md)。

独立本地仓库使用 `codex/cards-v0.1`。平台正式接入需给注册表提供独立仓库地址、锁定提交和 `dist` 静态构建配置。当前预览将游戏挂载到本地 `/cards/`，其余路径由现有平台构建目录提供。
