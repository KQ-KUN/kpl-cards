# V1.0 像素选手素材库

[素材总览](review/overview.png)展示已登记进素材库的新稿。[素材索引](sprites.json)记录选手 ID、赛季、战队、照片来源、队服参考、改绘发布授权记录、素材路径、像素裁切范围、文件校验值与审核状态。原版 20 张可在 [在用插画索引](../data/art.json) 查阅。

## 人员和版本

- [全选手生产清单](production-queue.csv)按稳定身份 ID 各列一行，标出优先着手的版本以及照片、队伍、队服或画面还缺的资料。
- [赛季版本表](versions.csv)以 `选手 ID–赛季 ID–战队 ID` 为键。战队名称来自当季名单、赛季更名记录或人工补证。`candidateTeamRaw` 保存原候选表的取值，供查找历史归属差异。
- [首发候选](candidates.csv)及[冠军与 FMVP 名单](champions.csv)用于排产。冠军首发和 FMVP 分别查看 `rosterEvidence` 与 `fmvpSource`。
- [生产统计](inventory.json)包含 KPL2K 数据版本、输入文件校验值、覆盖人数、各阶段计数及已排批次。登记名单口径为 KPL2K 保存的 2026 年度总决赛快照。

`has_sprite` 表示库里可查到该选手至少一个赛季的头像，具体版本和 `review` 才表示能否定稿。`ready_for_board` 已匹配照片和当季队服来源，`in_batch` 为正在制作，`needs_art_review` 涉及可具体复核的外形问题。`needs_identity_review` 表示缓存照片的来源 ID 对应另一个登记身份。队服按当期定妆照和[赛事资料](../tools/v10-avatar-batches.json)校对。原照片和编号参考板存放于本地忽略目录 `local-portraits/`。

## 批次制作

1. 在 [批次配置](../tools/v10-avatar-batches.json)登记每个角色的选手、赛季、战队及队服出处。一个批次包含四至六人。多个赛季共用相同队服并经确认时，沿用已有稿。修改战队、具有标志性的造型变化或队服更换时，新建版本。
2. 从 `kpl-cards` 根目录运行 `python tools/build_v10_avatar_inventory.py <KPL2K路径> --boards local-portraits/v10 --batch b34 --use-period-photos`。用 `--batch` 选择当前批次，允许重复指定。`--use-period-photos` 优先使用 KPL2K 经选手、赛季和战队匹配的官方定妆照，缓存于该批次并记录实际来源。未匹配或无法访问时，脚本使用 KPL2K 本地身份照片，队服仍按当期资料绘制。A 图使用 `assets/sprites-v02/fly-10001.png`，画风对照使用 [首组原稿](review/b01.png)。
3. 在 ImageGen 按 B 图编号绘制透明角色表。每人完整短手短腿，轻微俯视，左上暖光，深棕灰局部描边，保持原稿的头身比例和脸部色块。两只小眼睛分开绘制，眼间和眼下用连续肤色表现，脸中央不画深色鼻点。保留辨识身份所需的刘海、细镜框、脸型和体态。队服由编号指定，人物四周及栏间保留透明空间，脚底对齐。每人有效高 32 像素，最终 36×36 透明画布。
4. 实际生成的透明图保存到对应批次目录。例 `python tools/normalize_avatar_sheets.py local-portraits/v10/b06 --v10-batch b06 --sheet local-portraits/v10/b06/sheet.png`。脚本根据透明栏切图，用最近邻缩放，生成 `overview.png` 与 `qa.json`。先看原尺寸，再放大核对身份和队服。人工问题写入配置的 `reviewHolds`。确认可供审阅后以 `--publish-review-drafts requested` 登记；脚本跳过返工项，并保留已登记文件。
5. 重新跑选手清单生成器。使用 `python tools/normalize_avatar_sheets.py local-portraits/v10 --overview avatar-library/review/overview.png` 重建总览并逐张核对哈希及透明度。现有游戏主题可直接抽检，运行 `node tools/preview-v10-avatars.mjs`。该脚本需要 Playwright Chromium 或使用 `CARDS_PLAYWRIGHT`、`CARDS_CHROMIUM` 指向已安装运行时，截图和高清导出默认写入本地 `local-portraits/v10/browser/`。

对 KPL2K 缺照的选手，可在 `curatedPortraits` 登记经过姓名核对的俱乐部或赛事来源，将裁好的照片存入 `local-portraits/v10/portraits/<选手-赛季-战队键>.png`。用 `published_season_reference` 标识当期照片，用 `published_identity_reference` 标识仅用于还原人物的跨赛季照片。后者的队服仍需查当期定妆照。

## 卡面抽检

Edge 在 390×844 视口抽检 4 张新稿，实际人物高度约为插画区域的 27.7%。8 次 PNG 导出均通过尺寸校验，浏览器报告未记录资源或脚本错误。抽样使用已有战队主题。可用 `CARDS_AVATAR_BATCH` 指定批次，缺出场统计的预览标为 `—`。

[浏览器报告](review/browser/report.json) · [叶凡卡面](review/browser/1-card.png) · [单卡 PNG](review/browser/1-share.png) · [高清海报](review/browser/1-poster.png)

本轮另用 390×844 视口抽检月月、小团、钎城和不弃，4 张卡面均加载成功，8 张分享图通过尺寸校验。[年总批次](review/browser/b44-report.json) · [XQ 批次](review/browser/b47-report.json) · [RW侠批次](review/browser/b49-report.json) · [不弃卡面](review/browser/b49-card.png)
