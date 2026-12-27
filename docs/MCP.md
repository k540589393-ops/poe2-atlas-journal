# 在 AI 客户端使用异界手记计算器

已有支持本机 MCP 的 AI 客户端时，可以让它直接查面板、技能资料、试算伤害和生成市集链接。AI 负责追问、取舍和解释。计算器只处理本机数据，不会调用第二个模型或自动交易。

## 先试示例

安装 [Node.js 22 或以上版本](https://nodejs.org/zh-cn)。把下面的配置合并到支持 `mcpServers` 的客户端设置中，将示例路径换成解压目录下 `mcp.cjs` 的绝对路径。如果客户端找不到 `node`，可将 `command` 改为 `node.exe` 的绝对路径。保存后让客户端重新加载工具。

```json
{
  "mcpServers": {
    "atlas-journal": {
      "command": "node",
      "args": ["C:/Games/poe2-atlas-journal/mcp.cjs"]
    }
  }
}
```

在对话里试试这句。

> 用 build_context 看 demo。我的主技能是灵体：混沌狂热者，试算加两点智慧。先说卸下左戒会损失哪些抗性，再算新戒指需要多少电抗。用 trade_search 给一个每件最多 10 崇高石的搜索链接。如果条件太多，请说明放宽哪一项和代价。

示例面板电抗 46%，左戒提供 29%。卸下后只剩 17%，要达到 75% 就需要补 58%。如果带这些条件的戒指很难买，可以把一部分电抗分配给另一件装备，换下旧件的损失仍需单独计算。

## 使用自己的 BD

默认只接受 `"demo"` 或调用方提供的游戏面板。要让客户端读取已导入的一个本机档案，可以按下面操作。

1. 在网页完成一次同步。查看地址栏 `?bd=` 后的 20 位小写十六进制档案 ID，也可以查看 `profiles` 目录中对应文件的文件名，去掉 `.json`。不用打开文件。
2. 在上面配置的 `args` 数组末尾加一个字符串，例如 `"--profile=0123456789abcdefabcd"`。请替换成自己的档案 ID。旧版单档案目录有 `archive.json` 时可用 `"--profile=main"`。
3. 重新加载工具，告诉 AI 使用 `profile: "local"`。每次调用都重读这个档案的最近一次同步结果。要撤销权限，移除该参数并重启 MCP 进程。

启动参数固定一个档案，工具不提供列举或切换档案的接口。MCP 不连接游戏、WeGame 或 AI 接口。角色名、分享码、历史记录及图片地址不进入计算结果。**客户端及它使用的模型可能收到你的职业、装备、技能、已点天赋和自填内容，也可能按其配置计费。** 不要在备注、攻略或工具参数中输入账号、分享链接、密钥等信息。只向可信客户端授权。

## 八个工具

| 工具 | 输入要点 | 结果与限制 |
| --- | --- | --- |
| `build_context` | `profile` 必填，可附 `strategy`、`targets`、`answers`、`points`、`guide`、`dps`、`road`、`lesson` | 返回网页 AI 使用的计算依据。属性点和 DPS 是假设情景，不会改动角色。缺失的天赋、地图与实战信息应由 AI 询问玩家。 |
| `squire_review` | 骑士档案和可选的 `squire`、`trial` | 查看侍从属性、战旗校准、同杖攻击指数、独立换杖对照、地图承伤假设和风雷钟战斗回放。 |
| `compare_kits` | `profile`、`wallet` 和 `items`，可附同一份 `squire` | 默认枚举两件或三件组合。骑士可设 `joint=true` 同时试穿侍从节杖。返回至多 18 套与分类拦截原因。输入示例见下文。 |
| `passive_route` | 用 `query` 查关键词或 `targetId` 指定天赋。计算路径需要已同步的 `profile: "local"` 或手填职业和节点 | 返回候选及新增节点路径。候选超过一个时先选定目标。没有已点数据或同步失败时不规划加点。 |
| `gem_lookup` | `{"name":"寒霜爆","level":3}` | 在随包的国服 PoE2DB 快照中查询，返回版本、属性和来源链接。已收录机制时，facts.parts 给出每段词条，values.damagePct 是表列攻击倍率。部分技能有等级表，查不到对应行时 `values` 为 `null`。 |
| `pob_minions` | 查询 `query` 输入英文名、变体、动作或「混沌狂热者」，可选 `offset` | 从本机 PoB2 读取有动作数据的灵体，每次最多 12 个。名称不能唯一确认变体。 |
| `pob_supports` | `code`、可选 `group`、`weaponSet`、灵体 `minion`、中英文 `query` 与从零开始的 `offset` | 当前组辅助和候选，每页最多 30 项。保留原英文名供试算。 |
| `pob_compare` | 玩家提供的 PoB2 压缩 `code`，最多 8 万字符，可选技能组序号 `group`、`weaponSet` 1 或 2，灵体可传 `minion`（目录中的 `id` 与 `action` 动作编号，可加 `count`、`nextCount` 和百分数 `uptime`）。可选 `upgrade` 或填写 `life`、`fire`、`cold`、`light`、`chaos` 净变化 | 需[安装可选引擎](POB.md)。返回普通怪与标准首领的主技能 DPS、有效生命、最大承伤及限制。导出码会经过所选客户端，建议先从构筑中移除私人笔记。 |
| `compare_dps` | `mode` 为 `dps` 或 `hit`，填写 `current`，可附 `candidate` | 计算同类伤害来源的峰值和持续 DPS、变化量、变化百分比及追平原输出需要的有效时间占比。不会从装备猜出实际伤害。 |
| `trade_search` | `{"slot":"Gloves","values":{"ice":30,"es":120},"price":3,"lvl":62,"league":"瓦尔克拉斯征服者"}` | 生成国服市集网址。`price` 是单件价格上限，`currency` 可选 `exalted`、`chaos`、`divine`，默认崇高石，`lvl` 是需求等级上限。副手默认法器，可传 `kind` 指定箭袋、盾牌或轻盾。不验证库存与成交价。 |

### 让 AI 优化、设计或转型

下面是 `build_context` 的参数示例。可以让 AI 对比保留现有装备的不同转型方向，并根据可用天赋点和预算解释先后顺序。

```json
{
  "profile": "local",
  "strategy": {
    "mode": "convert", "target": "充能挥砍", "weaponSet": "1",
    "locked": ["Weapon", "Ring"], "budget": 10, "available": 4
  }
}
```

- `mode` 选 `improve` 优化当前 BD，`idea` 按想法设计，或 `convert` 根据现装找可行转型。`target` 可填写技能或需求。
- `locked` 使用现有装备的部位 ID。`budget` 是总崇高石上限，0 表示不采购。`targets.price` 是单件上限。未填预算时 AI 应先确认。
- `available` 是玩家确认的剩余天赋点数。可用 `goalNode` 指定想去的节点 ID，先用 `passive_route` 核对。

### 核对天赋路径

以演示数据为例，先调用 `passive_route` 并传入 `{"role":"Knight","query":"勇气与荣耀"}`。确认节点后，再传入下面的参数。已授权档案可以直接使用 `{"profile":"local","targetId":44605,"weaponSet":"1"}`，无需另传角色或节点。

```json
{
  "role": "Knight", "allocated": [59915], "targetId": 44605,
  "set1": [7741], "set2": [59779], "weaponSet": "1"
}
```

`weaponSet` 为 `auto` 时仅按公用节点计算，`1` 或 `2` 额外包含对应武器的专精点。节点重叠时只计算一次。手填整个 BD 时可把 `allocated`、`set1` 和 `set2` 放进 `profile.talents`。

返回的 `matches` 列出候选。`route.ok` 为真时，`route.from` 是连接起点，`route.path` 按加点顺序列出新增节点，`route.points` 是所需点数。遇到未识别或无法核实的连接，先查看 `route.reason` 和 `route.unknown`，再到游戏内复核。路径只说明连通性，取舍交给 AI 结合实际构筑判断。

### 直接提供面板

下例为 `build_context` 的参数。`res` 依次是火、冰、电、混沌抗性，`def` 依次是物理减伤、闪避和格挡。`count` 表示辅助槽数量。`points` 表示增减多少个属性节点，每个按 5 点试算。`guide` 可提供简短攻略正文，`answers` 可补充玩家的目标和卡点。

```json
{
  "profile": {
    "role": "Stormweaver", "league": "瓦尔克拉斯征服者", "level": 62,
    "life": 951, "es": 1254, "mana": 655, "spirit": 238,
    "str": 29, "dex": 61, "int": 108, "res": [66, 45, 77, 0], "def": [3, 3, 0],
    "gear": [{"slot": "Ring", "mods": ["冰霜抗性 +22%"]}],
    "skills": [{"name": "寒霜爆", "level": 13, "count": 2, "supports": []}]
  },
  "answers": {"玩法": "冰系自施法", "主技能": "寒霜爆", "目标": "低预算开图"},
  "targets": {"price": 5, "int": 116},
  "points": {"int": 2}
}
```

### 单独比较输出

下面可直接传给 `compare_dps`，也可作为 `build_context` 的 `dps` 字段并附上从 0 开始的 `skillIndex`。每秒伤害模式填单个单位的 `dps`。命中模式填平均每次命中的伤害 `hit` 和每秒实际命中次数 `rate`。两种模式都只乘一次单位数 `units` 和输出时间占比 `uptime`。下例的持续输出从 800 提升到 1000，增幅 25%。

```json
{
  "mode": "hit",
  "current": {"hit": 400, "rate": 2.5, "units": 1, "uptime": 80},
  "candidate": {"hit": 500, "rate": 2.5, "units": 1, "uptime": 80}
}
```

## 用 pob_compare 试穿装备

在原有压缩码参数之外，`equipment` 接受 1 至 3 件不同部位的装备。需安装计算引擎和国服转换器。以下仅示范参数结构，物品为合成样本。调用方需另填玩家提供的 `code`。

```json
{
  "equipment": [
    {"slot":"Ring","base":"珠玉戒指","name":"试验 戒指","ilvl":75,"rarity":2,"implicitMods":["施法速度提高 8%"],"explicitMods":["+31 智慧","闪电抗性 +35%"]},
    {"slot":"Belt","base":"生皮腰带","name":"试验 腰带","ilvl":75,"rarity":2,"implicitMods":["具有 1 个咒符栏"],"explicitMods":["+45 力量","+85 生命上限"]}
  ]
}
```

部位用 Ring、Ring2、Belt、Amulet、Boots、Helm、Gloves、BodyArmour、Weapon、Weapon2、Offhand 或 Offhand2。主副手要和武器组相符。稀有度 0 到 3 分别为普通、魔法、稀有和传奇。未填写稀有度、物品等级和品质时只按稀有、物品等级 1、品质 0 假设。固定、显式和符文词缀分别用 `implicitMods`、`explicitMods`、`runeMods`，不要把同一条重复传入多个数组。支持结构化词缀，不接收任意脚本或文件路径。

先看 `beforeGaps` 和 `gaps`，核对前后技能是否真的能用，再看各场景的 `delta`。MCP 试穿可在空槽模拟装备，不带真实价格或库存。网页的市集试穿则只替换当前已穿戴的对应槽位。

## 验算新增天赋和各项改动

`pob_compare` 支持传入 `passives`。先用 `passive_route` 核对从当前共用天赋出发的路线，再按顺序给出 1 至 30 个新增普通节点。`available` 为玩家确认的可用普通点数，范围 0 至 150。仅可选属性的节点必须指定 `attribute`，值为 `str`、`dex` 或 `int`。不要从角色等级猜点数。

下面是测试构筑的参数片段，调用时还需提供相符的 `code`。节点不适用于任意角色。

```json
{
  "passives": {
    "available": 4,
    "nodes": [{"id":56651},{"id":38143,"attribute":"dex"},{"id":43746,"attribute":"int"}]
  },
  "upgrade": true
}
```

`passives.left` 是按输入点数扣除后的余额。`steps` 依次记录启用的 `equipment`、`passives`、`runes`、`upgrade`、`supports`、`mods`、`quantity`，每一步都包含 `gaps`、`requirements`、`sheet`、`freeSpirit`、`map` 和 `boss`。各步百分比相对上一步，`delta` 相对原构筑。字段不可用时保留空值，不能按零推算。先解释中间和最终的缺口，再判断可行性。

## 调整已有防具孔位

`pob_compare` 的 `runes` 只改导出码中已有的防具，每次 1 至 6 个不同孔位。`slot` 可填 Helm、BodyArmour、Gloves、Boots 或 Offhand，副手限引擎识别的防具。`index` 从 1 开始，`from` 必须与原孔相同，空孔写 None。`to` 使用工具定义列出的 PoB2 英文名。以下片段仅适用于头盔第一孔已镶嵌冰川符文的构筑。

```json
{"runes":[{"slot":"Helm","index":1,"from":"Glacial Rune","to":"Greater Resolve Rune"}]}
```

不能与同一请求的 `equipment` 重复部位。`equipment[].runeMods` 仍表示候选物品自带的词缀，不应重复添加到净变化。MCP 独立导出码试算不读取手记中的锁定清单，客户端需要遵守玩家设置。查看 `steps` 的 `runes` 及其前一步的属性差异，再检查最后的缺口。

### 自动补抗

`pob_compare` 使用 0.28.0 新适配器时，可在完整导出码请求中合并以下片段。必填 `locked`，无锁定部位时填空数组。`maxChanges` 可选 1 至 6，默认 6。

```json
{"engineVersion":"0.28.0","autoRunes":{"locked":["BodyArmour"],"maxChanges":2}}
```

不能同时传 `runes` 或非零的 `life`、`fire`、`cold`、`light`、`chaos` 差值。用引擎在同一导出码中读到的防具孔，跳过本次试穿部位和锁定件。独立 MCP 请求由调用方列全要保留的防具，不能依赖网页档案的锁定状态。

原结果保留。`runeTrial.plans` 是逐档预估，只有最后一档会提交复验。先检查 `reason`、`warning`、`proof.ok` 和 `proof.gaps`。没有成功的 `proof` 时不要把预估值写成已验证提升。即便成功，也不代表补齐所有抗性或买得到材料。战旗条件、复验单位和实测要求见[补抗说明](POB.md#自动补抗并复验)。

## 比较辅助宝石

用 `pob_supports` 读取当前配置，灵体要提供 `minion.id` 与 `minion.action`。在 `pob_compare` 使用同一构筑、组、武器和动作。`index` 从 1 开始，包括主动宝石，取自 `current`。以下字段示例假设第二颗为精准破坏。

```json
{"supports":[{"index":2,"from":"Controlled Destruction","to":"Pierce II"}]}
```

最多替换 5 颗已有普通辅助。`from` 和 `to` 使用目录原英文名。目录只作初筛，组合仍须通过引擎核验。查看 `steps` 中 `supports` 与上一步的伤害、魔力、属性和精魂变化。若保留不符，不据此调整游戏中的召唤数量。

## 协议与验证

`node mcp.cjs` 启动后会等待客户端通过标准输入发来请求。它遵循 [MCP stdio 传输规范](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)，每行一条 UTF-8 JSON-RPC 消息，每条请求上限 96 KiB。兼容 [initialize 握手](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle) 和 [2026-07-28 版本协商](https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning) 及 [server/discover](https://modelcontextprotocol.io/specification/2026-07-28/server/discover)。[工具列表与调用](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) 使用 `tools/list` 和 `tools/call`。成功返回 `structuredContent` 及等值 JSON 文本，计算失败返回 `isError: true`。

在项目根目录运行 `node --test test/mcp.test.cjs` 可检查进程通信、参数校验、档案边界、伤害试算和市集筛选。Node.js 应用也可直接使用 `require('./mcp.cjs').callTool(name, args)`，同步返回计算结果或 `{error}`。直接调用时不开放本机档案读取。

## 旋风击骑士的本机环境

在授权档案中已导入召唤侍从并连接旋风击时，调用 `squire_review`。用同一份快照先跑现装，再传候选词缀跑一次。每次调用均从快照起算，互不改动，不会向市集下单。

以下为虚构参数。实际调用时应将 `neutral` 替换为已确认的未计旗帜总抗，或改用 `map` 传常驻旗帜生效时的实测总抗。三项均按火、冰、电排序。没有证据时省略对应字段。切换档案或武器组后重新核对。

```json
{
  "profile": "local",
  "strategy": {"weaponSet": "1"},
  "squire": {
    "neutral": [50, 45, 48],
    "environment": {"hit": 1000, "penalty": 12, "maxPenalty": 2, "recent": 1, "whirling": 20}
  },
  "trial": [{"slot":"Ring","req":"等级 74","mods":["+15 力量","召唤生物的攻击和施法速度提高 9%"]}]
}
```

- `basis.ledger` 解释现装固定来源，`tree.campaign` 标记剧情分支。已体现在面板中的词缀不再累加。
- `simulation.stages` 仅结算抗性层。`penalty` 和 `maxPenalty` 为这次场景额外减少的百分点，作用于三种元素。`hit` 为每种单元素伤害。`recent` 是最近八秒的不同技能数，范围 0 到 2。`whirling` 为旋风击试算等级，填 0 沿用原技能。
- `simulation.attack` 比较四种覆盖场景。需要提供侍从武器与手套条件，缺数据时保留空数组。`unmet` 列出已知属性需求差额。各项输入与限制见[骑士计算说明](SQUIRE-OUTPUT.md)。

## 整套试算与多次比较

`compare_kits` 接受当前流派的两个或三个部位，可混用三种币种。以下是可运行的合成样例，仅演示预算与属性校验。

```json
{
  "profile": "demo",
  "wallet": {"chaos": 2, "exalted": 4},
  "items": [
    {"slot":"Belt","currency":"chaos","price":1,"mods":["冰霜抗性 +25%","+80 生命上限"]},
    {"slot":"Belt","currency":"exalted","price":3,"mods":["冰霜抗性 +23%","闪电抗性 +15%"]},
    {"slot":"Gloves","currency":"chaos","price":2,"mods":["所有元素抗性 +15%","火焰抗性 +20%"]}
  ]
}
```

- 结果 `summary` 共两套，一套超混沌石预算。`samples[0].ids` 为 `[1,2]`，指向原数组下标，`order` 是可行的逐件替换顺序。`missing` 表示目标差额。`loss` 和 `offense` 是带符号的变化量，正值为增加。
- 手填候选应包括完整词缀 `mods`、物品面板 `props` 和需求 `req`，缺失项无法核实。左右戒出现同一物品时传相同整数 `ref`，防止把一件物品同时穿在两只手上。每部位最多 24 件，最多返回 18 套。主武器的报价面板需使用网页联查复核。
- 已授权的 `local` 档案和手填角色可传与 `squire_review` 相同的 `squire`。`quality` 是召唤侍从本身的普通品质。`environment.weights` 可填四个整数百分比，依次是同时在场和有战旗、仅在场、仅战旗、两者都无，合计 100。留空仅比较变化区间。
- 每次从同一角色快照重算，修改一个假设再比较差异。不得用手填候选证明库存、卖家报价或实战总伤。没有可行组合时，先按 `summary.rejected` 中的首个拦截原因调整输入。若工具返回 `error`，应先更正参数。不会发起交易。

## 给侍从回放一段战斗

使用 `squire_review`。下面为合成记录，需要本机已授权的旋风击侍从档案。省略 `replay` 时工具仍会比较单钟五档间隔和六组辅助条件。

```json
{
  "profile": "local",
  "squire": {
    "environment": {"recent":2},
    "combat": {
      "periodMs": 150,
      "isolated": true,
      "elementalPct": 40,
      "linkPct": 80,
      "replay": {
        "durationMs": 8000,
        "log": "0 击\n250 击\n500 击\n750 击\n1000 钟 1 中\n1300 敲 1 中\n1450 敲 1 中\n1600 敲 1 空\n1900 敲 1 中",
        "damage": {"strike":10,"impact":25,"wave":18}
      }
    }
  }
}
```

- `periodMs` 是独立假设的逐次敲钟间隔，整数 10 至 6000。`isolated` 指敌人是否孤立。`elementalPct` 是应用元素军械前的元素伤害百分比。`linkPct` 按受益攻击次数填整数百分比。缺少依据时省略对应字段。`combat.supports.scenarios` 隔离近期技能种数和孤立条件。`grouped` 与 `isolated` 各为一对同口径端点。给定元素占比时两端相等。
- `durationMs` 为 500 至 60000 毫秒，记录不超过 360 行、8000 字符。按非递减整数毫秒排列，从 0 开始且小于窗口时长，同时发生的事件按行序处理。「击」表示成功打击，「换组」清连击，「钟 1 中」表示落钟命中，「敲 1 空」表示敲钟后若触发震波则没有打中目标。每口钟的编号为 1 至 999 的唯一整数，落钟和敲击均可省略命中标记，结果视为未知。
- `combat.replay.cases` 分别按冷却内也扣受击次数、仅成功触发才扣次数计算。若使用 21 级普通品质风雷钟，上例两种假设均为 4 次打击、1 次落钟命中、2 次震波命中。以示例最终均伤计算，每秒为 (4 × 10 + 25 + 2 × 18) ÷ 8 = 12.625。单钟间隔试验不会覆盖回放的敲击时刻。
- `damage` 可整体省略。只要任一应计命中结果未知或有不合法的放钟记录，该分支 `windowDps` 为空。`build_context` 只返回战斗汇总，`squire_review` 会返回逐次判定。两者均不请求在线模型。请将假设和实战观察分别标注，避免把输入的伤害套到另一套装备。

## 侍从节杖对照

下面是传给 `squire_review` 的合成示例。`profile: "local"` 需已授权且具有旋风击侍从。使用者自行决定是否向 MCP 客户端提供物品文本。手记内置 AI 只收到节杖数值、状态风险、条件和汇总，不传节杖剪贴原文或挂单编号。

```json
{
  "profile": "local",
  "strategy": { "weaponSet": "1" },
  "wallet": { "divine": 5 },
  "squire": {
    "maligaro": true,
    "gloveCrit": 25,
    "staff": {
      "panel": { "str": 100, "dex": 120, "int": 70 },
      "budget": { "divine": 5 },
      "current": "物品类别: 节杖\n稀有度: 稀有\n甲杖\n月光节杖\n--------\n物理伤害: 297-506\n闪电伤害: 10-262\n暴击率: 10%\n每秒攻击次数: 1.75\n--------\n需求: 等级 72, 115 敏捷, 46 智慧\n--------\n插槽: S S\n--------\n所有攻击技能等级 +3",
      "candidates": [
        {
          "text": "物品类别: 节杖\n稀有度: 稀有\n乙杖\n月光节杖\n--------\n物理伤害: 266-456\n闪电伤害: 10-262\n暴击率: 10%\n每秒攻击次数: 1.96\n--------\n需求: 等级 72, 115 敏捷, 46 智慧\n--------\n插槽: S S\n--------\n所有攻击技能等级 +3",
          "price": 3,
          "currency": "divine"
        }
      ]
    }
  }
}
```

`current` 与旧的 `squire.weapon` 三项面板互斥。`panel` 只填侍从卸杖后的属性。`candidates` 最多三件，每件最多 8192 个字符。价格和币种同时给出或同时留空。外层 `wallet` 和节杖预算按逐币取低值。`staff.rows` 的 `panelGainPct` 只表示武器面板差，`result.cases` 提供条件指数。`needsCheck` 提醒核对需求、价格、技能等级和装备状态，不能代替库存复核。

`build_context` 可读摘要。`compare_kits` 默认对本体进行多件试穿，保留已提供的现用节杖。`trial` 不会改变本次独立换杖的参照组。网页交易使用本机 `POST /api/squire/<档案编号>`，在原有 `hash`、`wallet` 和 `squire` 外传 `staffSearch`，选择 `currency` 和 `variant`（`primary` 或 `fallback`）。先取查询，再将同一查询的扩展回传作为 `staffSearch.batch` 复核。MCP 不负责登录、下单或承诺库存。

### 联合试穿参数

对 `compare_kits` 设置 `joint: true`。沿用上文的 `profile`、`squire`、`wallet` 和 `strategy`。在同一参数对象中加入下面的字段。示例使用假设报价，档案需要允许替换此戒位。

```json
{
  "joint": true,
  "items": [
    {
      "slot": "Ring",
      "req": "等级 64",
      "mods": ["+23 智慧", "召唤生物的攻击和施法速度提高 9%", "召唤生物的暴击率提高 30%"],
      "price": 1,
      "currency": "chaos"
    }
  ],
  "wallet": { "divine": 5, "chaos": 1 }
}
```

- `squire.freeSpirit` 和 `squire.freeWithoutFlags` 为可选整数，分别代表开启和关闭不灭传承后面板的剩余精魂。两次读数缺一时，`baseline.measured.reserved` 为 null。独立节杖预算 `squire.staff.budget` 仍然生效。
- `items` 允许一到三个本体部位，各最多八件。`jointLife` 是可选的整套本体换后实测生命，仅限每部位各一件候选。`points` 可附力敏智节点数净变化。`baseline.points` 是折算为基础属性后的变化值。
- `ids` 对应本体候选原数组下标。`staffId` 取 0 表示原杖，1 至 3 对应候选顺序。`sequence` 包括本体或 `SquireWeapon` 各步换后的属性。`summary.examples` 为每类首个拦截示例。`paid` 按三币独立累计。
- `low/high` 是相对现装的旋风击指数区间，`byTime` 表示已用站位占比。`marginal` 以同一套新本体配旧杖为基准，无法建立此对照时为 null。`needsCheck`、`notes` 和 `linkMode` 提示未实测条件。`summary.passed` 包含待核或输出下降的样本，不能直接当作推荐数。
- 本机网页通过 `POST /api/squire/<档案编号>` 传入 `hash`、`squire`、`kit: {items,wallet,jointLife?}` 及策略、属性点和目标。与 MCP 共用输入校验和试算逻辑。顾问接收重新计算的摘要，不信任前端传入的结论。此接口不上传档案、不请求挂单或提交订单。

## 本体权杖与战旗精魂

`squire_review` 可通过 `squire.sceptre` 提供一件国服权杖的完整 Ctrl+C 文本。请勿包含登录信息、分享码、卖家或私聊内容。与 `squire.staff.current` 的侍从节杖独立。另用 `trial` 填最多三个其他部位，各带 `slot`、`mods` 和 `req`。不能重复提交同一武器或试穿锁定部位。`compare_kits` 的自动联查仍保护本体权杖，手动试穿不修改该规则。

- `basis.spirit.source` 为 `verified` 仅说明胸甲和技能来源相符。`details` 是每面旗的基础半径和单旗品质效能。`reference` 是可选的 [PoB2 合成对照](SQUIRE-SPIRIT.md)，`measured` 是玩家填入的开关读数。不得用前者补全后者。
- `sceptre.spirit.minimum` 是武器组、授予技能和保留条件不变时维持开关所需的权杖精魂，`searchMin` 是含 100 底线的搜索值。`ceiling` 表示换后总上限，`left` 是假设开关不变时的余量。负数为缺口，0 为恰好用完，空值表示无证据。
- `skills` 对照授予等级，`order` 只验证属性穿戴顺序。`attack` 需现用侍从节杖和手套等资料，只比较攻击指数。`blocked` 非空应保留现装。`unknown` 列出未核项。`conditional` 也不能证明挂单有效、价格合理或能在实战启动。
- `build_context` 和内置 AI 使用 `旋风击侍从.仅试换本体权杖`，只含单换摘要。手动 `trial` 的搭配不会隐式带入。MCP 客户端自行决定向工具提供哪些物品原文。普通 `pob_compare` 检出不灭传承时，`freeSpirit` 会置空，`gaps` 和 `limits` 中保留核验提示。

## 计算版本与精魂条件

`pob_compare`、`pob_supports`、`pob_minions` 都接受可选 `engineVersion`，支持 `0.26.0` 和 `0.28.0`。默认前者。新版需另行[安装](POB.md)。三个工具在一次分析中应指定同一版本。工具不接受本机路径或安装地址。

`pob_supports` 与 `pob_compare` 在 0.28.0 可传 `disabledAuras`。非空数组只接受 `OverwhelmingPresencePlayer`、`MagmaBarrierPlayer` 和 `TimeOfNeedPlayer`。组必须存在、启用、独立且唯一，不可指定当前主技能。该选项对前后两套都生效。未提供表示沿用导出码开关。

`audit28` 标出输入与实际主技能组、关闭假设和已验证的胸甲授予。胸甲连接、等级、品质、装备来源和逐项合计均通过复核时，`scenario` 显示改前和改后精魂总量、保留、剩余与明细。`freeSpirit` 仍保留空值保护，不能拿假设作购买依据。仅本机网页从 WeGame 刚生成且校验一致的角色可关联原始任务记录及独立放旗对照。MCP 的手动导出码不关联个人档案。

本机 `GET /api/pob/engines` 需要请求头 `X-Journal: 1`，返回版本和组件状态。`GET /api/pob/units?engineVersion=0.28.0` 返回新版目录。`POST /api/pob/compare` 和 `/api/pob/supports` 接受对应的引擎和开关字段。旧任务选择与新天赋不可混用。

## 0.28.0 的属性来源

新版试算的 `audit28.attributes` 和顾问证据的 `模拟环境.本体属性` 提供 `before`、`after`、`split`、`hasPair` 及 `scope`。原合并值为 `raw`，当前假设下的本体需求为 `owner`，各属性的最高来源在 `sources`。`gems` 单独重放本体主动宝石、触发的子技能与全部辅助宝石，防止高需求的旧装备遮住技能。`supports` 为已核实的辅助总需求。缺少该字段时不能假设门槛为零。

`split` 成立时保留两颗侍从攻击的需求与侍从已知敏智小计，结果是有条件的归属假设。`hasPair` 成立而 `split` 不成立时先核对归属，不要直接建议买属性。侍从组禁用本体 DPS。实战记录中的 `actions` 摘要只统计编号出手、已确认空挥、待核出手和命中，不推算伤害。

## 侍从换杖的等级对照

`squire_review`、`build_context` 和 `compare_kits` 的 `squire.staff.observed` 与 `squire.staff.candidates[i].observed` 可分别传 `{"whirling":24,"bell":21}`，任一项可省，范围 1 至 40。只传玩家已知的有效等级，不能将推测值填入。每份读数仅对应同一对象内的节杖文字。

- `basis.rows` 列出每段武器基数，顺序由 `strike`、`impact`、`wave` 表示旋风击、落钟、震波。`secondsPerUse` 是仅用武器攻速的旋风击动作时间，`bellAnimationSeconds` 是不含连击、冷却和帧取整的放置动作时间。
- `comparison.rows` 中 `fixed` 固定分享等级，`extra` 假设分享未含节杖，`included` 假设分享已含原杖，`observed` 只比较两侧实填的同一种技能。`gains` 为每段基数变化，`index` 为对应等级下的旋风击指数变化，`replay` 为相同已知击中次数下的基数变化。三者均以百分比表示，不能相加。`uncertain` 表示有假设会改变指数的升降判断。
- 联合试穿的 `samples[].levels` 为不同等级情景下整套的旋风击指数变化。固定等级指数用于对照，选取样本先看多场景证据。对照假设有冲突时先核实对应等级。单次平均伤害由 `averageDamage` 单独提供，`dps` 未覆盖时不得反推。

## 敌人防御与不同场景的换杖结果

`squire_review` 的 `squire.staff` 可在原有字段旁加以下两项。省略两项仍计算 PoB 普通怪与标准首领，默认等级取角色等级与 85 的较小值。如无法读到角色等级，可显式指定。

```json
{
  "targetLevel": 80,
  "enemy": {"armour": 1300, "fire": 75, "cold": 40, "lightning": -15, "chaos": 0}
}
```

`targetLevel` 在 1 至 85 之间。可选的 `enemy` 新增第三个独立对手，必须同时提供非负护甲和四种有效抗性。均取整数，护甲最多一千万，抗性在 -200 至 90 之间。不要把玩家校准的 `squire.map` 写到这里。

`staff.context.targets` 列出场景。`rows[].comparison.rows[].vs` 按 `id` 对应 map、boss 和可选 custom。每个场景包含独立的 `gains` 和 `replay` 百分比。`flips` 列出同一等级假设中出现正负反转的攻击或回放规则。`sensitive` 表示至少出现一次反转。`unresolvedTarget` 表示存在无法计算的场景，缺值不算零。只有在场景、等级、武器和命中记录相同时才可比较。指数、PoB 玩家输出、实填最终均伤与此表不能相乘。

PoB 0.28 的 `audit28.enemies.before` 和 `after` 分别保留 map 和 boss 的引擎读数。`base` 是配置值，`resist` 是通用抗性，`playerHit` 仅含支持的玩家技能的非暴击命中倍率。没有对应数据的字段省略，不能套给侍从。

## 命中率、暴击确认和候选门槛

`squire_review` 与启用联合试穿的 `compare_kits` 支持为 `squire.staff` 和每个 `candidates[]` 分别设置 `precision`。可选填 `{"accuracy":765,"bannerAccuracy":970}` 或 `{"chance":79}`。前一组是生效命中值，后一组是固定百分比。省略有旗值时沿用无旗值。自定敌人使用命中值时，另在 `staff.enemyEvasion` 填闪避。旧杖读数不会复制到新杖。

- `hitGoals.rows` 提供敌人闪避、达到显示 90% 与 100% 所需的最低有效命中值。`current` 只保存现用输入对应的无旗、有旗命中率，资料不足时保留空值。
- `staff.rows[].expectation` 的 `assumed` 按现用、候选排列。true 代表全中上界。`rows[].targets[]` 与原有等级条件和敌人 ID 对应。`pace` 为计入命中、暴击、已知增幅、敌方防御与旋风击频率后的相对变化。`required` 是可超越情景所需的最小整数命中百分比的范围，`failed` 是即使全中也未严格超过的情景数，`count` 是可比较情景总数。`hit` 和 `confirmedCrit` 对应命中和确认后暴击率范围。`attempts` 的三段变化不计攻击频率。
- 联合试穿的 `samples[].expectation` 按改变后的在场点伤、暴击增幅和羁绊重算，`samples[].view` 汇总三个攻击分段和可选回放。若 `conflict` 或 `reversed` 为真，需分别说明旧指数和命中条件造成的差异。不得声称模拟值是实战 DPS。
- PoB2 0.28 的 `audit28.hits` 保留可确认的本体攻击主手、副手或法术读数。`accuracyHitChance` 不含敌人格挡，`hitChance` 已计入格挡。`preEffectiveCritChance` 与 `critChance` 区分暴击确认等规则结算前后。绝不能把本体命中值转给侍从。

## 钟的异常与同段命中

`squire_review` 和 `build_context` 都接受 `squire.combat`。例如以下内容只替换战斗条件，节杖、手套、站位等沿用之前的字段。

```json
{
  "bellElements": "火电",
  "bellStacks": 2,
  "convert": { "cold": 12 },
  "replay": {
    "durationMs": 4000,
    "log": "0 击\n100 击\n200 击\n300 击\n500 钟 1 中\n600 敲 1 中 火电\n720 敲 1 中\n910 敲 1 中 无\n1600 敲 1 中 火"
  }
}
```

- 以上是合成假设。`bellElements` 为无或按火冰电排序的非空组合，不提供表示未知。别从角色伤害类型推断钟上异常。`bellStacks` 仅指定单次震波的品质计数，回放另按每口钟计数。`convert` 只接受侍从攻击全局物理转 `fire/cold/lightning/chaos`，按百分比合计不超过 100。
- `staff.rows[].expectation.rows[].targets[].attempts.wave` 为指定条件下的换杖百分比。`waveEffect.without` 为无异常零层的对照，`boost` 依次为现用与候选各自的变化，`flip` 表示至少一个同条件场景发生优劣反转。
- `staff.rows[].bellTrial` 返回同段命中对照。每个耐久分支中的 `rows[].targets[].pct` 为各等级和目标下的变化区间。`overLimit` 表示接触数超过耐久，`unknownElements` 为异常状态缺失的已命中震波数，`unavailable` 列出停算原因。`conflict` 或 `reversed` 为真时应说明哪一类条件改变了判断。不得只选区间最高值。`build_context` 只向 AI 提供汇总，不包含事件文本。
- 国服档案的 `skills[].grantSources` 仅列可能的授予部位。不要将它写成确定的 `grantedBy`，也不要据此免除宝石需求。

### 不换装备的对照与整套重算

`squire_review`、`build_context` 和 `compare_kits` 均接受可选的 `squire.growth`。以下参数为试算示例。

```json
{"available":2,"whirling":1,"bell":0}
```

- `available` 为剩余普通点数 0 到 150。留空仅预览，搜索深度最多 6 点，包含过路点。额外有效等级各 0 到 5，合计等级不能超过 40，不能与杖的加级重复计入。
- `squire_review.growth` 返回逐档 `routes`、备选 `alternatives`、选中点数 `selected`、节点顺序 `selectedPath`、`skills.next`、`skills.selected` 与无法试算的原因。`build_context` 通过「天赋技能对照」提供同类事实。
- 指定路线时用当前结果中一条路线的 `nodes.map(n => n.id)` 填入 `squire.growth.path`，附上玩家确认的 `available`。传 1 至 6 个有序节点编号，不传路线排名。顺序不符、点数不足或当前角色已无该路线时会拒绝。选中备选后同档主备会交换，以返回的 `selectedPath` 为准。省略 `path` 恢复自动选路。
- `compare_kits` 的 `joint: true` 支持只填现用杖和本体候选。`training` 为同一份调整，`reference` 在原装上独立试天赋、技能及两者。`samples[].view` 仅换装，`growthTrial` 同时试算所选调整。四类数值均相对原装，切勿叠乘。`evidence.low` 仅取参与评估的各项下界。`window` 仅在有命中记录时提供。
- `tiers` 依据装备自身证据逐币比较，`labels` 可重复落在同一套。核对 `missing`、`needsCheck` 和同编号样本的 `notes`。空列表表示本次无法选档。由网页带入的 PoB 宝石证据由服务端复核，不接受外部直接传入的验证结论。详见[计算边界](SQUIRE-OUTPUT.md#天赋技能与装备对照)。
- `compare_kits.items[].price` 为 0.001 到 99999，最多三位小数。超出精度会拒绝，不能将超支舍入到预算内。`wallet` 分别用 `exalted`、`chaos`、`divine` 表示整数额度，未启用的币种不可支付。联合试穿还会核对侍从杖限额、本体与杖的总支出。MCP 手填报价不证明在售。
