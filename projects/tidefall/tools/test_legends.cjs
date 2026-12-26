'use strict';
// Cross-check the actual seed fields and matching on_start branches against
// character history. An optional argument checks an already exported mod.
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const realms=require('./realms.json');
const {parseClausewitz}=require('../../../dist-electron/core/index.js');
const mod=process.argv[2] || path.join(__dirname,'../work/user/mod/tidefall');
const read=name=>fs.readFileSync(path.join(mod,name),'utf8').replace(/^\uFEFF/,'');
const overrides=new Map();
if (!process.argv[2]) {
  require('./isolation.cjs')({realms,put:(k,v)=>overrides.set(k,v),loc:()=>{}});
}
function tree(file) {
  const result=parseClausewitz(overrides.get(file)??read(file));
  assert.deepEqual(result.errors,[],file);
  return result.ast;
}
function get(node,key,op='='){
  const found=node.statements.filter(s=>s.key===String(key));
  assert.equal(found.length,1,key);
  assert.equal(found[0].operator,op);
  const value=found[0].value;
  return value.kind==='block'?value:value.value;
}
const seeds=tree('common/legends/legend_seeds/00_legend_seeds.txt');
const effects=tree('common/scripted_effects/zz_tf_legacy.txt');
const branches=get(effects,'mark_historical_legend_as_done').statements.map(({key,value},i)=>{
  assert.equal(key,i?'else_if':'if');
  assert.equal(value.statements.length,2);
  const limits=get(value,'limit'),effect=get(value,'set_global_variable');
  assert.equal(limits.statements.length,4);
  assert.equal(get(effect,'value'),'yes');
  return {type:get(limits,'has_legend_chronicle'),dynasty:get(limits,'legend_owner.dynasty','?='),
    ancestor:get(limits,'legend_property:ancestor','?='),title:get(limits,'legend_property:title','?='),
    flag:get(effect,'name')};
});
assert.equal(branches.length,8);
const matches=(record)=>branches.filter(b=>['type','dynasty','ancestor','title'].every(k=>b[k]===record[k])).map(b=>b.flag);
const cases=realms.map(r=>{
  const history=tree('history/characters/tf_'+r.id+'.txt');
  const ruler=get(history,r.ruler),founder=get(history,r.ruler+300);
  const dynasty='dynasty:'+get(ruler,'dynasty');
  assert.equal(dynasty,'dynasty:'+get(founder,'dynasty'));
  assert.equal(get(ruler,'father'),String(r.ruler+300));
  const seed=get(seeds,'tf_founder_'+r.id);
  const shown=get(seed,'is_shown'),properties=get(seed,'chronicle_properties');
  assert.equal(get(shown,'has_dlc_feature'),'legends');
  assert.equal(get(shown,'dynasty'),dynasty);
  assert.equal(get(shown,'exists'),'character:'+(r.ruler+300));
  assert.equal(get(get(seed,'is_valid'),'prestige_level','>='),'high_prestige_level');
  assert.equal(get(properties,'title'),'title:'+r.kingdom);
  assert.equal(get(properties,'ancestor'),get(shown,'exists'));
  return {type:get(seed,'chronicle'),dynasty,ancestor:get(properties,'ancestor'),title:get(properties,'title'),
    flag:get(get(shown,'NOT'),'has_global_variable')};
});
assert.equal(new Set(cases.map(r=>r.flag)).size,8);
for(const seed of cases) {
  assert.deepEqual(matches(seed),[seed.flag]);
  for(const other of cases.filter(o=>o!==seed)){
    for(const k of ['title','ancestor','dynasty'])assert.deepEqual(matches({...seed,[k]:other[k]}),[]);
  }
  for(const kind of ['holy_warrior','holy_site']){
    assert.deepEqual(matches({...seed,type:get(get(seeds,kind),'chronicle')}),[]);
  }
}
assert(!read('events/tf_sea_events.txt').includes('tf_founder_'));
console.log('Eight house seeds, 168 mismatches and both common chronicles checked.');
