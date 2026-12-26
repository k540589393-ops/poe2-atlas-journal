# 国服客户端离线核对

可选开发工具，需完整源码、Node.js 22 或更高版本及自己已安装的国服客户端。只读本机静态文件，不连接游戏进程，不读取玩家档案。校验阶段不联网、不写结果文件。不要将客户端数据、schema 或依赖提交进仓库。

## 首次准备

在本目录使用 PowerShell。下列准备命令需要联网。已备齐依赖和 schema 时直接跳到校验步骤。

```powershell
npm ci --ignore-scripts --no-audit --no-fund
gh release download latest --repo poe-tool-dev/dat-schema --pattern schema.min.json --output schema.min.json
```

也可以从 [dat-schema 发布页](https://github.com/poe-tool-dev/dat-schema/releases/tag/latest) 获取 `schema.min.json`。工具核对格式版本 7 和 SHA-256 `6f25e6da3117e96baa476754546331263607fbd37a42a84478ca1733282c32eb`。上游附件可能更新，摘要或行宽不符时停止，须先复核表结构。

## 离线校验

```powershell
$bundles = (Resolve-Path -LiteralPath (Read-Host '本机 Bundles2 目录')).Path
$schema = (Resolve-Path -LiteralPath ./schema.min.json).Path
node ./verify.mjs $bundles $schema
if ($LASTEXITCODE -ne 0) { throw '校验未通过' }
```

工具用合成技能组调用手记的 `squire.setup` 与 `campaign.facts`，对照客户端简中技能说明、34 个剧情奖励及分组、1–40 级不灭传承与三旗、火冰电净化、旋风击基础攻击倍率及侍从基础全属性。检查包含不灭传承 32 级跳变、净化 30 级后的增量与侍从每级 6 点全属性。结果只说明这些参数一致，无法证明玩家的任务选择、光环覆盖、叠加取整或实战 DPS。

## 侍从等级与属性

工具将 `SquireCompanionPlayer` 的效果表、普通品质表和 `squire_companion.csd` 的简中词缀逐项对照，再用合成输入检查 `squireAttributes`。三个等级概念要分开看。

- 侍从等级比角色低一级。它影响节杖的等级门槛。
- 召唤侍从技能每级加 6 点全属性，普通品质每 1% 另加 1 点全属性。18 级、20% 品质合计各 128 点。
- 镶嵌的技能石按需求类型提供属性。双属性各加 25，单属性翻倍至 50。需求数值高低、技能石等级本身不参与这个加法。辅助颜色不作为属性需求证据。工具还核对了顽强的战友对应的力量继承标记，以及过去 8 秒实际使用的不同技能每种提供 20% 伤害总增的条件。

例如在上面 128 点的基础上，合成的单敏捷技能石增加 50 敏捷，力量和智慧双属性技能石分别增加 25 力量和 25 智慧。若已确认继承本体 150 力量，已知小计为力量 303、敏捷 178、智慧 153。合成需求仅用于验证计算。具体技能石的需求、侍从独立装备和最终面板仍须另行确认。缺少属性需求或品质时，计算器标注缺项，不能把小计当作市集搜索上限。

## 侍从的节杖

穿戴和技能等级要分别核对。国服技能说明限制侍从使用非魔符近战战斗武器，不能直接使用装备赋予的技能。旋风击与风雷钟在 `ActiveSkillWeaponRequirement` 都指向 `Quarterstaff`，要求双手节杖。装备给已有技能增加等级，与装备赋予新技能是两种不同的效果。

`weaponRules` 读取一把节杖的等级和三属性需求。等级按侍从等级核对，用侍从卸下旧节杖后的独立面板核对属性，避免把旧杖或候选杖自带的属性算作穿戴前提。物品等级不参与计算。若侍从等级低于装备要求，可直接排除。缺独立面板时只列已知属性小计与缺口，暂不确认能穿。主动技能石需求仍由 `squireAttributes` 单列，未用假设提升后的等级反推新需求。

离线工具还核对了下列三项证据。

- `GemEffects` 和 `GemTags` 显示旋风击与风雷钟都有攻击、近战、敏捷和智慧标签。召唤侍从自身没有攻击与近战标签。
- `Stats` 及国服词缀说明将所有攻击与所有近战技能等级列为非局部词缀。双手精华的所有攻击技能等级 +3 与普通双手近战技能等级 +5 示例在 `Mods` 共用词缀组。筛选时分别考虑，遇到多行则先核对腐化、重复和其他来源。
- 两个等级词缀都没有勾选 `CannotGrantToMinion`。侍从技能另有 `squish_dynamic_minion_effects_levels_if_level_insufficient` 标记。表里未给出侍从装备如何影响嵌套技能和何时压低等级的计算过程。

本机 PoB2 0.26.0 的 [CalcSetup.lua](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Modules/CalcSetup.lua) 会为通常的技能按标签匹配装备等级词缀。这个通用逻辑无法单独证明侍从武器对玩家技能面板中两颗嵌套技能的传递关系。工具把输入等级与全额生效假设并列，始终返回 `verified: false`。超过 40 级只显示假设等级，倍率留空。工具无法自动识别导入等级是否已包含现装加成。若已包含，请忽略重复相加的假设一栏。

可以用同角色、同武器组、同一套技能与其他装备，对比无等级词缀的节杖和有相应词缀的节杖。两把都要满足侍从穿戴要求。记录侍从技能详情中实际等级和分项倍率。仅看到总伤害变化时，无法排除武器面板差异。

## 旋风击和风雷钟

工具将 `bell-data.cjs` 与国服的 `GrantedEffects`、`GrantedEffectStatSets`、逐级表、品质表、技能说明、`GameConstants` 和 `KeywordPopups` 对照。覆盖 1–40 级。基础攻击倍率用 `(10000 + BaseMultiplier) / 100` 表示百分比。主效果、落地冲击、震波在同一技能下依次是第 0、1、2 组。主效果本身不造成伤害，不能再算一次攻击。

| 核对项 | 基础值和适用条件 |
| --- | --- |
| 旋风击 | 18 级为 141%。国服表第 24 列仍未命名，值为 1500，命名字段 AttackTime 为 0。结合 PoB2 的 additionalAttackTime，按额外动作时间 1.5 秒建模。每次动作命中数留空。 |
| 积累连击 | 同武器用其他技能成功打击敌人，放钟要求 4 连击。连续 6 秒未获得连击会清空，切换武器也会清空。 |
| 放钟 | 放置攻速倍率 1.2，冷却 500 毫秒。1、8、16、24 级起可同时存在的钟数依次为 1、2、3、4。18 级落地为 352%，震波为 111%。 |
| 每口钟 | 持续 6 秒，基础承受 10 次击中后损毁。震波间隔至少 300 毫秒。钟上的每种元素异常可给震波附加相当于物理伤害 30% 的对应元素伤害。 |

时长相同的连击失效和钟的寿命彼此独立。校验无法证明旋风击打中了几次钟，冷却内击中是否消耗耐久，震波的品质增伤是否包括本次击中，或多口钟在场时侍从如何选择目标。未在已查技能词缀中看到有钟在场就停止积累连击的规则。不能据此保证连击或放钟的实际时序。

### 品质的两组效果

[风雷钟资料页](https://poe2db.tw/cn/Tempest_Bell)同时列出两种品质效果。普通品质读取 `Stats`，额外效果读取 `AltStats`，两者使用各自的千分值和适用组编号。对照国服节点 14429、[奇术深造](https://poe2db.tw/cn/Advanced_Thaumaturgy)、[1.0 更新记录](https://poe2db.tw/us/Version_1.0.0)及 PoB2 的 `GemlingQuality` 标记，额外效果只在明确具备该机制时计入。接口的 `alternate` 参数默认关闭。正数品质加成按 PoB2 逐项截去小数。测试 0–100 的整数输入只为覆盖计算边界，未证明这些品质都能取得。

- 风雷钟普通品质作用于第 2 组，20 品质时每次被击中使震波伤害总增 3%。奇术深造的额外效果作用于第 0 组，20 品质时可多承受 5 次击中。普通骑士不能凭品质直接按 15 次计算。
- 旋风击普通品质在 20 时使晕眩积蓄总增 30%。奇术深造在 20 品质时另使物理伤害总增 20%。两项都不能作为全部伤害的通用倍率。

### 三颗辅助与圣焰羁绊

工具核对辅助技能类型、费用倍率和常量。沃拉娜的围城使效果区域提高 35%，对孤立目标的击中伤害总增 25%。孤立要求目标周围 6 米内没有友军。元素军械 II 只让攻击的元素部分总增 25%。狂噬 II 让可受伤的召唤生物造成的伤害总增 35%，同时承受的伤害总增 30%。标签相符不能验证三颗辅助在玩家当前配置下全部生效。

[圣焰羁绊](https://poe2db.tw/cn/Holyflame_Link)按 `FloatStats` 确认最小和最大值的顺序，再读 `BaseResolvedValues`。18 级使已羁绊目标的攻击获得 43–60 附加火焰伤害，另附加相当于施放者生命上限 2% 的火焰伤害。可选可受伤的召唤生物，仍须实际连到侍从并处于有效距离内。静态说明未给具体距离。5 秒字段为宽限参数，无法据此推算羁绊持续时间。品质只修正羁绊召唤物的承伤，字段为正值，基础承伤修正为负值。二者分列，不推断最终承伤。

开发时另与本机固定版 [PoB2 0.26.0](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/3d6df1a6600976d50131baa5698e606f31e51db5) 的 `src/Data/Skills` 下 `act_int.lua`、`other.lua`、`sup_int.lua`、`sup_str.lua` 及 `src/Modules/CalcTools.lua` 交叉核对。上述离线命令仅需客户端和 schema，不执行 Lua，也不下载技能表。

## 来源与许可

复用 [pathofexile-dat 16.1.1](https://www.npmjs.com/package/pathofexile-dat/v/16.1.1) 和 [pathofexile-dat-schema 8.0.0](https://www.npmjs.com/package/pathofexile-dat-schema/v/8.0.0)（MIT），表结构来自 [dat-schema](https://github.com/poe-tool-dev/dat-schema)（MIT）。本机解压依赖 [ooz-wasm 2.0.0](https://github.com/SnosMe/ooz-wasm)（GPL-3.0-or-later）。依赖单独安装，游戏数据权利归原权利人。
