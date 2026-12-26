'use strict';
// Audit the exported files rather than just the input JS data.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {parseClausewitz}=require('../../../dist-electron/core/index.js');
const presence=require('./presence.cjs'),realms=require('./realms.json');
const mod=process.argv[2]||path.join(__dirname,'../work/user/mod/tidefall');
const expectations=presence.rules(realms);
const read=rel=>fs.readFileSync(path.join(mod,rel),'utf8');
const get=(block,key)=>block.statements.filter(st=>st.key===key).map(st=>st.value);
const one=(block,key)=>{const v=get(block,key);assert.equal(v.length,1,key);return v[0]};
function parse(file) {
  const result=parseClausewitz(read(file).replace(/^\ufeff/,''));
  assert.deepEqual(result.errors,[],file);
  return result.ast;
}
const folder='common/customizable_localization';
const registered=fs.readdirSync(path.join(mod,folder)).filter(name=>name.endsWith('.txt'))
  .flatMap(name=>get(parse(folder+'/'+name),'rich_presence_flavor_status'));
assert.equal(registered.length,1);
const entry=registered[0], all=get(entry,'text');
assert.equal(one(entry,'type').value,'character');
assert.equal(get(entry,'random_valid').length,0);
assert.equal(all.length,112);
assert.equal(all.filter(r=>get(r,'fallback').length).length,1);
assert.equal(one(all.at(-1),'fallback').value,'yes');
const pages=new Set();
for (const [i,row] of all.entries()){
  assert.equal(one(row,'localization_key').value,expectations[i].key);
  if(i===all.length-1)break;
  const trigger=one(row,'trigger');
  const text=read(presence.file).replace(/^\ufeff/,'').slice(trigger.startOffset,trigger.endOffset);
  for(const k of ['tf_sea_page','tf_log_count']){
    if(text.includes('var:'+k)){
      assert(text.includes('has_variable = '+k) && text.indexOf('has_variable = '+k)<text.indexOf('var:'+k));
    }
  }
  for(const [,value] of text.matchAll(/var:tf_sea_page = (\d+)/g))pages.add(+value);
}
const story=read('events/tf_sea_events.txt');
const assigned=new Set([...story.matchAll(/name = tf_sea_page value = (\d+)/g)].map(m=>+m[1]));
assert.deepEqual(pages,assigned);
for(const [lang,key,max] of [['english','en',45],['simp_chinese','zh',24]]){
  const data=read('localization/'+lang+'/tf_world_l_'+lang+'.yml');
  assert(data.startsWith('\ufeffl_'+lang+':'),lang+' must have UTF-8 BOM');
  const labels=[...data.matchAll(/^\s*(tf_rp_\w+):0 "([^"]+)"$/gm)].map(([,k,t])=>[k,t]);
  const dict=new Map(labels);
  assert.equal(labels.length,all.length);
  for(const row of expectations){
    const status=dict.get(row.key);
    assert.equal(status,row[key]);
    assert(status.length<=max && !/[\[\]#|\\\r\n]/.test(status),row.key);
    assert(status.endsWith(lang==='english'?' as':'，'),row.key);
  }
  const preview="[ROOT.Char.Custom('rich_presence_flavor_status')]"+(lang==='english'?' ':'')+'[ROOT.Char.GetFullName]';
  for(const field of ['tf_presence_preview_decision_desc','tf_presence.1.desc']){
    const line=data.split(/\r?\n/).find(x=>x.trimStart().startsWith(field+':0 '));
    assert.equal(line.split(preview).length,2);
  }
}
const event=one(parse('events/tf_presence.txt'),'tf_presence.1');
assert.equal(get(event,'option').length,3);
assert(read('common/decisions/tf_presence.txt').includes('trigger_event = { id = tf_presence.1 }'));
assert(read('events/tf_road.txt').includes('flag = tf_rp_coast days = 45'));
assert(read('events/tf_schism.txt').includes('flag = tf_rp_rites days = 30'));
console.log(all.length,'ordered status rules,',pages.size,'story states, 2 complete languages and preview verified.');
