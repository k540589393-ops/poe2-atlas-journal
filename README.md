# 矿泉水的《流放之路异界手记》

一个给《流放之路 2》国服玩家用的本机网页工具。导入 WeGame 构筑，查看缺口、试算换装、打开带筛选条件的国服市集。也可以让 AI 根据你的卡点和预算列出接下来最值得做的三件事。

**[下载 Windows 版](https://github.com/k540589393-ops/poe2-atlas-journal/releases/latest/download/poe2-atlas-journal-windows.zip)**　·　[发行说明](https://github.com/k540589393-ops/poe2-atlas-journal/releases/latest)　·　[反馈问题](https://github.com/k540589393-ops/poe2-atlas-journal/issues)

![内置驱炎使示例的角色总览，右侧显示电抗和智慧的缺口](docs/overview.jpg)

## 先用一分钟试一枚戒指

下载并解压，直接用浏览器打开 `index.html`，点 **试试 66 级驱炎使示例**。这一步不需要登录，也不用安装 Node.js。

1. 左戒有 29% 电抗和 24% 冰抗。人物电抗 46%，摘掉它只剩 17%。
2. 打开「市集」。想达到 75%，新戒指需要 58% 电抗。同时要补回 24% 冰抗。示例还需要 13 点智慧来够到 16 级灵体的属性要求。
3. 把下面的候选装备粘到「候选装备对比」。电抗和冰抗都达标了，智慧从 103 增加到 113，仍差 3 点。

```text
物品类别: 戒指
冰霜抗性 +24%
闪电抗性 +58%
+10 智慧
```

![市集筛选示例](docs/market.jpg)

## 使用自己的角色

1. 安装 [Node.js 22 或更高版本](https://nodejs.org/zh-cn)，把压缩包解压到可写文件夹。
2. 双击 `启动异界手记.cmd`，使用时保持窗口打开。也可以在项目目录运行 `node server.cjs`，打开 [本机网页](http://127.0.0.1:18643/)。
3. 从 WeGame 复制自己的角色构筑分享链接，粘贴后点「添加并同步」。以后用「＋ 构筑」切换角色。
4. 在「AI 顾问」选择主技能、阶段、卡点和单件预算。可以直接去「市集」「技能搭配」看本地建议，也可以按下方说明启用 AI。

网页在前台时每 15 秒检查一次当前角色，也能点「立即同步」。分享源可能有延迟。读取失败时保留上次记录，数据发生变化后才新增成长记录。

## 可以用它做什么

| 想解决的问题 | 去哪里 |
| --- | --- |
| 卖掉旧装备会损失哪些属性 | 装备配置里看词缀，在市集里粘贴对比。筛选条件已经考虑卸下旧件的损失 |
| 先补属性还是升技能 | 角色总览里点「看依据」。通用规则检查抗性与目标，混沌狂热者另有灵体等级和辅助检查 |
| 总在首领战倒下 | AI 顾问会按当前信息给出优先行动、验证办法和追问。覆盖装备、技能、天赋升华、生存、异界和赛季 |
| 不知道下一张图往哪走 | 异界路线按任务名查 14 个步骤。赛季教学有 7 节，含阵营对照、派遣和重铸材料速查 |

![选择阵营查看据点建设建议](docs/season.jpg)

市集按钮只生成国服搜索链接。实际在售、需求和价格请到市集核对，交易由玩家确认。抗性溢出、条件效果、天赋节点、实际召唤数量和任务进度可能无法从分享资料得知。换装试算是估值，路线和学习进度需要手动标记。当前教学对应国服 1.0「瓦尔克拉斯征服者」。

## 可选的 AI 分析

- 默认通过本机 [Codex CLI](https://developers.openai.com/codex/cli) 运行。Windows 版需要可用的 `codex.exe`。请用自己的账号登录并运行 `codex login status` 检查状态。
- 也可在启动服务前设置环境变量 `ATLAS_AI_PROVIDER=openai`、`ATLAS_AI_MODEL` 和 `OPENAI_API_KEY`。模型须支持 [Responses API 结构化输出](https://developers.openai.com/api/docs/guides/structured-outputs)。请勿把密钥放进网页、源码或启动脚本。
- 点「生成提升计划」会把装备、技能、面板、目标、进度和回答提交给相应的模型服务，消耗个人额度或产生费用。默认不自动再分析。勾选自动再分析并提交后，角色数据有变化才会触发，至少间隔一分钟。AI 不可用时仍可使用本地规则。
- 角色名、分享链接与图标地址不进入默认分析字段。备注会发送，请不要填写隐私或密钥。AI 建议可能出错，尤其要核对不可逆的装备操作。

## 数据与项目说明

服务仅监听 `127.0.0.1`。角色分享标识、历史和分析缓存保存在 `profiles/`，问卷、分析结果与学习进度保存在浏览器本机存储。分享给朋友时请发送原始压缩包或仓库链接。反馈问题时请遮盖角色名、分享码和登录信息。

运行 `node --test test/journal.test.cjs` 可离线测试示例与输入筛选。`node update-gems.cjs` 从固定的 [PoB Community v0.25.0](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/v0.25.0/src/Data) 数据生成宝石摘要，见 [来源声明](POB-NOTICE.txt)。装备比较和交易筛选参考 [PoBR](https://github.com/ackness/pobr) 与 [Exiled Exchange 2](https://github.com/kvan7/Exiled-Exchange-2)。本项目不执行完整 PoB 模拟。

非官方玩家项目，与游戏开发商、发行商及 WeGame 无隶属关系。游戏数据、交易接口和赛季规则可能随版本变化。赛季章节附有资料链接，包括 [1.0 版本说明](https://pathofexile2.com/news/683) 和 [流亡 2 编年史](https://poe2db.tw/cn/Conquerors_of_Wraeclast_league)。

