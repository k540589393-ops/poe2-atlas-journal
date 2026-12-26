'use strict';
// Exercise the real converter and PoB2 without accessing a player profile or market.
// The affixes only supply attributes. They are not a claim about craftable items.
const assert = require('node:assert/strict');
const w = require('../wegame-pob.cjs');
const p = require('../pob.cjs');
const {tasks28,compareSynthetic}=require('./check-classes.cjs');

const cases = [
  ['Duelist', '充能挥砍', 'ChargedSlashPlayer', 'Corroded Longsword'],
  ['Ranger', '闪电箭矢', 'LightningArrowPlayer', 'Crude Bow'],
  ['Ranger', '毒爆箭', 'PoisonBurstArrowPlayer', 'Crude Bow'],
  ['Mercenary', '高爆榴弹', 'ExplosiveGrenadePlayer', 'Makeshift Crossbow'],
  ['Huntress', '闪电战矛', 'LightningSpearPlayer', 'Hardwood Spear'],
  ['Warrior', '震地', 'EarthquakePlayer', 'Felled Greatclub'],
  ['Witch', '精华吸取', 'EssenceDrainPlayer'],
  ['Sorceress', '火球', 'FireballPlayer'],
  ['Shadow', '电弧', 'ArcPlayer'],
  ['Druid', '重殴', 'BearMaulPlayer', 'Changeling Talisman'],
  ['Monk', '移风岚', 'StormWavePlayer', 'Wrapped Quarterstaff'],
  ['Witch', '魔侍神射手', 'SummonSkeletalSnipersPlayer', null, true],
  ['Infernalist', '灵体：测试怪', 'SummonSpectrePlayer', null, true]
];

function equipment(weapon, supplyStats) {
  const gear = [];
  if (weapon) gear.push({inventoryId:'Weapon', baseType:weapon, typeLine:weapon, frameType:0, ilvl:80});
  if (supplyStats) {
    const slots = [['Belt','生皮腰带'], ['Ring','珠玉戒指'], ['Ring2','珠玉戒指'], ['Gloves','刺绣手套']];
    for (const [inventoryId, baseType] of slots) {
      gear.push({inventoryId, baseType, typeLine:baseType, frameType:2, name:'试验 样例', ilvl:80,
        explicitMods:['+35 力量','+35 敏捷','+35 智慧'].map(description => ({description}))});
    }
  }
  return gear;
}

async function check([className, skill, id, weapon, minion], supplyStats, use28) {
  const gem = {baseType:skill, typeLine:skill, properties:[{name:'等级',values:[['17',0]]}]};
  const input = w.bundle({level:81,class_name:className}, equipment(weapon,supplyStats), [gem], use28?tasks28():{hashes:[]}, '[]');
  const {code} = await w.convert(input);
  const xml = p.decode(code).xml;
  if (weapon) assert.ok(xml.includes('\n'+weapon+'\n'), 'missing weapon');
  const result = await compareSynthetic(input,code,use28);
  for (const gaps of [result.beforeGaps, result.gaps]) {
    // The upstream bear attack reports no stat requirements for this base.
    if (!supplyStats && id === 'BearMaulPlayer') {
      assert.deepEqual(Object.keys(result.before.map.requirements), []);
      assert.deepEqual(Object.keys(result.after.map.requirements), []);
      assert.deepEqual(gaps, []);
    } else if (!supplyStats) assert.ok(gaps.some(g => /力量|敏捷|智慧/.test(g)), 'missing attribute warning');
    else if (minion && !use28) assert.ok(gaps.length === 1 && gaps[0].includes('精魂'), JSON.stringify(gaps));
    else assert.deepEqual(gaps, []);
  }
  for (const scene of ['map','boss']) {
    const before = result.before[scene], after = result.after[scene];
    assert.equal(after.pools.Life - before.pools.Life, use28?110:100);
    for (const row of [before,after]) {
      assert.equal(row.skillId, id);
      if (minion) {
        assert.equal(row.unsupported, true);
        assert.equal(row.dps, null);
        if(use28){
          // Generic spectre has no selected monster or action. Only verify
          // the engine's reservation for this synthetic single-gem input.
          const amount=id==='SummonSpectrePlayer'?50:30;
          assert.equal(row.freeSpirit,110-amount);
          assert.deepEqual(row.spiritCosts.map(x=>[x.id,x.group,x.amount]),[[id,1,amount]]);
        }else assert.ok(row.freeSpirit < 0);
      } else {
        assert.equal(row.unsupported, false);
        assert.ok(Number.isFinite(row.dps) && row.dps > 0);
      }
    }
    if (minion) assert.equal(result.delta[scene].dpsPct, null);
    else assert.ok(after.dps > before.dps && result.delta[scene].dpsPct > 0);
  }
}

async function run(use28=process.argv.includes('--pob28')) {
  if(use28){
    require('../pob28.cjs').directory();
    console.log('PoB2 0.28.0 · 19 quest nodes, 7 variants');
  }
  let failed = 0;
  for (const sample of cases) {
    for (const supplyStats of [false,true]) {
      const label = [sample[0],sample[1],supplyStats ? 'attributes supplied' : 'base stats'].join(' ');
      try {
        await check(sample, supplyStats, use28);
        console.log('PASS',label);
      } catch (error) {
        failed++;
        console.error('FAIL',label,error.publicMessage || error.message);
      }
    }
  }
  console.log('Skills',cases.length,'Comparisons',cases.length*2,'Failures',failed);
  if (failed) process.exitCode = 1;
}

if (require.main === module) run().catch(error => {console.error(error.message);process.exitCode=1});
