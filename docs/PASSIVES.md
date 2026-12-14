# 角色天赋数据与路线试算

本工具以 [GGG 官方天赋树导出](https://www.pathofexile.com/developer/docs/data) 的 [1.0.0 preview 固定版本](https://github.com/grindinggear/poe2-skilltree-export/tree/73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18) 为准。这个版本可能和国服当前客户端存在差异。网页列出的路径仅供核对，操作前请在游戏中确认连接、可用点数和属性要求。

## 查询范围

| 类型 | 数量 | 用途 |
| --- | ---: | --- |
| 普通树节点，含核心天赋、关键天赋与珠宝槽 | 4,261 | 按数字 ID、中文名、英文名和已收录效果检索，试算需要新增的点数 |
| 职业起点 | 6 | 由基础职业或升华确定，起点不计点数 |
| 升华节点 | 506 | 按 ID 查询，不参与普通天赋寻路 |
| 特殊解锁节点 | 191 | 按 ID 查询，未模拟前置条件，不参与寻路 |

共 4,964 条记录。忽略虚拟根、装饰用专精、未启用升华、无标识占位及特殊涂油节点。每条记录保留官方数字 ID、英文名称和取整后的坐标。基础职业使用官方的职业替换表，所以同一个 ID 在两个职业下可能显示不同名称和效果。可选属性点只标记为三选一，实际选择要看角色记录。升华的多选效果以游戏中的实际选择为准。

现有中文术语参考 [WeGame 公开静态天赋数据](https://wegame.gtimg.com/g.2002052-r.4de9d/helper/poe2/assets/tree-DMrX6mR8.js)。这份资料缺少部分 1.0 新职业，仅用于对照中文用语。先与 [GGG 0.5.5h 英文词条](https://github.com/grindinggear/poe2-skilltree-export/tree/3817b72f523d9618e57aa47b29da86443210e95e) 按标识、数字与关键词比对，再以 1.0 的英文名称和效果匹配。部分新名称和常见效果为本项目暂译，未确认的效果保留英文。节点、连线及职业替换关系全部来自 GGG 的 1.0.0 preview。游戏及本地化资料权利归各自权利人，项目未附原始页面、图标或第三方应用代码。

## 如何计算点数

先从角色所属起点出发，只沿已点普通节点确定连通区域。再从该区域的所有点做广度优先搜索，选择新增节点最少的一条路径。结果包括目标，不重复计入已点部分。不会穿越其他职业起点或将独立分配的远端节点当成捷径。未识别的 ID 单独列出。若只识别出部分节点，结果仅反映已核实的连接。

在没有职业资料时，只有唯一明确的已点起点或起点相邻分支可用于试算。多职业共用同一起点，专属效果仍需核实。手记不模拟珠宝远程分配、涂油、条件解锁或洗点，也不会替玩家操作游戏。

## 验证数据

用 Node.js 22 或更新版本，在项目目录运行 `node --test test/passive-core.test.cjs`。用浏览器时，依次载入 `passive-tree.js` 和 `passive-core.js`。在 Node 中可直接运行以下代码。

```js
const tree = require('./passive-core.js')
tree.lookup(59915, 'Knight')
tree.search('晕眩阈值', 10, 'Knight')
tree.neighbors(59915, 'Knight')
tree.route([59915], 2455, 'Knight')
```

如需复核拓扑，下载固定版本的 [data.json](https://raw.githubusercontent.com/grindinggear/poe2-skilltree-export/73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18/data.json)，将下方代码另存为项目目录下的 `check-tree.cjs`，运行 `node check-tree.cjs data.json`。脚本校验文件摘要，复用随包提供的本地化文本，从原始数据重建节点、职业映射和边。全部匹配后写出 `passive-check.json`，已有同名文件时停止写入。

```js
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const raw=fs.readFileSync(process.argv[2]);
assert.equal(crypto.createHash('sha256').update(raw).digest('hex'),'765bcfa6f95d7361d8f0dbd820a38b32fe0a02ecf616bfbac75eba4b8e0f5966');
const src=JSON.parse(raw),local=require('./passive-tree.js');
const labels=new Map(local.nodes.map(r=>[r[0],r.slice(1,4)]));
const classes=src.classes.map((c,i)=>{
 const zh=local.classes[i].zh;
 const asc=c.ascendancies.filter(a=>a.name).map(a=>[a.id,a.name,local.classes[i].asc.find(t=>t[0]===a.id)[2]]);
 return {name:c.name,zh,overrides:c.overridePairs||{},asc}
});
const active=new Set(classes.flatMap(c=>c.asc.map(a=>a[0])));
const rows=Object.values(src.nodes).filter(n=>n.id&&!n.isMastery&&!n.isBlighted&&(!n.ascendancyId||active.has(n.ascendancyId)));
const usable=new Set(rows.filter(n=>!n.ascendancyId&&!n.unlockConstraint).map(n=>n.skill));
const nodes=rows.map(n=>{
 const kind=n.ascendancyId?'ascendancy':n.classStartIndex?'start':n.isJewelSocket?'socket':n.isKeystone?'keystone':n.isNotable?'notable':'normal';
 const ids=usable.has(n.skill)?n.in.concat(n.out).map(Number).filter(k=>usable.has(k)):[];
 const edges=[...new Set(ids)].sort((a,b)=>a-b);
 return [n.skill,...labels.get(n.skill),kind,Math.round(n.x),Math.round(n.y),edges,n.ascendancyId||'',n.classStartIndex||null,n.unlockConstraint&&!n.ascendancyId?1:0,n.isGenericAttribute?1:0]
});
const ids=new Set(classes.flatMap(c=>Object.values(c.overrides)));
const overrides=Object.fromEntries([...ids].map(k=>[k,local.overrides[k]]));
const data={version:'1.0.0 preview',classes,overrides,nodes};
assert.deepEqual(JSON.parse(JSON.stringify(data)),local);
fs.writeFileSync('passive-check.json',JSON.stringify(data),{flag:'wx'});
```
