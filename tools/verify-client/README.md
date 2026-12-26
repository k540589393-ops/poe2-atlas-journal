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

## 来源与许可

复用 [pathofexile-dat 16.1.1](https://www.npmjs.com/package/pathofexile-dat/v/16.1.1) 和 [pathofexile-dat-schema 8.0.0](https://www.npmjs.com/package/pathofexile-dat-schema/v/8.0.0)（MIT），表结构来自 [dat-schema](https://github.com/poe-tool-dev/dat-schema)（MIT）。本机解压依赖 [ooz-wasm 2.0.0](https://github.com/SnosMe/ooz-wasm)（GPL-3.0-or-later）。依赖单独安装，游戏数据权利归原权利人。
