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

游戏使用原创全身像素角色、赛场背景和战队徽记。KPL2K 缓存大头照用于人工观察发型、眼镜与体态，服装采用赛季所属战队的主题色。角色的像素由手工轮廓、动作、肤色和队服配置绘制。构建与分享图使用同一套小人 PNG 和赛场背景。
