# 数据、素材和代码来源

| 内容 | 来源与范围 |
| --- | --- |
| 人物、赛季、出场分路与局数 | KPL2K 的 `players.json`、`seasons.json` 和 `player_season_stats.json`。导入需匹配唯一的选手 ID、赛季和战队。实际输入哈希见 [DATA_MANIFEST.json](DATA_MANIFEST.json) |
| 战队历史名称 | KPL2K 的 `franchises.json`，按卡牌赛季设置主题期别。TS、2019 AG、2023 春 LGD 和 2020 春 DYG 保留当时用名 |
| 冠军 | KPL2K 的 `data/curated/championships.json`，采用冠军总决赛五人首发口径，并显式连接旧赛季 ID |
| FMVP、赛季故事 | 5 张卡通过赛事报道或政府报道核对。链接在 [selection.json](../tools/selection.json) 及卡牌详情，分别覆盖 Fly、清融、暖阳、小胖、老帅 |
| 赛季使用英雄 | KPL2K 的 `player_attribution.json`，只取唯一匹配记录中最多 6 个英雄。保留该表顺序，未按使用率排名。没有唯一匹配时留空 |
| 人物 PNG 与徽记 | `tools/portraits.json` 手工设定造型参数，`tools/generate_pixel_avatars.py` 绘制透明人物、战队色收藏徽记和卡包像素图形 |
| 声音及界面 | 自制 CSS、系统字体与本机 Web Audio。无外部字体、音频或图像请求 |
| 连抽工具 | [上游研究](../UPSTREAM_RESEARCH.md) 记录社区代码来源，[MIT 许可证](../licenses/eric-thy-MIT.txt) 随站点分发 |

首刊使用原创编辑插画表现公开选手形象。工作区已有官方头像、队徽缓存，本次检索未找到覆盖肖像改绘、重新打包及用户分享的使用许可。头像是风格化试稿，仍需人工核对相似度。战队徽记是赛场卡册的原创图标，官方标志可在权利确认后按时期替换。后续公开上线还需按实际发布范围核实人物肖像与标识的使用条件。
