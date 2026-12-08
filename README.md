# 赛场卡册 V0.2 测试版

KPL GAME 的免费选手抽卡收藏游戏。本期包含 20 张赛季卡、10 支战队和五档稀有度。基础包免费不限量，主题卡包每八小时轮换。图鉴包括冠军阵容、选手生涯和成就。点击或向右拖动封口开包，基础包支持十连。[手机测试入口](https://kq-kun.github.io/kpl-cards/)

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
- [数值审计及游玩时间估计](docs/V02-ODDS.md) · [KPL2K 盘点和首发候选](docs/V02-HISTORY.md)
- [美术规范与生成提示词](docs/V02-ART.md)
- [修改清单](docs/CHANGES.md) · [V0.2 实机验收](docs/v0.2/README.md)
- [稀有度配置](data/rarities.json) · [卡包配置](data/packs.json) · [战队主题](data/teams.json)
- [头像批处理](tools/generate_pixel_avatars.py) · [造型参数](tools/portraits.json)

测试分支 `codex/cards-v0.2` 基于 `f46d417`，由本仓库的 GitHub Pages 提供独立公网预览。本地运行挂载在 `/cards/`。
