# 上游项目复用记录

每项新能力优先寻找成熟实现。记录所用版本、许可证、适配原因和测试结果。优先通过现成接口接入。已有工具能算出的数值，由工具提供给 AI。

## 航海炸坟助手 v1.4.1

- 独立的 Windows x64 程序。使用系统自带的 .NET Framework 4.8、WPF 和 Windows.Media.Ocr，不分发运行时或语言包。中文识别依赖本机 OCR 支持。
- 船位和流言参考 [PoE2DB 岛屿流言](https://poe2db.tw/cn/Island_Rumours)。[符文组合](https://poe2db.tw/cn/Runeshape_Combinations)提供名称、等级和顺序，v1.4.1 的 `Runes.txt` 保留 324 条组合，价格由玩家填写。开发时可手动运行 `Update-Runes.ps1` 后重新编译。
- [Mobalytics 探险攻略](https://mobalytics.gg/poe-2/profile/lolcohol/guides/grand-expeditions-and-logbooks)的图例用于校准局部颜色对比度。[探险连线示例](https://epoe.io/guides/expedition-chain)和[路线绘制工具](https://poe2lens.com/path_drawer.html)用于对比交互方式。为适配国服居中地图、遮挡时的保守起点和本机画面位移，自行实现图标判别、连线和估算区域。未打包攻略原图、游戏素材包或上述网站的代码。引用不代表上游提供许可或背书。
- 在 Windows 上从源码构建，运行 [助手测试](../voyage-helper/README.md#从源码构建)。用合成图像、模拟日志和固定几何样例检查识别、跟随、炸药余量和落点范围。这些测试不能说明所有分辨率和岛屿的实机识别率。连续跟随默认关闭，使用前请阅读 [GGG 第三方工具说明](https://www.pathofexile.com/developer/docs)。

## 已采用

| 用途 | 来源 | 复用方式与边界 |
| --- | --- | --- |
| 市集类别、武器秒伤、交易查询和词缀合并 | [Exiled Exchange 2 · dc2a099b](https://github.com/Kvan7/Exiled-Exchange-2/blob/dc2a099b925dd3812540d1cf4188a3da0a8f68ea/renderer/src/web/price-check/trade/pathofexile-trade.ts) · [MIT 声明](../EE2-NOTICE.txt) | 生成器从锁定版本读取武器类别与秒伤条件，按国服名称、装备字段及词缀 ID 生成项目数据。浏览器扩展适配腾讯登录页和国服三币种查询。 |
| 物品文本复制 | [poe-trade2text · 6a056199](https://github.com/intGus/poe-trade2text/tree/6a056199da7aba7bf85b55e020bf83acf6dac7e3) · [MIT 声明](../trade-export/LICENSE.txt) | 保留手动复制辅助功能，自动联查使用官方返回的物品结构。 |
| 宝石与天赋资料 | [Path of Building Community · v0.25.0](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/v0.25.0/src/Data) · [许可说明](../POB-NOTICE.txt) | 当前复用宝石与天赋资料。导入 WeGame 数据、中文名称和国服版本匹配由手记处理。独立 PoB2 计算入口见下文。 |

### 国服验证

在项目目录运行 `node tools/sync-trade-fields.cjs --check`。脚本只读取上游源码文本和国服[筛选目录](https://poe.game.qq.com/api/trade2/data/filters)、[词缀目录](https://poe.game.qq.com/api/trade2/data/stats)，无需登录或发送角色资料。直接读取 GitHub 源码失败时使用已安装的 GitHub CLI。若发现变动，核对匹配关系后使用 `--write` 重新生成并查看差异。目录对应关系无法确认时停止生成。玩家运行手记时无需执行此脚本。

2026-12-15 验证了 17 类主武器的分类标识、3 种武器秒伤字段和 4 条输出词缀。目录中存在该字段，仍需通过国服实际在售物品核对该类物品能否出现该词缀。多件换装的锁定部位、技能需求、预算和二次缺货检查针对玩家的整套组合，单件查价工具无法代替这些验证。

### 动态报价与复核

单件报价与整套复核共用现有扩展和国服搜索、取回挂单的接口。单件查价工具没有覆盖整套的独立币种预算、装备需求和替代组合，手记只补充这些校验。每次刷新都查询当前数据，不缓存库存结论。国服网页样本与模拟扩展响应的验证范围见[验收记录](../ROADMAP.md#验收记录)。

扩展 1.2.0 复用 EE2 固定版 TradePropType 中物理、元素、混沌和攻速的编号及 FetchResultExtended 的 dps、pdps、edps 字段。生成器核对这些定义。上游[武器计算](https://github.com/Kvan7/Exiled-Exchange-2/blob/dc2a099b925dd3812540d1cf4188a3da0a8f68ea/renderer/src/web/price-check/filters/pseudo/item-property.ts)提供 20% 品质下的物理伤害参照。手记按当前装备的各段伤害平均值乘面板攻速，保留官网字段单独对照。缺少相应范围或攻速时不外推。无法据此认定国服一定采用满品质口径。

扩展通过浏览器 Web Crypto SHA-256 比较两次读取的装备名称、底材、属性、需求、词缀和插槽等字段。摘要不送给模型。它只检测这些字段是否变化，不能锁定库存或保证交易。第一批 8 个编号均无有效报价时，同一搜索最多再读取 8 个编号。登录失败、限流或格式异常时停止，不能将它们解释为缺货。

## 可选引擎与候选项目

| 用途 | 候选 | 当前取舍 |
| --- | --- | --- |
| v1.6 计算引擎 | [PoB2 HeadlessWrapper · 3d6df1a6](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/HeadlessWrapper.lua) · [许可](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/LICENSE.md) | 通过 [安装器](../tools/setup-pob.cjs) 获取 v0.26.0，校验源包并保留许可和运行库。复用 XML 导入、1_0 天赋树、清图和首领的伤害及防御计算。未打包上游二进制，国服词缀和 WeGame 自动转换待验。 |
| v1.6 至 v1.8 计算服务与优化 | [FabricioCasali/path-of-building-2-mcp · 3432c48c](https://github.com/FabricioCasali/path-of-building-2-mcp/tree/3432c48c65cbd9351207c18a7d4d674da6478882) · [MIT](https://github.com/FabricioCasali/path-of-building-2-mcp/blob/3432c48c65cbd9351207c18a7d4d674da6478882/LICENSE) | 安装时读取上游 MIT 许可与 Lua 驱动，保留原件。复用 import_build、calc_stats、get_defenses 和 set_gem。原接口没有同一构筑的双场景对比，在其主循环前加入本项目的 compare.lua。Windows 不依赖 Docker，使用 PoB2 随附的 LuaJIT 与自编译的最小宿主。试算范围与误差见[使用说明](POB.md)。 |
| 候选 MCP 接口 | [zgrummons/pob2-mcp · 6442b0b3](https://github.com/zgrummons/pob2-mcp/tree/6442b0b3b5a5d7a30c9a26934d01e30b30a9a8ec) · [GPL-3.0](https://github.com/zgrummons/pob2-mcp/blob/6442b0b3b5a5d7a30c9a26934d01e30b30a9a8ec/LICENSE) | 备选独立服务。需检查接口、运行依赖和分发条件，目前没有复制或打包其代码。 |

## 国服构筑转换

[Path-of-Agents/pob4agents · poe2-v0.2.9](https://github.com/Path-of-Agents/pob4agents/releases/tag/poe2-v0.2.9)（[ba17394e](https://github.com/Path-of-Agents/pob4agents/tree/ba17394e4c60ff1a72ec7310a36246505b88abc7/poe2)，GPL-3.0-only）有独立 Windows 导入命令、国服 1.0 天赋和中文词缀数据。另评估了 [poe2brain](https://github.com/lifan-builds/poe2brain/tree/eee66234f9612e633a6f2bc368f3f1afdf0e7498) 与 [WebPoB](https://github.com/zhnpeng/WebPoB/tree/b867af61e53bed8e88e904d428e1b6f6ff9fbd8c)。前者需单独 Python 环境，后者输出其内部数据结构。选用独立 CLI 的本地 JSON 导入和 XML 输出，在 Windows 下直接复用其翻译、宝石绑定、珠宝及任务映射。

[安装器](../tools/setup-converter.cjs) 校验官方发行包、同版 PoB2 游戏数据和 [PobTools-zh](https://github.com/Hsiung-Shao/PobTools-zh) v1.8.17 中文包。独立安装目录保留上游 LICENSE 和 ATTRIBUTION.md。手记 ZIP 不含这些上游程序和词典。Based on poe2brain by lifan-builds (https://github.com/lifan-builds/poe2brain)

手记负责从五项公开角色数据中提取游戏字段，去除身份信息，在临时目录调用离线导入命令。另做中文灵体通用宝石和蓝玉咒符别名适配。灵体名称不能唯一确定怪物变体，不默认选择第一条。战役选项直接由本机 PoB2 的 QuestRewards.lua 应用，未确认选择仅作为对照假设。[验收记录](../ROADMAP.md)中区分真实导入、示例与尚未验证项。

## 灵体动作与数量

沿用上文已核对许可的 PoB2 v0.26.0 和 MCP 驱动。使用固定版本的 [Spectres.lua](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Data/Spectres.lua)、CalcActiveSkill、CalcOffence 和 CalcDefence。只显示引擎有技能数据的动作，用变体及动作 ID 双重核对实际输出。复用手记已有的单来源有效输出时间计算。未引入第三方代码或新许可。

以[混沌狂热者](https://poe2db.tw/cn/Chaos_Zealot)为例，中文名可以缩小搜索范围，不能确认变体或实战技能循环。Windows x64 上验证了同名筛选、切换数量和保留冲突。当前覆盖限于一个灵体组的一个指定动作，未标定国服实伤。

## 国服市集候选转换和同时换装

沿用既有 PoB2、MCP 驱动和独立转换器。市集扩展只新增物品等级、品质、稀有度、腐化标记和词缀分组计数。复用已校验的 pob4agents2 离线命令，将候选独立翻译为 PoB2 物品文本。用于传递物品的临时职业和技能不会写入玩家构筑。服务端核对槽位、词缀数和品质后，仅把物品文本送进本机计算进程。

固定版 MCP 的 equip_item 使用旧版构造方式，实际测试会报多余参数。适配器依照 [PoB2 ItemsTab](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Classes/ItemsTab.lua) 的构造方式调用 Item、IsItemValidForSlot、AddItem、SetSelItemId 和 PopulateSlots，整套更换后再检查槽位。属性要求和伤害均由同一引擎返回。未确认真实挂单中所有装备类别的转换率。未向项目包复制上游可执行文件。

## 普通天赋验证与分步试算 · alpha.5

沿用已记录的 PoB2 v0.26.0、MCP 驱动及本地普通天赋图。使用 [PassiveSpec.lua](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Classes/PassiveSpec.lua) 的 GetEffectiveAllocationPath、GetAttributeIndexForNodeId、AllocNode 和 CountAllocNodes。网页用同一份本地图预览，计算时要求引擎的 1_0 天赋树逐点验证。固定版驱动不直接核对手记的普通点数预算或原武器专精，适配层检查每个节点只花一点、属性匹配、原有分配方式未变，并在每类改动后读取同一个引擎。无新增引擎或第三方发行文件。

在 Windows 上用合成构筑验证连通、错误顺序、点数、属性选择、跨阶段技能组一致性与伤害变化。真实 WeGame 样本用于验证共用天赋路线，装备报价和模型回复采用模拟数据。未覆盖洗点、升华、武器专精变更、限时状态及所有国服天赋变体。

## 市集多档试穿 · alpha.6

复用上述 [Exiled Exchange 2](https://github.com/Kvan7/Exiled-Exchange-2/tree/dc2a099b925dd3812540d1cf4188a3da0a8f68ea) 字段、国服扩展、pob4agents2 0.2.9、[固定版 MCP 驱动](https://github.com/FabricioCasali/path-of-building-2-mcp/tree/3432c48c65cbd9351207c18a7d4d674da6478882) 和 PoB2 v0.26.0。现有工具各自完成查价或构筑计算，没有同时管理玩家锁定件、国服三种通货的独立额度、报价有效期和选定技能的跨方案对比。本版在现有模型的第二次调用中选择组合。适配层按阶段核对约束，在本机计算接口中独立启动各套试算，验证场景基准一致后比较。没有新增引擎、抓取工具或第三方包。

测试覆盖模拟同币种价格、跨币种报价、重复挂单、过期引用和模型返回异常。Windows 用真实 CLI 与引擎核对合成构筑，再用隔离 Edge、真实 WeGame 构筑、模拟模型和模拟市集验证完整流程。尚未验证不同外部模型的方案质量和真实跨币种下架后的重选。

## 防具符文与模型联合试算 · alpha.7

沿用 PoB2 v0.26.0 的 MIT 许可组件。使用 [ItemsTab.lua](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Classes/ItemsTab.lua) 的 GetValidRunesForItem 和 [Item.lua](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Classes/Item.lua) 的 UpdateRunes、BuildAndParseRaw，在原装备上重建符文效果。防具效果和等级读取玩家安装的 [ModRunes.lua](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Data/ModRunes.lua)，文件 SHA-256 为 `fe76a92022c678e75fd1f66ebab123e4d3530e7e6149979aa4fb9779be2ad20d`。目录数据归 GGG，未打包原始数据。核对中文名称参考 [PoE2DB 防具](https://poe2db.tw/cn/Armour)、[高级行家符文](https://poe2db.tw/cn/Greater_Adept_Rune) 和 [高级坚毅符文](https://poe2db.tw/cn/Greater_Resolve_Rune)。未采纳网站显示的汇率。

上游计算器没有手记中玩家锁定件、WeGame 孔位复核和三档共用约束。新适配层使用已有的模型 API、普通天赋图、国服转换器和服务端报价票据，拒绝模型添加未知孔位或额外属性。Windows 用真实引擎确认替换扣除旧抗性，模拟接口测试模型错误、流程联动和数据隔离。未覆盖符文以外的嵌入物、所有特殊底材或国服实际消耗规则。

## 辅助宝石 · alpha.8

沿用 MIT 许可的 [PoB2 MCP 驱动](https://github.com/FabricioCasali/path-of-building-2-mcp/tree/3432c48c65cbd9351207c18a7d4d674da6478882) 的 list_compatible_supports、swap_gem 及组定位逻辑。固定 [PoB2 0.26.0 模块](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/3d6df1a6600976d50131baa5698e606f31e51db5/src/Modules) 的 CalcTools、CalcSetup 和 CalcActiveSkill 负责兼容、优先级与生效列表，代码按 MIT 许可使用。发行包不内置游戏资源。

通用候选不能证明灵体的某项动作实际受到辅助。适配层按动作复核生效列表，限制原有孔位与普通辅助，沿用手记的 PoE2DB 中英文映射和当前构筑校验。用 Windows 引擎验证普通法术与灵体单动作，检查同族冲突、耗魔、精魂和属性。国服保留、品阶可获取性和实战覆盖率仍需游戏验证。

## 组合复核、分批报价和 Windows 便携版 · alpha.9

- 继续使用固定的 PoB2 v0.26.0、pob4agents2 0.2.9 和本机 MCP 服务。模型按需选择 gem_lookup，试算共用 PoB2 接口。新增适配负责限制模型调用数，复核 WeGame 角色、预算票据、可调整位置和每套最终资源。使用 tools/check-classes.cjs 遍历安装版 1.0 天赋树的职业与升华，单法术样本仅验证转换和计算链路。
- 沿用上文 Exiled Exchange 2 的查询、取回与品质参照。共享当前面板核验，首次八件不足时最多再取八件。仅在整批可核对的物理秒伤低于当前下限时，尝试把市集起搜值提高 20%。观察数据不构成对市集内部算法的保证。
- 模型发现复用 [OpenAI Lists models](https://developers.openai.com/api/reference/resources/models/methods/list/) 的 GET /models 与 data[].id。只向选择的服务请求，不跟随重定向。兼容反代可手填。用量只记录接口明确返回的数据。
- 便携版来自 [Node.js v22.24.0 官方 Windows x64 压缩包](https://nodejs.org/dist/v22.24.0/) 和 [SHA-256 清单](https://nodejs.org/dist/v22.24.0/SHASUMS256.txt)，随包保留运行时及第三方 LICENSE。仅 Windows x64。启动器复用 Node.js net 和 HTTP，处理本机多份解压目录的端口冲突。
- 使用 [GitHub Releases API](https://docs.github.com/en/rest/releases/releases) 与 [Release assets](https://docs.github.com/en/rest/releases/assets) 公布的摘要及 Windows .NET ZipArchive。自有逻辑处理本项目文件白名单、版本目录和共用档案。应用来自 GitHub 上本项目的程序，摘要验证传输完整性，不替代发布者签名。网络失败保留原版本。

## 技能回归

复用现有 PoB2 v0.26.0 和 pob4agents2 0.2.9，未引入新依赖。上游单独运行时无法检验手记的中文技能映射、属性缺口和未覆盖伤害的显示约定。用 `node tools/check-mechanisms.cjs` 通过实际转换和试算接口验证这三项。样例和限制见[计算说明](POB.md#如何复测职业和技能)。

## 女巫触发研究

继续复用上面固定的 PoB2 v0.26.0、pob4agents2 0.2.9、MCP gem_lookup 和现有模型设置。上游返回单个技能的数值，不负责提出可证伪假设、进行双辅助独立对照、记录国服手动计时。仅从已安装版本的 Gems.lua、Skills/act_int.lua 读取指定元技能的能量参数与可触发标签，不执行 Lua 文本，不分发上游数据。只支持本地能核对的技能、固定等级及单个技能集。用 node --test test/witch-lab.test.cjs 检查跨技能转换、虚假触发 DPS 拦截、AI 选择边界和历史记录。实测方法和局限见[研究说明](WITCH.md)。

## 旋风击骑士侍从

沿用本页已列版本与许可。国服技能和装备名称参考[原攻略第三部分](https://docs.qq.com/doc/DWlVoeVNLa09UcFln)。攻略用来确定配装思路，具体增益由角色实际装备、天赋、技能连接及玩家输入决定。没有打包攻略原图、玩家档案或新增第三方程序。

### 天赋、珠宝与异界抗性

- 复用[现有国服天赋索引](PASSIVES.md)和 [GGG 1.0.0 preview · 73854d1d](https://github.com/grindinggear/poe2-skilltree-export/tree/73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18)。按武器组取已点节点，同一节点和涂油去重。未识别或过期的天赋不能证明增益存在。节点 57047 [博闻广记](https://poe2db.tw/cn/Polymathy)的全属性提高 7% 与范围珠宝已确认的力量提高，用于估计更换装备造成的属性差值。已导入的力敏智不再整体乘一次增幅。
- 复用 WeGame 分享页的 `GetJewels`、`GetTalentTree` 及本地 pob4agents2 0.2.9 导入流程。摘要只取插槽编号、中文名、底材、词缀与可核对的半径。对照 [PoB2 v0.26.0 的 1_0 天赋树](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/TreeData/1_0/tree.lua)，68 个插槽次序相同。WeGame 的 `PassiveJewel_N` 对应 Lua 的 `jewelSlots[N+1]`。按[半径表](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Modules/Data.lua)和[距离系数](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Data/Misc.lua)，小半径为 1000 × 0.84 = 840。WeGame 返回的 840 已换算完毕。
- 按 [PassiveTree.lua](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Classes/PassiveTree.lua) 的坐标与距离算法核对本地树。检查 998 个普通核心天赋，在两套坐标中至少一套距离不超过 1000 的 410 组插槽和节点中，距离差最大约 8.12。当前仅对[抗衡黑暗](https://poe2db.tw/cn/Against_the_Darkness)的已核实 840 半径和指定中文词缀计数。距边界不足 10 的点、无法定位的点不计入，缺少半径、槽位或分配证据时保留未知。真实分享已验证珠宝和范围数据的读取，游戏内最终生效数仍待核对。

### 旗帜与攻击估算

复用固定版 PoB2 的 [other.lua](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Data/Skills/other.lua) 和 [act_str.lua](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Data/Skills/act_str.lua)，核对 `SupportEnduringLegacyReservationPlayer` 及三种旗帜的基础参数。对照国服[不灭传承](https://poe2db.tw/cn/Enduring_Legacy)、[领袖英姿](https://poe2db.tw/cn/Inspiring_Leader)和[恐怖战旗](https://poe2db.tw/cn/Dread_Banner)。独立叠加、逐旗取整、侍从在场时间及保留状况均为模型条件。只有玩家确认的同组异界面板可用作实测读数。

当前 PoB2 接口对侍从主攻返回不支持，保留空 DPS。复用手记的 `dps.js` 比较同一节杖下的相对攻击指数，分开呈现本体权杖及战旗覆盖内外的变化。详见[试算方法与限制](SQUIRE-OUTPUT.md)。Windows 本机引擎验证使用合成构筑，未校准国服实战每秒伤害。

### 国服市集

沿用 Exiled Exchange 2 固定版 `dc2a099b` 的武器类别映射和手记的 `tradeQuery`。单件查询没有区分本体与侍从的穿戴者，也不负责戒指映射及整套分摊。新增模板只补充这些差异及攻略要求的组合条件。对照国服[过滤目录](https://poe.game.qq.com/api/trade2/data/filters)、[词缀目录](https://poe.game.qq.com/api/trade2/data/stats)、[物品目录](https://poe.game.qq.com/api/trade2/data/items)，覆盖有无抗性缺口和三币种，核对 35 个词缀 ID、12 种过滤字段及裂隙戒指底材。节杖使用 `rune_sockets`，避免将包含绑定孔的 `total_augment_sockets` 当成可替换孔数。仍需逐件核对实物与换孔损失。

运行 `node tools/sync-trade-fields.cjs --check` 核对通用字段。侍从模板、天赋、珠宝与攻击指数另用下列测试。目录核验和模拟返回均无法证明实时有货、价格有效或整套可购买。

```powershell
node --test test/squire-market.test.cjs test/squire-passives.test.cjs test/squire-jewels.test.cjs test/squire-output.test.cjs
```

## 以后新增记录

填写需求、候选项目及固定版本、许可证、选用方式、国服与 Windows 适配范围、实测方法、尚未覆盖的情况。若自研，注明上游无法满足的具体条件及所需最小实现。

## 国服客户端静态校验 · 1.6.0-alpha.11

REA 7.2.0 的静态清单工具未识别国服 Bundles2 索引。因此使用 [poe-dat-viewer](https://github.com/SnosMe/poe-dat-viewer) 的 pathofexile-dat 16.1.1 与 pathofexile-dat-schema 8.0.0（MIT），配合本机单独安装的 ooz-wasm 2.0.0（GPL-3.0-or-later）。[离线工具与锁定版本](../tools/verify-client/README.md)对表定义摘要和行宽做检查。未将游戏文件、原表或解压依赖打入分发包。

已对照国服 1.0 系列的 PassiveSkills、Stats、ActiveSkills、GrantedEffectStatSets 和 GrantedEffectStatSetsPerLevel。校验 34 个剧情标记与分支、三旗、不灭传承、三种净化、旋风击基础倍率、召唤侍从基础属性。另在开发机上对照 PoB2 v0.26.0 的 act_int.lua，1 至 40 级旋风击倍率一致。国服未命名列为 1500，按 PoB2 额外攻击时间 1.5 秒建模，不能只凭未命名列推定语义。静态数据不能证明服务器取整、叠加次序、实际命中次数或总伤害。后续更新应在本地重跑校验。

## 整套验证与国服侍从 · 1.6.0-alpha.12

沿用上节固定的客户端数据读取工具和已有的 PoB2、Exiled Exchange 2 适配。新增核验依据为国服技能描述、隐式标记及普通品质表，见[复核步骤](../tools/verify-client/README.md)。国服客户端文件保留在本机。REA 没有提供可执行的游戏环境或服务器战斗逻辑。

同时评估 [poe2-forge 固定快照](https://github.com/cboyd421-max/poe2-forge/tree/bb3c1ee36116a672f1e59f44c53bfb49cdf5633b)。该版本的装备预览没有覆盖国服多币种预算、完整多部位试穿与武器组校验。仓库 API 未标明许可，未引入代码。沿用手记的 `trade-live.verify` 和市集面板核验。`kit-lab.cjs` 负责分批枚举、多阶段快照校验与首个失败原因统计。`kit-frontier.cjs` 在预算和攻防等不同量纲中取有限个代表，不使用跨币种加权总分。

回归入口为 `node --test test/kit*.test.cjs test/squire*.test.cjs test/stock*.test.cjs test/mcp.test.cjs`。合成数据验证预算、模型返回编号、回退、重放、抗性、站位和多件联查。线上货源、实际卖家行为、站位分布与侍从总伤需要分别验证。

## 侍从战斗回放与需求等级 · 1.6.0-alpha.13

沿用已审查的 [PoB2 v0.26.0](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/3d6df1a6600976d50131baa5698e606f31e51db5)。`CalcTools.lua` 用于辨别普通品质与额外品质，`CalcPerform.lua`、`SkillsTab.lua` 和物品需求用于核验引擎的 `requirementsTable`。查阅了 [v0.28.0 源码版本](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/e149e23ace8f0af29a50b385d0703c28b3b74701) 和 [风雷钟触发问题 #2123](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/issues/2123)。未升级或宣称已验证新版运行结果。已固定的引擎无法从 WeGame 档案复现侍从 AI 的逐次敲钟与命中。

使用既有 [国服离线校验](../tools/verify-client/README.md) 对照客户端 1.0 静态表，复核 [普通品质与额外品质](https://poe2db.tw/us/Version_1.0.0)、[奇术深造](https://poe2db.tw/cn/Advanced_Thaumaturgy)、[风雷钟](https://poe2db.tw/cn/Tempest_Bell)、[连击](https://poe2db.tw/us/Combo)、[圣焰羁绊](https://poe2db.tw/us/Holyflame_Link) 和 [侍从属性变更](https://poe2db.tw/us/Version_1.0.1)。网页用于交叉核对，插件与客户端文件不随手记发布。未获得服务器结算代码。

`bell-replay.cjs` 只补足按事件顺序处理连击、冷却、并存与命中判定，沿用 `dps.js` 汇总已有最终均伤。`squire-combat.cjs` 将技能和条件比较提供给网页及 MCP。未知的耐久扣除方式保留两个分支。运行 `node --test test/bell-data.test.cjs test/bell-replay.test.cjs test/pob-levels.test.cjs` 可复核静态值、合成事件、模型输入裁剪与实际引擎的等级要求。未模拟寻路和服务器帧，不将实验记录当作自动采集数据。

## 侍从换杖与交易快照 · alpha.14

复用 [PoB2 0.26.0 的 CalcOffence](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Modules/CalcOffence.lua) 和 [CalcSetup](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Modules/CalcSetup.lua) 的分类与额外伤害处理思路。通过[本机静态核验](../tools/verify-client/README.md)补充国服 1.0 侍从等级、武器限制和技能词缀分组。固定版引擎未能从 WeGame 档案还原侍从的独立装备和攻击行为。手记沿用原有攻击指数、等级表与战斗回放，补充节杖面板与已知点伤对照。未复制客户端资源或服务器代码。

沿用 [Exiled Exchange 2 dc2a099b](https://github.com/Kvan7/Exiled-Exchange-2/tree/dc2a099b925dd3812540d1cf4188a3da0a8f68ea) 的查询适配与 [国服词缀目录](https://poe.game.qq.com/api/trade2/data/stats)，复用本项目的武器面板解析、国服扩展和挂单指纹校验。新增节杖类别、国服词缀来源与孔位核对，保留已鉴定物品的分项和武器暴击率。旧扩展缺字段时保留未知。`node tools/sync-trade-fields.cjs --check` 检查映射，`node --test` 覆盖剪贴文本、合成挂单、预算和试穿。国服实查与模拟测试分列在[验收记录](../ROADMAP.md#v15-验收清单)。许可与上游署名沿用上述固定版本的记录。

## 本体与侍从联合试穿 · alpha.15

复用上述固定版 PoB2、国服静态核验和 Exiled Exchange 2 适配层。对照 [召唤侍从](https://poe2db.tw/cn/Summon_Squire)、[旋风击](https://poe2db.tw/cn/Whirling_Assault) 和 [圣焰羁绊](https://poe2db.tw/us/Holyflame_Link) 的技能说明。手记对装备来源和技能开关另做校验。既有引擎无法从国服档案复现侍从行为，也不能根据人物生命词缀净值直接确定羁绊最终火伤。沿用 `trade-live.cjs` 的可替换部位、三币限制和抗性保护，将原逐件穿戴检查提取为 `squire-sequence.cjs`。复用 `kit-frontier.cjs` 选择样本，在共同基准下重算两侧输出。没有新增运行时依赖。

[不灭传承兼容性记录](SQUIRE-SPIRIT.md)说明已安装的 [PoB2 0.26.0](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/3d6df1a6600976d50131baa5698e606f31e51db5) 在合成技能组中的精魂差异。使用 `node tools/probe-squire-spirit.cjs` 显式复测，`node --test` 仅使用模拟引擎验证探针本身。普通旗的剩余精魂不能直接作为传承内旗帜的启动证据，保留开关差值校准。原作者配置参考[旋风击骑士攻略第三部分](https://docs.qq.com/doc/DWlVoeVNLa09UcFln)已有整理。本轮未重新加载到腾讯文档正文。

## 胸甲授予、精魂与本体权杖 · alpha.16

继承上述 REA 静态包核对结果，国服 1.0 继续使用 `pathofexile-dat` 和固定表定义。[离线校验](../tools/verify-client/README.md)扩展到授予来源、基础半径、费用与保留倍率、辅助家族和普通品质，和 [不灭传承](https://poe2db.tw/cn/Enduring_Legacy)、[溃灭之阵](https://poe2db.tw/cn/The_Fallen_Formation)、[权杖底材](https://poe2db.tw/cn/Sceptres)交叉核对。REA 无法从这一批静态文件直接运行国服服务器环境。仅使用公开数据、合成输入和本机只读校验。

- 生产适配仍固定 [pob4agents2 0.2.9](../wegame-pob.cjs) 和 PoB2 v0.26.0。对已知中文转换输出，校验唯一装备、技能组、授予行、等级、已知连接、品质及开关后，才将同一件胸甲分离的战旗放回授予组。遇到歧义保留原文并提示。解析本体权杖复用项目内的国服物品分段、需求、主动技能目录、官方词缀快照、逐件穿戴与站位算法。节杖解析器处理的是攻击武器，缺少精魂面板与净化授予信息，因此新增权杖适配。
- 选取 [PoB2 v0.28.0](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/e149e23ace8f0af29a50b385d0703c28b3b74701) 的 [CalcDefence](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/e149e23ace8f0af29a50b385d0703c28b3b74701/src/Modules/CalcDefence.lua#L249-L299) 与 [技能数据](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/e149e23ace8f0af29a50b385d0703c28b3b74701/src/Data/Skills/other.lua#L26414-L26483) 作为第二组对照。遵循[上游许可与原始署名](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/e149e23ace8f0af29a50b385d0703c28b3b74701/LICENSE.md)，保留现有 POB-NOTICE.txt，不打包第二份上游源码、运行时或国服资源。使用已安装的本地驱动，跳过不兼容的旧版任务试探。该验证不等同于普通换装、任务、各职业或国服实战全面兼容。
- [校验方法和精魂样本](SQUIRE-SPIRIT.md)包括同一中文输入修正前后、开关、移除词缀、不同品质和强控。仅对上述条件显示合成参考。无法从客户端确认的开关和实战覆盖保留未知。原攻略沿用已核对的[骑士侍从第三部分](https://docs.qq.com/doc/DWlVoeVNLa09UcFln)记录，未重新读取文档内容。

## 双版本计算环境 · alpha.17

- 本次把已隔离验证的 [PoB2 v0.28.0](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases/tag/v0.28.0) 接入本机网页、HTTP 和 MCP。固定提交 `e149e23ace8f0af29a50b385d0703c28b3b74701`，沿用旧组件的宿主、MCP 驱动 `3432c48c`、转换器 pob4agents2 0.2.9 和署名。遵循[上游许可](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/e149e23ace8f0af29a50b385d0703c28b3b74701/LICENSE.md)。分发包不带游戏文件或上游计算组件。
- 安装核对固定包 SHA-256 和解包后 1,283 个源码、清单、数据文件的摘要，复用旧运行时并核验完整性。只在独立目录生成适配器，合成导出码试算通过后切换。用户可用 `node tools/setup-pob28.cjs --refresh` 离线刷新。加载失败不会调用另一版本。解包前后的摘要或文件布局变化时需要重新核查上游。
- 旧转换器使用任务输入和自定义词缀，新版读取任务天赋。适配层复用本项目的 `campaign.js` 和 `passive-core.js` 恢复已核实的任务、属性分配和分支，再由真实引擎加载并导出核对。没有引入另一套伤害公式。
- [CalcDefence](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/e149e23ace8f0af29a50b385d0703c28b3b74701/src/Modules/CalcDefence.lua#L323-L369) 提供逐技能保留与剩余精魂。[ConfigOptions](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/e149e23ace8f0af29a50b385d0703c28b3b74701/src/Modules/ConfigOptions.lua#L199-L205) 表明放旗同时设置近期使用荣耀技能。只取独立试算的抗性，不把条件引入默认伤害。[CalcSetup](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/e149e23ace8f0af29a50b385d0703c28b3b74701/src/Modules/CalcSetup.lua#L1231-L1239) 中引擎实际分配的授予节点与导出涂油文本分开核验。
- 执行 `node --test`、`node tools/check-classes.cjs --pob28` 和 `node tools/check-mechanisms.cjs --pob28`。隔离驱动回归可另将 `ATLAS_TEST_POB28` 指向固定源码目录。以上使用合成档案。另以取得授权的本机角色核对原节点、涂油、旗帜连接和不同技能开关，结果不等于游戏实测。

## 侍从攻击归属和属性核算 · alpha.18

- 固定 [PoB2 0.28.0 的 CalcPerform](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/e149e23ace8f0af29a50b385d0703c28b3b74701/src/Modules/CalcPerform.lua#L2142-L2248)，沿用前述 MIT 许可与本机安装流程。除源码清单外单独校验该文件 SHA-256 为 `75faf33943c3b76ceba93dcdb05b184d32a8750dd7d6f61b6afcd1521e025630`。安装时将上游需求计算块复制进本机驱动，保留源文件和许可。使用独立输出表分别重算辅助宝石合计、去除物品自身要求的全部宝石门槛与本体总门槛。重放全部需求无法还原原始值时放弃分算。
- [召唤侍从](https://poe2db.tw/us/Summon_Squire)列出侍从属性与镶嵌技能的关系。该说明不足以证明国服本体可忽略镶嵌技能的需求。仅对已核对的旋风击、风雷钟展示条件结果。游戏实际判定待测。
- [CalcActiveSkill](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/e149e23ace8f0af29a50b385d0703c28b3b74701/src/Modules/CalcActiveSkill.lua#L986-L1060)和现成 MCP 能读技能与武器。用 `node tools/probe-native-squire.cjs` 验证引擎实际采用的角色和装备。合成侍从攻击随本体武器变化，无法代表侍从。保留本体其他独立攻击的输出。
- 市集补查复用原国服查询器、报价复核、同币种预算检查与整套枚举。合成测试只覆盖返回内容和顺序，不证明真实库存。

国服属性词缀按本机静态说明表中 `global_skill_gems_no_attribute_requirements` 和 `global_gem_attribute_requirements_+%` 的措辞匹配。锁定提供全局豁免或改变宝石需求的旧件，同类候选也不自动推荐。合成触发组用 14 级暴击时施放和彗星，16 级彗星与高需求胸甲的引擎对照见 `test/pob-actors.test.cjs`。17 级彗星在全局豁免生效时宝石需求可从 126 降到零，不能将此低值外推到卸下豁免头盔后。未将国服游戏文件打包或发布。

## 独立技能对照与输出单位 · alpha.19

- 延用 [PoB2 0.28.0](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/e149e23ace8f0af29a50b385d0703c28b3b74701) 和既有 MIT 许可、MCP 驱动、快照清单。依据 [CalcOffence 伤害口径](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/e149e23ace8f0af29a50b385d0703c28b3b74701/src/Modules/CalcOffence.lua#L6819-L6821)，读取最终 `skillData.showAverage`，区分 `AverageDamage` 与每秒伤害。风雷钟按 [SkillsTab](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/e149e23ace8f0af29a50b385d0703c28b3b74701/src/Classes/SkillsTab.lua) 的 StatSetIndex 子元素选落钟或震波。两段都不使用引擎放置冷却推算 DPS。
- 静态基础值复用 `bell-data.cjs`、`simulation.cjs` 和[国服静态核对](../tools/verify-client/README.md)。对照 [PoB2 技能数据](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/e149e23ace8f0af29a50b385d0703c28b3b74701/src/Data/Skills/act_int.lua)、[旋风击](https://poe2db.tw/us/Whirling_Assault)、[风雷钟](https://poe2db.tw/us/Tempest_Bell) 与[召唤侍从](https://poe2db.tw/us/Summon_Squire)。三段 1 至 40 级基础倍率按 stat set 分开核对。客户端与引擎均不能证明特定侍从已经继承某条词缀。
- 运行 `node tools/probe-squire-bases.cjs` 对照 10 个合成样本。空天赋独立玩家、相同月光节杖与手套，核验武器读数、等级、攻速、命中、暴击及普通怪与首领两个场景。分别对照 18 级、18 级配 +3 攻击等级、21 级与震波品质。18 + 3 与 21 级对应输出相等。合成人物继承玩家模型的命中、暴击和等级，不能套用到侍从。与 `node tools/probe-native-squire.cjs` 的归属反例配套使用。
- 国服扩展沿用[既有 EE2 适配](#国服市集)、查询标识及只读两批抽样限制。`test/trade-quote-window.test.cjs` 用内存响应覆盖首批失效和双条件秒伤漏查，未额外调用交易账号或登录接口。

## 0.28.0 敌人模型与换杖交叉验证

固定 [PoB2 v0.28.0](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases/tag/v0.28.0) 的 e149e23a，许可和署名见 [POB-NOTICE](../POB-NOTICE.txt)。继承[国服静态校验](../tools/verify-client/README.md)得到的技能倍率和授予来源。PoB 本体试穿和独立侍从换杖仍分开计算。

- 0.28 驱动从主场景的敌方 ModDB 读取有来源的配置。按 [ConfigOptions](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/e149e23ace8f0af29a50b385d0703c28b3b74701/src/Modules/ConfigOptions.lua#L1996) 和 [CalcOffence](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/e149e23ace8f0af29a50b385d0703c28b3b74701/src/Modules/CalcOffence.lua#L845-L858) 核对通用抗性。非暴击的本体命中倍率直接读取该引擎的结果，不从面板反推。隔离测试见 `test/pob-enemies.test.cjs`。
- 侍从无法在本体试穿中可靠复现。`squire-targets.cjs` 仅接入对手预设和普通武器击中的减伤，复用 [Misc.lua](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/e149e23ace8f0af29a50b385d0703c28b3b74701/src/Data/Misc.lua#L12) 的等级护甲表、[CalcDefence](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/e149e23ace8f0af29a50b385d0703c28b3b74701/src/Modules/CalcDefence.lua#L57-L65) 和 [CalcOffence 物减](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/e149e23ace8f0af29a50b385d0703c28b3b74701/src/Modules/CalcOffence.lua#L4591-L4608)。未模拟负护甲、抗性反转、暴击与其他攻击增幅叠加。预设为明确建模假设，驱动回读时则保留无来源字段的缺失状态。
- `node tools/probe-squire-enemies.cjs` 在隔离副本核对 1 至 85 级共 170 组预设、20 个普通命中和 11 个独立对照。探针先分开计算普通和暴击再加权，对照上游独立玩家模型，再核对适配层的普通命中。该探针使用合成角色，不能证明玩家和侍从共享属性。
- 市集延用原有 EE2 适配和官方查询批次。1.5.2 扩展只为抽查过但未确认的挂单补充编号。跨槽位重复返回按编号、价格、币种、指纹去重并作废过时记录。`test/trade-quote-window.test.cjs` 通过合成网络回放检查，不新增第三方依赖。实际自然下架与临时改价尚待国服验证。

## 侍从命中与本体试穿的证据

继续使用 [PoB2 v0.28.0](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/e149e23ace8f0af29a50b385d0703c28b3b74701)，MIT 许可见 [POB-NOTICE](../POB-NOTICE.txt)。[准确值和距离](https://poe2db.tw/us/Accuracy)、[暴击](https://poe2db.tw/us/Critical_Hits)、[战旗](https://poe2db.tw/us/War_Banner)、[召唤侍从](https://poe2db.tw/us/Summon_Squire)和[普通版手套](https://poe2db.tw/us/Maligaros_Virtuosity)用于校对术语。PoB 本体与侍从模型不能互相移植面板。

- 普通攻击使用 [CalcDefence](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/e149e23ace8f0af29a50b385d0703c28b3b74701/src/Modules/CalcDefence.lua#L33-L39) 的命中公式，[CalcOffence](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/e149e23ace8f0af29a50b385d0703c28b3b74701/src/Modules/CalcOffence.lua#L4158-L4203) 的暴击确认和[均伤](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/e149e23ace8f0af29a50b385d0703c28b3b74701/src/Modules/CalcOffence.lua#L4930-L4943)顺序。固定版主服务没有可验证的侍从攻击者，故独立适配该部分并用二分法反查整数门槛。`tools/probe-squire-enemies.cjs` 在原 170 个等级预设、31 个合成对照之外，新增 15 个攻击距离、低命中与不可闪避对照。旋风击、落钟、震波的独立玩家样本在 2、5.5、9 米显示 100%、93%、43%。此结果不能证明侍从距离规则或多段独立掷骰。
- 本体从驱动回读实际参与的主副手。参考 [CalcOffence 攻击判定](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/e149e23ace8f0af29a50b385d0703c28b3b74701/src/Modules/CalcOffence.lua#L2961-L3062) 和 [CalcTriggers](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/e149e23ace8f0af29a50b385d0703c28b3b74701/src/Modules/CalcTriggers.lua#L272-L279)。`test/pob-hits.test.cjs` 用单持、双持、幸运、法术、触发与召唤试验，拦截不明归属的命中和伤害。
- 配装验证复用 [CalcPerform](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/e149e23ace8f0af29a50b385d0703c28b3b74701/src/Modules/CalcPerform.lua) 的属性合计语义和已有天赋、涂油、珠宝、卡兰德映射核验。为避免给已取整的分享值二次加成，只对平值净差取保守增幅。`test/trade-attributes.test.cjs` 的八组样本覆盖需求边界、先后顺序、属性涂油、天赋和保留装备。分享只提供一套面板时无法还原另一武器组真实属性。

## 风雷钟异常、转伤与同名授予来源

- [国服离线核对](../tools/verify-client/README.md)继续复用前述 REA 评估后的 pathofexile-dat、固定解压模块与表定义。本机只读国服包。已核对 1 至 40 级落钟、震波及普通品质，额外校验 18 和 21 级钟的异常阈值与简中关键词。参考 [Tempest Bell](https://poe2db.tw/us/Tempest_Bell)、[伤害转化](https://poe2db.tw/us/Damage_Conversion)和[额外获得](https://poe2db.tw/Damage_Gained_as_extra_X)。国服原表、客户端、服务器与私人记录均不随包发布。
- [PoB2 v0.28.0 CalcOffence](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/e149e23ace8f0af29a50b385d0703c28b3b74701/src/Modules/CalcOffence.lua) 复用已锁定 MIT 版本和[署名](../POB-NOTICE.txt)。本体从引擎读取各手的转伤比例及普通、暴击的减伤后均值，校验每手和合并后的总值。`test/pob-damage.test.cjs` 以 10 份合成角色核对链式转换、额外获得、双持和不可用场景。缺失数据不从攻略推算。
- 单独运行 `node tools/probe-bell-effects.cjs`。同一把纯物理武器与空树玩家的 15 组合成对照分别跑普通怪与标准首领。敌人异常开关未给钟补上额外元素，品质也没有令单次玩家震波随敲击变化。增加冷却回复后，引擎的动作冷却可短于 300 毫秒，不能当作震波触发间隔。对照组的通用额外火与物转火确实给出不同的物理剩余。适配层只在侍从对照中按指定钟上异常处理，复用既有敌人、辅助与命中判定。品质层数、实际触发和额外伤害的先后按已注明假设比较，不修补 PoB 的本体输出。
- 交易延用现有 WeGame 导入与市集验证。当同名授予来自两组装备且无法识别唯一来源，保留多个候选来源用于防误拆，不能据此忽略普通技能的属性门槛。`test/trade-grant-safety.test.cjs` 为合成对照，未据此认定当前有货。

## alpha.23 · 联合试算

- 继续使用 [Path of Building Community PoE2 v0.28.0](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases/tag/v0.28.0)（MIT，`e149e23ace8f0af29a50b385d0703c28b3b74701`）和已有 0.26.0 适配层，复用本仓库的被动树、职业差异、等级数据和路径验证。用合成档案测试每档的保留、魔力和击中证据，核对国服独立侍从和玩家面板的区别。
- [poe2lab](https://github.com/JavelinSx/poe2lab/tree/9b9440a3b519091a65210a6e1b280a051029b39a)（MIT）用于比较现有构筑优化功能。尚未核实其对国服 WeGame 侍从、常驻多旗和三种通货独立预算的支持，本次未引入代码或运行依赖。
- 用 [Summon Squire](https://poe2db.tw/us/Summon_Squire)、[Whirling Assault](https://poe2db.tw/us/Whirling_Assault) 和 [Tempest Bell](https://poe2db.tw/us/Tempest_Bell) 交叉检查描述。在线资料可能随版本更新，国服数值沿用此前核对的表和引擎样本。网页资料不作为价格、实际命中次数或可用天赋点数的依据。
- 对国服骑士快照使用虚构候选验证浏览器和 HTTP 与 MCP 的同源计算。批量回放、三档和市集证据使用合成数据。未接入游戏进程，未测试线上成交。

## alpha.24 · 侍从路线、范围珠宝与补抗复验

- 固定使用 [Path of Building Community PoE2 0.28.0](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/e149e23ace8f0af29a50b385d0703c28b3b74701)（MIT），树版本 `1_0`。沿用 `passive-core.js` 的国服节点和现有职业映射。预览树与固定树有连边差异，选路排除两树不能共同确认的连接。侍从伤害、在场条件和费点规则由本地适配，按共同可用节点顺序交回引擎核验。
- [范围探针](../tools/probe-jewel-radius.cjs)在临时目录读取引擎的 `nodesInRadius`。只保留 60 个可用孔位的三圈普通、核心节点编号，共 1,741 条孔位与节点对应关系，半径 840、966、1092。各圈增量存入 `jewel-radii.json`，不靠显示坐标估距，也不导出玩家资料。安装固定版后运行 `node tools/probe-jewel-radius.cjs` 比对快照。仅维护数据时加 `--write` 重建，升级引擎须重新核对职业映射、孔位和范围词缀。
- 0.28.0 适配器新增防具孔位和抗性上限回读。旧安装运行 `node tools/setup-pob28.cjs --refresh`。复用现有符文表，在可更改的孔位中按净增抗性择优，再把补得最多的一档送回同一构筑复验。实测开旗状态、材料库存与成本无法由引擎提供。浏览器已用本机骑士核对三点路线带入侍从组、开旗模拟与分享值的偏差，以及非抗性孔保留。未取得对应的实机开关战旗成对读数。
- 国服市集沿用 EE2 字段、1.5.2 扩展与本机库存复核。撤单、换物或同号改价依赖最新查询和物品指纹。旧扩展只给检查数量时，可能受影响的旧报价需重新确认。用 `test/trade-repriced-recovery.test.cjs` 和 `test/trade-legacy-quotes.test.cjs` 回放合成挂单，检查换币、逐币上限、总价、左右戒及千分位。未测试线上库存和成交。

以下是本轮在 Windows 项目根目录执行的定向复测。范围快照一致，38 项通过，0 项跳过。固定引擎从九个骑士起点逐条核对主备路线的编号、顺序与消耗，用合成胸甲验证换孔净抗性，并经 MCP 复验空孔补抗。其余断言覆盖本地规则、交互状态和模拟报价，不代表游戏内验证。

```powershell
$env:ATLAS_TEST_POB28 = (Resolve-Path engines/pob28).Path
node tools/probe-jewel-radius.cjs
node --test --test-concurrency=2 test/squire-growth-paths.test.cjs test/squire-radius.test.cjs test/squire-pob-ui.test.cjs test/sync-skill-draft.test.cjs test/pob-rune-search.test.cjs test/pob-rune-trial.test.cjs test/trade-repriced-recovery.test.cjs test/trade-legacy-quotes.test.cjs
```
