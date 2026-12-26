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

## 来源与许可

复用 [pathofexile-dat 16.1.1](https://www.npmjs.com/package/pathofexile-dat/v/16.1.1) 和 [pathofexile-dat-schema 8.0.0](https://www.npmjs.com/package/pathofexile-dat-schema/v/8.0.0)（MIT），表结构来自 [dat-schema](https://github.com/poe-tool-dev/dat-schema)（MIT）。本机解压依赖 [ooz-wasm 2.0.0](https://github.com/SnosMe/ooz-wasm)（GPL-3.0-or-later）。依赖单独安装，游戏数据权利归原权利人。
