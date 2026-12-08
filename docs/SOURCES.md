# 数据、素材和代码来源

| 内容 | 来源与范围 |
| --- | --- |
| 人物、赛季、出场分路与局数 | KPL2K 的 `players.json`、`seasons.json` 和 `player_season_stats.json`。导入需匹配唯一的选手 ID、赛季和战队。实际输入哈希见 [DATA_MANIFEST.json](DATA_MANIFEST.json) |
| 战队历史名称 | KPL2K 的 `franchises.json`，按卡牌赛季设置主题期别。TS、2019 AG、2023 春 LGD 和 2020 春 DYG 保留当时用名 |
| 冠军 | KPL2K 的 `data/curated/championships.json`，采用冠军总决赛五人首发口径，并显式连接旧赛季 ID |
| 荣誉与赛季故事 | 12 张卡有赛事报道或政府报道。链接见 [selection.json](../tools/selection.json) 和卡牌详情。广州 TTG 春决亚军依据来自[双 C 赛后专访](https://k.sina.cn/article_5497953930_147b41e8a001011odo.html)。冠军阵容图鉴链接至 KPL2K 已对齐的总决赛逐局来源 |
| 赛季使用英雄 | KPL2K 的 `player_attribution.json`，只取唯一匹配记录中最多 6 个英雄。保留该表顺序，未按使用率排名。没有唯一匹配时留空 |
| 人物 PNG 与徽记 | `tools/portraits.json` 与 `tools/generate_pixel_avatars.py` 生成初版角色、战队色收藏徽记和卡包像素图形。V0.2 的 20 张透明小人依据 KPL2K 选手照改绘，按 [美术规范](V02-ART.md) 统一尺寸 |
| 横幅场馆插画 | ImageGen 按已确认的像素试样绘制。卡牌、场馆图、人物透明边界及场馆来源见 [art.json](../data/art.json)。 |
| 声音及界面 | 自制 CSS、系统字体与本机 Web Audio。无外部字体、音频或图像请求 |
| 连抽工具 | [上游研究](../UPSTREAM_RESEARCH.md) 记录社区代码来源，[MIT 许可证](../licenses/eric-thy-MIT.txt) 随站点分发 |

## 场馆取材

| 场馆 | 卡牌与绘制依据 |
| --- | --- |
| 成都 AG 电竞中心 | 2024 夏一诺、大帅。西部智谷主场的曲面屏和舞台地屏。[AG 电竞集团访谈](https://k.sina.cn/article_6380259663_17c4b094f00101edea.html) |
| 南京 Hero 久竞电竞中心 | 2021 春清融、2020 冬冠无畏。以红枫科技园主场为主题。[南京市体育局](https://sports.nanjing.gov.cn/ztzl/njtyxfxcj/clxm/202307/t20230720_3967132.html) |
| 广州天河区文化艺术中心 | 2021 春九尾、钎城。以剧场改造的赛台为主题。[广州市体育局](https://tyj.gz.gov.cn/hdjl/rdhy/content/post_7946138.html) |
| 杭州电竞中心 | 2023 春 Fly。背景取材于该届总决赛场地。[北京青年报赛事报道](https://app.bjtitle.com/8816/newshow.php?did=867950049830928&mood=&newsid=6346352&typeid=3&uid=0) |
| 通用场馆 | 2023 春 Cat。杭州 LGD 的良渚光剧院主场于同年夏季启用。[杭州亚组委报道](https://www.hangzhou2022.cn/sqzc/hzsq/202306/t20230620_62806.shtml) |

场馆画面采用原创像素插画。同一张卡牌在开包、图鉴、详情和分享图中使用相同素材。`art.json` 的 `box` 依次记录 PNG 宽高和不透明像素的边界 `[左, 上, 右, 下]`，右、下为开区间。渲染按此把小人放至画幅高约 28%，并让脚底与场馆地面相接。
