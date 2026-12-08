# 上游研究

2026-12-07 使用 Chromium 访问原站和三个社区线上地址，浅克隆三个 GitHub 仓库，并在本机只读打开 meme 的两个 HTML 副本。下表列出实际打开或运行的版本。

| 参考 | 核对版本与运行结果 | 结构与授权 |
| --- | --- | --- |
| [100bcards.com](https://100bcards.com/) | 直连返回 `ERR_CONNECTION_CLOSED`。以 meme 仓库留存的原版核对原作实现 | 社区档案将原作归于神户小德（Shenhu Xiaode）。原站代码及美术未取得可核实的再使用许可 |
| [eric-thy/100bcards](https://github.com/eric-thy/100bcards/tree/090d40170b8b77d5cfdf9688aec0cbb005e983f0) | [original](https://eric-thy.github.io/100bcards/original/) 实际撕包并查看人物档案，[multi](https://eric-thy.github.io/100bcards/multi/) 实际抽出十张 | `original/index.html`、`multi/index.html` 分别内嵌 CSS、业务脚本、字体和人物数据。[MIT](https://github.com/eric-thy/100bcards/blob/090d40170b8b77d5cfdf9688aec0cbb005e983f0/LICENSE) 覆盖仓库代码，README 明确将原站人物、文案和图像排除在外 |
| [qiyongzheng/100bcards](https://github.com/qiyongzheng/100bcards/tree/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c) | [在线](https://qiyongzheng.github.io/100bcards/) 实际开包出现人物档案，打开图鉴与市场 | `src/game.js` 负责主流程，`src/game/` 拆出卡包、等级、图鉴、音效与存档。仓库没有代码许可证。字体目录有独立许可文件，覆盖范围限于其对应字体 |
| [SHxiaoleya/100bcards-meme](https://github.com/SHxiaoleya/100bcards-meme/tree/f5002d0c0416739139364f637a772ddab9889836) | 在 localhost 打开 `100bcards-原版.html` 与 `100bcards.html`，两份均实际开包 | 自包含 HTML 扩展；README 明确说明项目不附开源或使用协议 |

## 技术选择

| 模块 | 上游如何实现 | V0.1 实际选择 |
| --- | --- | --- |
| 抽卡引擎 | eric 的 `drawFromPack` 管理稀有度、过滤、名人通道和保底，`drawMany` 处理批次 | 采用固定编号的赛季卡实体。先按战队、分路、荣誉或年代建池，再抽有候选的稀有度，最后在该档均匀抽样 |
| 连抽 | eric 的社区提交新增十次上限、逐卡统计和按稀有度排序的结果 | 适配该提交中的库存上限与排序统计，见 `src/batch.mjs`。批次在开包动画之前一次写入，收录、重复数、经验、历史均由同一份账本计算 |
| 卡面与分享 | eric 的 WebGL/Canvas 渲染包装和卡背，人物生成与设计依附历史数据 | HTML/CSS 卡面与 Canvas PNG 分享。保留纸边、独立图像区域、编号、星级和卡背，主题与赛季战队相连。所有图像为独立本地 PNG |
| 撕包和翻卡 | `initPack3d`、`paintPackTextures`、`finishPack` 与拖动封口 | CSS 分体封口、双面翻卡与 Pointer Events。短动效，单抽与十连共用，系统或设置可减少动画 |
| 图鉴和市场 | qiyong 的 `collection.js` 建索引，`pack-rules.js` 配筛选和货架，图鉴支持稀有度查询 | 根据账本聚合后用浏览器内置 Map 和筛选。市场保留货架及专属包，免费包随时选择 |
| 等级 | eric `originalLevelWeights` 和 qiyong `level-rules.js` 用曲线提高稀有档权重 | 保留成长思路。起始与成熟权重、成长速度、经验增量在 `data/rarities.json` 中单列；有固定权重的主题包单独配置 |
| 存档与音效 | qiyong `save-storage.js` 做规范化和坏档保护，`audio.js` 管理 Web Audio | 按独立命名空间保存账本，导入时校验结构并明确确认覆盖，支持 JSON 文件导入导出；音效使用本机合成 |

直接复用范围为 [eric 新增连抽版的提交](https://github.com/eric-thy/100bcards/commit/3deb859eaaba197ac7350568a740da050f0bc141) 中的 `drawStock` 算法与 `renderMulti` 开头的排序和分档统计。保留 [MIT 原文](licenses/eric-thy-MIT.txt)。原作存档格式、抽卡剧本、人物表、字体、卡面、代码与音频均未打包。

## meme 如何添加人物

`HISTORICAL_ROWS_ALL` 中录入人物行与专用 ID，`MEME_SPEC` 把这些 ID 映射到分值，构成 `MEME_IDS`，再把自定义人物行保留在原作历史数据中。选择人口学、年龄及稀有度时，自定义人物可走原作的名人通道，因此图鉴、卡片、分享及礼物码读取同一身份。专属包使用 `curated: true` 和 `filter.ids`，并为指定稀有度挑选匹配人物。这里最值得沿用的是数据和限定卡池共用同一个实体索引。V0.1 用显式赛季 ID、战队 ID、荣誉标签与独立人物图像实现同一约束。

## 浏览器视觉参考

本地参考图在 `docs/ui-reference/`。首页看斜放卡包、封口和紧凑导航，档案看像素半身像与纸边，市场看彩色小卡包如何露出分类。V0.1 保留这三处体验，用米白刊头、赛场轮廓、原创奖杯包装和战队主题卡片建立自己的版式。

## 开卡衔接

2026-12-08 在 Chromium 390 像素竖屏实际打开社区版卡包，并再次读取同版本的 `src/game.js`。`moveGrip` 把拖动更新交给下一帧，`springBack` 从当前裂口回收，`animateTear` 从当前进度继续撕开。赛场卡册独立用 Pointer Events 和 CSS 实现相同的交互顺序，同时让出卡和待翻卡共用一个位置和尺寸。授权依据和直接复用范围见上文。[社区版具体源码](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game.js#L4976-L5110)
