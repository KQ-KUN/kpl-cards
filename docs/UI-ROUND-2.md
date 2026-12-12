# 界面第二轮设计与验收

## 参考截图

| 参考 | 实际画面与取舍 |
| --- | --- |
| 《千亿分之一》与 qiyongzheng 社区版 | 原站连接中断。浏览器打开社区版市场，核对仓库截图里的实物卡包。常驻基础包横向展示，限时卡包用紧凑货架，每格有名称和领取操作。本项目沿用这个信息顺序，手机主题货架为双列。 [在线版](https://qiyongzheng.github.io/100bcards/) · [上游市场截图](https://github.com/qiyongzheng/100bcards/blob/main/docs/screenshots/market.png) |
| 《四万分之一》 | 在 390px 触控视口划封口，观察开包前的单一视觉中心及露出的 N 卡。材质覆盖卡面，身份区保持高对比，下一包动作独立。本项目从前一次结果直接回到待撕的包，以稀有度为底色，队色进入铭牌。 [在线版](https://ani.linxy.dev/) |
| Pokémon TCG Pocket | 官方竖屏截图显示包体占中心，操作和标签靠近对应对象，卡牌的色彩承担主要视觉信息。主页保留一个实体卡包，图鉴进度压成窄条。 [官方主页截图](https://app-ptcgp.pokemon-support.com/hc/en-us/articles/39078568350233-My-charges-are-not-being-reflected) · [官方开包结果截图](https://www.pokemon.com/us/strategy/how-to-unlock-battles-in-pokemon-tcg-pocket) |
| Pokémon TCG Live | 实机商店截图用一行分类、统一包体尺寸和就地操作，浏览时不必反复寻找按钮。本项目将余量和轮换放在市场标题旁，取消货架掉率入口。 [商店实机截图](https://forum.gamer.com.tw/C.php?bsn=21259&snA=2611) |
| Marvel Snap | 实机竖屏每日商店连续陈列商品，每张卡下方仅有主要动作。借鉴定位和陈列密度，界面使用赛场卡册的暖纸色。 [实机商店截图](https://tiltingatpixels.com/post/Marvel-Snap/) |
| Brawl Stars | 商店截图的商品轮廓、功能图标和短标签层级清楚。提炼商品主体及按压反馈，应用到卡包货架和居中的开包入口。 [移动端商店截图](https://interfaceingame.com/wp-content/uploads/brawl-stars/brawl-stars-shop-500x281.png) |

## 统一规范

- 浅纸色做页面底，墨绿标识主操作，状态用短标签。底部三个入口以开包为中心，图鉴内部承载记录。紧凑标题、短页签和大触摸区贯穿主页、图鉴与市场。
- N 为银白印刷，R 为浅蓝金属，SR 为带局部反光的紫色，SSR 为金底和镭射刻纹，UR 为随动作变换角度的彩虹箔。颜色覆盖印刷底板、信息区和边框。队徽、战队色带和原插画保持可辨。
- 悬浮表示包已就绪。再次准备一包或十包时回到同一舞台。撕封手势或显式开包按钮触发原抽卡；预备、旋转和短拖回弹期间不记账。减少动画模式仍可操作。
- 市场常驻基础包和主题货架采用同一套包装。卡包占主要面积，状态贴近名称。只有同时存在库存和剩余领取额度时才额外显示补领入口。

截图用于内部参考，发布素材采用赛场卡册的实际运行画面。

## 交付与复核

- [独立试玩](https://kq-kun.github.io/kpl-cards-preview/) · [页面截图及录屏](https://kq-kun.github.io/kpl-cards-preview/qa/) · [五档并排图](https://kq-kun.github.io/kpl-cards-preview/qa/rarity-lineup.png)
- 录屏在手机触控视口中先旋转卡包，再连续三次手动撕包。两次「再开一包」都等待超过一秒，等待前后的存档文本完全一致。固定随机序列仅用于录屏重现 N、SSR 和 UR。
- [浏览器测试结果](https://kq-kun.github.io/kpl-cards-preview/qa/browser-results.json)覆盖 320、390、430、768、1440px，包含三项底栏、图鉴记录、主题包领取、重复开包、五档材质、图片导出及角色画幅。手机操作采用 Chromium 触控模拟。
- 直接打开市场或图鉴时，内容区保持原有排版。键盘使用「跳到主要内容」会留在当前页面，继续按 Tab 可看到下一控件的焦点提示。
