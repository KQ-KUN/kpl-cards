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

## V0.4.5 发布候选版验收

开发分支为 `codex/v0.4-phase2`。本地试玩访问 `/cards/level.html?trial=60`。顶部旧说明对应历史 Pages 版。

首次准备使用 Node 24、Python 3、Git 完整历史、tar、curl、FFmpeg 和中文字体。运行 `npm ci --ignore-scripts` 及 `node node_modules/playwright/cli.js install chromium --only-shell`。Linux 安装浏览器时加 `--with-deps`。之后在干净工作树运行 `npm run audit:full`，非零退出必须定位失败并重新执行。不要改写已发布规则快照。

- 本地在系统临时目录创建本次专用目录，命令结束输出 ZIP 路径，亦可用 CARDS_AUDIT_ROOT 指定仓库外位置。CARDS_PORTAL 可指向真实的相邻门户 dist，未安装时报告列为待验。CARDS_CANDIDATES 只读取按序号命名且摘要匹配的四幅重绘 PNG，绝不读取原始照片。使用 CARDS_ART_CACHE 指定构建缓存，完整缓存可设 CARDS_OFFLINE=1。
- CI 在开发分支 push 时运行，保留 workflow_dispatch 声明。GitHub 要求手动触发工作流已在默认分支注册。使用只读权限，固定依赖，不发布游戏。Artifact 保留 14 天。公开目录只含报告、测试状态、经济表、性能、素材索引及文件哈希，Gitleaks 预检失败不得上传。截图、录像、详细日志和逐项审计包留本地，未经本人按路径与哈希批准不得公开。
- 每次发布核对报告 SHA、失败和待办、预览、运行地址、Artifact 下载及校验和。先执行本机安全门禁，再推开发分支。测试通过不代替素材审批或发布授权。
- 稳定截图应等待动画、透明度、解码和提示消失。保留连续录屏至十连最后一排，禁止用截图补帧。随机测试与固定输入分别执行。对照素材按编号 46、47、48、49、50、52、53、54、55、58、59、60 从左到右，一格左侧为基线，右侧为候选或原样复用。没有候选时以 assets.csv 的 pending-media 为准。
- 经济实验每组 10000 人，每天同一时间十次单抽，按 8 小时轮换领取两包，之后用升级库存再用基础包。A 为同档重抽一次，B 在 A 上最大化下一抽获得新卡的概率。C、D 仅把 N 典藏改为 18、15。E 在普通图鉴集齐后按下一抽期望填补的相对缺口选包。F 每四天多上架一款发育路精选，沿用发育路权重，N 档仅含 48、49，不增加领取额。各方案分别与 A 比较。stats 的时间为抽数及每天十抽时的天数，delta 为相对 A 的抽数差。usage 的 useful 统计仍能增加典藏进度的主题抽数。last 和 tiers 分别统计最后一张卡和稀有度占比。
