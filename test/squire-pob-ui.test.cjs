'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const script=(file,fn,globals)=>runInNewContext(readFileSync(require.resolve('../'+file+'.js'),'utf8')+'\n'+fn,globals);
const noop=()=>{};
function element(tag){
 return {tag,value:'',dataset:{},children:[],options:[],isConnected:true,
  replaceChildren(...items){this.children=items;this.options=items.slice();this.value=items[0]?.value??''},
  append(...items){this.children.push(...items)},add(o){o.remove=()=>this.options.splice(this.options.indexOf(o),1);this.options.push(o)},
  addEventListener:noop,setAttribute:noop,setCustomValidity:noop,dispatchEvent:noop,reportValidity:()=>true}
}
const globals=()=>({P:{gear:[]},saved:{},buildKit:{summary:()=>({ids:[1]}),strategy:()=>({locked:[]}),candidates:()=>[]},
 document:{createElement:element,getElementById:()=>true},Option:class{constructor(text,value){this.text=text;this.value=String(value)}},
 Event,AbortSignal});

test('直接重置表单也清除已验路线，改点数提示手选失效，其他输入保留手选',()=>{
 const fields=new Proxy({},{get:(obj,k)=>obj[k]??=element('input')});
 const elements={},$=id=>elements[id]??=element(id),form=$('#sqForm'),view=$('#growthView');
 form.elements=fields;form.querySelectorAll=()=>[];
 const stamp='demo/auto',saved={squire:{stamp,data:{growth:{path:[11,12]}}}};
 let config;
 const ui=script('squire-ui','squireUI',{online:true,$,hash:'demo',saved,identity:'demo',linkHeaders:{},league:noop,
  fetch:()=>new Promise(noop),structuredClone,document:{getElementById:id=>$('#'+id)},
  P:{skills:[{name:'召唤侍从',supports:['旋风击']}]},squireCombatUI:{config:noop},
  staffUI:{init:(f,read)=>{config=read;return {reset:noop}},config:noop},jointUI:{init:()=>({reset:noop})}});
 ui.init();view.verifiedRoute={stamp,ids:[11,12]};assert.ok(ui.route());
 form.oninput();assert.equal(ui.route(),null);
 form.oninput({target:fields.growthStrike});assert.deepEqual(config().growth.path,[11,12]);
 for(const value of ['','1','10']){
  fields.growthPoints.value=value;form.oninput({target:fields.growthPoints});
  assert.equal(config().growth.path,undefined);assert.match(view.textContent,/已清除手选路线/)
 }
});
test('复制侍从路线后保持快照，重复带入失败不丢选择，支持显式清除和下拉取消',()=>{
 const target=element('select'),preview=element('section'),budget=element('input'),search=element('input');
 const details={querySelectorAll:()=>[search,budget],querySelector:k=>k==='select'?target:preview,insertBefore:e=>buttons.push(e)};
 const g=globals(),buttons=[],form={};let pick={ids:[11,12],available:5};
 g.document.createElement=t=>t==='details'?details:element(t);
 g.squireUI={route:()=>pick};g.passiveCore={lookup:()=>null};
 script('pob-ui','pobRouteControls',g)(form,element('div'));
 const [use,remove,notice]=buttons;
 assert.ok(remove.hidden);use.onclick();
 assert.equal(remove.hidden,false);assert.equal(target.value,'squire');assert.match(notice.textContent,/不会自动同步/);
 pick=null;use.onclick();assert.match(notice.textContent,/选择保留/);
 assert.deepEqual(structuredClone(form.readRoute()),{available:5,nodes:[{id:11},{id:12}]});
 budget.value='5';remove.onclick();
 assert.equal(form.readRoute(),undefined);assert.equal(budget.required,false);assert.equal(budget.value,'');assert.ok(remove.hidden);
 pick={ids:[21],available:3};use.onclick();budget.value='4';target.value='';target.onchange();
 assert.equal(form.readRoute(),undefined);assert.equal(budget.value,'4');assert.ok(remove.hidden)
});
test('AI 填符文再提交时关闭自动补抗，未更改符文、要求保留或孔位无效时不关闭',async()=>{
 const rune={slot:'Helm',index:1,from:'None',to:'Glacial Rune'};
 for(const result of [{runes:[rune]},{runes:[]},{keep:true},{runes:[{...rune,to:'Unknown'}]}]){
  const g=globals(),box=element('div'),form=element('form'),field=element('input');
  field.value='1';box.querySelector=()=>null;
  form.elements=Object.assign([],{group:field,weaponSet:field,engineVersion:field,upgrade:{}});
  form.snapshot={id:'demo',hash:'hash'};form.querySelector=()=>element('output');form.querySelectorAll=()=>[];
  const submitted=[];form.requestSubmit=()=>submitted.push({auto:form.autoRunes(),runes:form.readRunes()});
  Object.assign(g,{identity:'demo',hash:'hash',hasSync:true,slots:{Helm:'头部'},liveKey:()=>'k',coachInput:()=>({}),
   aiSettingsUI:{mode:()=>'chat'},fetch:async()=>({ok:true,json:async()=>result})});
  script('pob-ui','pobPlanningControls',g)(form,box,{sockets:[rune],options:[{id:rune.to}]});
  const [section,,,ask,message]=box.children,auto=section.children[2].children[0];
  auto.checked=true;await ask.onclick();
  if(result.runes?.[0]===rune){
   assert.equal(submitted[0].auto,undefined);assert.equal(submitted[0].runes[0].to,rune.to);
   assert.match(message.textContent,/关闭自动补抗/)
  }else{
   assert.equal(auto.checked,true);
   assert.equal(submitted.length,result.runes?.length===0?1:0)
  }
 }
});
