# 开包改版观察

这是前一轮试作的记录。当前发布目录使用 [全身像素角色与新版演出](SPRITES_AND_OPENING.md)。

2026-12-07 以 440 像素窄屏重新走查参考版本和改版前界面。内置浏览器启动超时，取证使用 Playwright Chromium。

| 产品与观察阶段 | 可复用的体验 |
| --- | --- |
| [《1000亿分之一》社区留存原版](https://eric-thy.github.io/100bcards/original/) · 首页 → 拖开封口 → 人物档案 | 卡包悬置在米白留白中，拖动时包体回正，封边的裂口从一侧展开。翻出档案后，主操作仍在卡片下方。[拖动帧](ui-reference/v02/original-drag.png) · [档案帧](ui-reference/v02/original-reveal.png) |
| [Holobrook](https://holobrook.com/) · 选包 → 进入撕包 | 包装自身说明当前套系。进入撕包时，卡包被提到独立操作层，背景退到后面，并给出长按、滑动、轻点三种操作提示。[撕包准备帧](ui-reference/v02/holobrook-reveal.png) |
| [ExploreTCGsets PlayPack](https://exploretcgsets.com/playpack/) · 打开奖包选择 | 不同卡池用主题图、命名和一个主动作区分。观察到选包入口，没有完成外站翻牌。 |

旧版把首屏拆成双栏和卡片样品区。拖动时整条封口一起平移，包装淡出后卡背才出现。[改版前拖动帧](ui-reference/v02/baseline-drag.png)

## 本地成品

1. **待开包**。卡包单独放在舞台中央，等级、开包和换包保持可见。[首页](../verification/08-mobile-home.png)
2. **拖动中**。封口根据手指位置露出内侧纸边，短拖松手回位。[中途停手帧](../verification/v02-mid-gesture.png)
3. **撕开后**。封条离开、袋身下落，卡背同时从袋口升出。下一步可点击卡背或用键盘翻牌。[撕开帧](../verification/02-desktop-tear.png) · [连续操作录像](../verification/v02-opening.webm)
4. **翻到正面**。本地预览的脸部来自 KPL2K 缓存原图。对比 18、30、40 色后，采用 30 色版本保留眼镜和发际细节。[真人原图及三套处理对照](../verification/v02-photo-styles.png) · [移动端详情](../verification/10-mobile-detail.png)

同一设定保留点按开包、键盘翻卡和减少动画入口。竖屏触控在 Chromium 的触摸模拟中完成。
