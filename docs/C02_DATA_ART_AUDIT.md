# C02 数据与美术生产前专项审查（2026-12-15）
静态核查基线 6c07a686f1a5db6a0c484f1ca01464ca709a4247。读取完整 CSV、cards.json、audit-history.mjs、import-cards.mjs、normalize_avatar_sheets.py。未运行 Node/Python，未核实外部历史赛事证据，不改数据。本文件是 C02 的阻断问题清单，优先于批量生产。
## 实际检查
100行、42个选手ID、100个唯一 player_id/seasonId/teamId 键、20行已有卡。新候选中以 player_id/teamId 为组合，有32个组合未被旧20卡覆盖（这是最低新增人物队服版位数量的静态估计，不等于已缺失32张图片或完整素材数）。同一赛季/战队ID出现不同队名的组：
| 赛季/队ID | CSV显示名 |
|---|---|
| KCC2020W/10007 | SYG、北京JDG、上海RNG.M、佛山DRG |
| L20200003/10003 | 北京WB、济南RW侠、广州TTG |
| KCC2022S1/10006 | 南通Hero久竞、北京JDG |
例：无畏/清融 2020冬冠 teamId=10007 却显示北京JDG，旧无畏卡故事称南京Hero。2020世冠千世和诗酒同为10003，但分别显示济南RW侠、广州TTG，旧暖阳卡故事称TS。老帅 L20190004/10027 旧卡 tags=[champion,fmvp]，候选 CSV champion 为空、fmvp=false。此处只确定内部不一致，不凭印象修历史。
audit-history.mjs 的 team 文本取 names_by_season[season_id]、names_by_season[event]、row.team_name_current、current_names[0] 顺序；缺历史映射时按行回退可能引入当前队名。champion 依赖 season.champion_franchise、verified、starters 昵称。import-cards.mjs 单独检查 champion event 别名和 starters，但未在此分支校验官方阵容唯一身份及证据的一致性。核实实际原始数据后才能判定根因。
## 修复任务（C02a–C02d）
1. 冻结原 kpl2k SHA e6d65d36a03823b1be7cfd0abc206c1c676e764c 及文件hash；另在最新源做只读对照。不要直接修改上游。
2. 生成候选审核表，按 teamId/seasonId 从有来源的当季队名或经核实的历史别名唯一解析；未确认不回退到其他赛季当前队名。对每一行核对同一ID的统计队属、分路、当季称呼、赛事类别和荣誉。对同队同赛季不同名称单独报错；官方存在明确别名的统一展示名并保存别名。对老帅旧标签/新候选冲突回看赛季冠军字段、赛事别名及官方证据，记录决定；不因候选脚本自动覆盖已发行卡。
3. 保持旧卡20张 ID、serial、稀有度、存档拥有量；史实纠错写迁移说明，分清标签纠错和概率变动。扩池候选必须通过真实 ID/来源的交叉验证；禁止仅凭昵称确认冠军，赛事首发证据须可追溯。未确认卡隔离，确需替补按同分路与年份候选规则，保持初始100张为目标而非强制数字。
4. 先执行单元测试验证同一赛季/战队显示名统一、组合键唯一、20旧卡映射完整、荣誉一致、来源字段、图片引用。生成修正 CSV 的差异及原因、未确认名单。提交审查后才批量生成图片。
## C03 具体工程障碍
normalize_avatar_sheets.py 现行固定四组 avatar-sheet-order.json + 三张保留素材，export_sprites 要求 sprite keys 与全卡库 portrait stems 完全相等，并且重写 data/art.json。直接扩卡后原命令会因全集不同而失败；不要删除旧图或为了通过而改掉断言。先做增量生产模式（独立新脚本或向后兼容参数，经测试）：批次清单由已审核候选生成，使用 playerId/teamId 与经审核的时代队服 variant 键，不直接用昵称；原有 sprite 路径/映射保留；新增批次先输出 staging 并核对尺寸36×36、有效高32、透明、不贴边、宽12–32、唯一key、旧路径hash未变。只有确认全部新增卡素材可用再原子更新卡牌与 art.json；不得部分上线。背景和队服时代差异按实际资料决定，未核实不自动生成。
建议试产10卡优先选已核对的冠军阵容缺口和一位转队选手，至少3位新人物；先用复用版位验证身份连续性，再生成新人物。具体名单以修复后的审核表为准，不使用本文件异常队名作为生成提示。每批交付 reference manifest（不提交私有照片）、sprite manifest、拼版、分享图、旧卡回归结果、审核状态。素材缺失记 BLOCKED，不用占位图混入正式发行。
