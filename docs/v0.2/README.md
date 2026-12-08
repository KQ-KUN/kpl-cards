# V0.2 验收材料

手机打开 [赛场卡册测试版](https://kq-kun.github.io/kpl-cards/)。测试代码基于 `f46d417`，继续使用原有撕包、出卡和翻面流程。

| 查阅 | 证据 |
| --- | --- |
| 手机界面 | [首页](mobile-home.png) · [普通 N 卡](mobile-normal.png) · [UR 卡](mobile-ur.png) · [图鉴](mobile-album.png) · [市场](mobile-market.png) |
| 卡面审查 | [20 张卡的 5×4 拼版](cards-20.png) · [角色生成规范与参考图模板](../V02-ART.md) |
| 手势 | [触屏撕包、出卡、翻面 GIF](opening.gif) |
| 测试 | [浏览器测试实际结果](browser-results.json) · [完整掉率审计](../V02-ODDS.md) · [KPL2K 历史与首发候选](../V02-HISTORY.md) |

## 实测结果

- `npm test` 8 项通过。覆盖 19 个卡包的发行状态、明确掉率、生效时段和限领、V0.1 存档、收藏进度，以及蒙特卡洛抽样。抽样对每个开放档位组合取 250,000 次，基础包覆盖五个等级，共 3,750,000 抽。
- `npm run test:browser` 用 Playwright Chromium 验证 390×844 竖屏触控和 1440 像素桌面。检查短拖回位、连续撕口、出卡落位、翻面和减少动画。图鉴三类收藏目标可打开，市场覆盖领取、领完、轮换及并发竞争。两个同源标签页同时开包，两个批次均保留。
- 取证检查 320、390、768、1024、1366、1440 像素主页面无横向溢出，下载了 20 张 768×1024 分享图。截图及 GIF 取自软件浏览器触摸模拟。拼版取自实际图鉴，拍摄时隐藏收录角标并排成五列。

复跑从仓库根目录执行 `npm test`、`npm run build`，再启动 `npm run dev -- --dist`。另一终端运行 `npm run test:browser`。脚本使用已安装的 Playwright，支持通过 `CARDS_PLAYWRIGHT` 和 `CARDS_CHROMIUM` 指向已有的浏览器运行时。
