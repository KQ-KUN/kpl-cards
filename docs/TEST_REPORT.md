# 本地验收报告

2026-12-07，以 `npm run build` 生成的静态包挂载至 [本地 /cards/](http://127.0.0.1:4179/cards/)，使用 Playwright 的 Chromium 运行浏览器验收。

| 验收 | 结果 |
| --- | --- |
| 逻辑与随机构型 | `npm test` 5 项通过。覆盖 20 个编号与本地资源、19 个包的卡池边界、概率与等级、十连统计和存档校验 |
| 开包与翻面 | 桌面拖动撕开，短拖回位，Enter 翻卡，UR 出卡路径，十连逐翻两张再全部翻开。撕包实机图定格在封口移动阶段 |
| 图鉴与历史 | 单抽加十连共 11 张，页面重复数、已收录数与历史逐项一致。两标签页同时开包后共 13 张、四个唯一批次 |
| 存档 | 刷新后原样恢复。浏览器实际下载 JSON，导入坏档时保留原记录，有效档经明确确认后恢复卡包、音效和动效设置 |
| 图像分享 | 在图鉴逐张打开详情并实际下载 20 张 768 × 1024 PNG。核对 PNG 签名、像素尺寸、卡片配色与头像路径 |
| 布局与输入 | 1440 桌面操作和 390 竖屏触控。320、390、768、1024、1366、1440 像素下检查开包、图鉴和市场，无横向溢出。验证 Escape 关闭详情、按键翻卡和系统减少动画 |
| 配色 | 10 支战队主题文字对浅底、白色稀有度文字对主题实底，以及主要正文字色对纸底组合，计算所得最低 5.81:1 |
| 独立运行 | 本地 Portal、KPL 2K、Guessing、Link 入口均返回 HTTP 200。卡册浏览器流程无外部网络请求、控制台错误和资源错误 |

浏览器结果保存在 [local-result.json](../verification/local-result.json)。竖屏使用 Chromium 移动端触控模拟。不同物理手机浏览器与系统音量下的音效听感仍需实机检查。

## 实际截图

| 状态 | 桌面 | 移动 |
| --- | --- | --- |
| 首页 | [开包台](../verification/01-desktop-home.png) | [开包台](../verification/08-mobile-home.png) |
| 撕包与翻卡 | [封口撕开](../verification/02-desktop-tear.png) · [待翻卡背](../verification/03-desktop-card-back.png) · [十连结果](../verification/07-desktop-ten.png) | [翻开后](../verification/09-mobile-reveal.png) |
| 详情 | [Fly 卡](../verification/04-desktop-detail.png) | [一诺卡](../verification/10-mobile-detail.png) |
| 图鉴 | [图鉴](../verification/05-desktop-album.png) | [图鉴](../verification/12-mobile-album.png) |
| 市场 | [卡包市场](../verification/06-desktop-market.png) | [卡包市场](../verification/11-mobile-market.png) |

[20 张分享样卡](../verification/sample-cards/) · [三套像素头像试样](../verification/portrait-trials.png)

开包改版复跑了上表验收，并增加拖动一小段时封口出现裂口、松手回位且不扣包、撕离中卡背可见三项浏览器断言。改版参考、录像和真实照片对照见 [开包改版观察](OPENING_REDESIGN.md)。

全身像素角色版再次复跑上述用例，另核对角色与场景 PNG 原生尺寸，并验证系统减少动画时切换到完整动画依然会播放出卡。[全身像素角色与新版演出](SPRITES_AND_OPENING.md)

2026-12-08 场馆插画版在同一静态入口复跑通过。检查了 8 张横幅卡的图像路径与透明人物边界、1.9∶1 画幅、角色约 28% 的视觉高度和详情中的场馆链接。Chromium 实际下载全部 20 张 768 × 1024 PNG，另目视抽查了 Fly 下载图、一诺手机详情和桌面图鉴。桌面及 390 像素触控流程覆盖撕包、翻面和打开详情，320 至 1440 像素六档宽度的主页面无横向溢出。

### 开卡动效

| 检查 | Chromium 结果 |
| --- | --- |
| 拖动与松手 | 短拖按 180 毫秒回位，账本保持空白。达到撕开阈值时，松手前最后一帧与撕开第一帧的封条轮廓和变换一致 |
| 出卡与落位 | 旧版在 390 像素竖屏由约 190 像素缩到 171 像素，并上移约 6 像素。新版在桌面与手机竖屏测得最后一帧到待翻卡的坐标与尺寸差均小于 1 CSS 像素 |
| 翻卡与连抽 | 普通卡用 320 毫秒，SSR 与 UR 用 385 毫秒。抽帧验证转角单向增加，卡背与正面平放时尺寸相同。十连逐张、跳过与存档回归通过 |
| 动效设置 | 跟随系统与手动减少动画均直接落位，手动完整模式恢复撕包和出卡动效 |

[390×844 触屏操作录像](../verification/v04-mobile-opening.webm) · [撕开瞬间](../verification/02-desktop-tear.png) · [翻面帧](../verification/13-desktop-mid-flip.png)

## 复跑

在游戏目录执行 `npm test`、`npm run build`，用 `npm run dev -- --dist` 启动预览。另一个终端执行 `npm run test:browser`。若 Playwright 来自现有工具环境，可用 `CARDS_PLAYWRIGHT` 指向该模块、用 `CARDS_CHROMIUM` 指向对应 Chromium 程序。预览使用其他端口时设置 `CARDS_URL`。最后四个路由冒烟测试读取同级 `kplgame/dist/` 中的既有平台构建。
