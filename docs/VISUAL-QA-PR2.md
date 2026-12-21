# PR #2 视觉验收

[独立试玩](https://kq-kun.github.io/kpl-cards-preview/) · [截图、开包录屏与分享样张](https://kq-kun.github.io/kpl-cards-preview/qa/) · [Playwright 结果](https://kq-kun.github.io/kpl-cards-preview/qa/browser-results.json)

| 模块 | 浏览器验收 |
| --- | --- |
| 主页 | 顶部只显示标识、等级与经验、设置。卡包正反面可以通过手势或按钮旋转，开一包和开十包均在底部导航上方。 |
| 开包 | 短拖会回弹，横划上缘会撕开卡包。测试核对卡背抽出和落位的坐标、翻面方向、连续单抽和十连的新包入场。SSR 为银蓝光效，UR 为彩色光晕与星芒。 |
| 卡面 | 20 张卡核对选手资源、主场插画、队徽、战队主题、稀有度及 1.9∶1 画幅与 28% 人物比例。现代无衬线 ID、全宽战队色带、赛季和卡号沿用同一位置。 |
| 全屏展示 | 可以从翻牌、十连结果、图鉴或记录进入，退出恢复之前的列表与进度。验证触摸偏光、截图模式、深链接、长英雄标签与关闭按钮。 |
| 分享 | 浏览器实际下载全部 20 张 768×1024 PNG。钎城 2024 夏季赛 N 和 Fly 2023 春季赛 UR 各导出一张 1080×1920 海报及一张单卡。 |
| 图鉴和市场 | 验证收藏进度、筛选及滚动恢复、19 种市场条目、主题卡领取与历史存档。游戏保留原概率、进度及存档规则。 |

测试覆盖 320、390、430、768、1440 像素宽度，移动端采用 Chromium 触控模拟。录屏通过固定随机序列重现普通卡、SSR 和 UR。参考卡包的竖屏舞台、卡面信息布局及全息展示。 [《宝可梦集换式卡牌 Pocket》](https://tcgpocket.pokemon.com/en-us/) · [《四万分之一》](https://ani.linxy.dev/) · [《守望先锋联赛》实体收藏卡](https://upperdeck.com/overwatch-league-season-4-trading-cards-coming-soon/)
