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

标准构建使用原创编辑插画和原创战队徽记。改版的本地试玩按选手 ID 读取 KPL2K 现有的 128 × 108 大头照，以 `tools/generate_photo_portraits.py` 统一取景、分离背景、平滑色块并做前景限制色板。15 个来源照片生成 20 张赛季卡头像，照片路径和哈希保存在本地 `local-portraits/manifest.json`。原图队服的拍摄时期未逐张确认，图中服装做了卡面主题色处理。这里采用本地试玩素材范围，公开发布及再分发的权利另行核实。
