'use strict';
// Isolated engine exercise. There is no Steam API access, and CK3's presence
// switch stays off. debug_log lacks the UI's ROOT binding. Use the same
// character as the event, looked up explicitly by the game's history ID.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const realms = require('./realms.json');
const work = path.resolve(__dirname, '../work');
const original = path.join(work, 'ready');
const entry = 'mod/tidefall/common/customizable_localization/00_rich_presence_flavor_status.txt';
const slash = x => x.split(path.sep).join('/');
const read = file => fs.readFileSync(file, 'utf8').replace(/^\uFEFF/,'');
const byLang = { english: 'rpen', simp_chinese: 'rpzh' };
const tests = [
  ...realms.map(({id,ruler})=>({ id:'ruler_'+id, ruler })),
  {id:'cutcord',ruler:9518001},
  {id:'lantern',ruler:9518002},
  {id:'idle',key:'ruler_mist',ruler:9510000,page:0},
  ...realms.flatMap(({id,ruler},i)=>[10+i,30+i*2,31+i*2]
    .map(page=>({id:'case_'+page,key:'origin_'+id,ruler,page}))),
  {id:'camp_job',ruler:9518002,page:18},
  {id:'door',ruler:9518001,page:19},
  {id:'frames',ruler:9510000,page:200},
  ...Array.from({length:7},(_,i)=>[0,1,2,3].map(step=>({
    id:'bell_'+(i+1)+'_'+step,key:(step?'reply_':'bell_')+(i+1),ruler:realms[i].ruler,page:210+i*10+step
  }))).flat(),
  {id:'assembly',page:280,ruler:9513000},
  ...['league','command','channel','patchwork'].flatMap((law,i)=>[
    {id:'seal_'+i,key:'seal',page:301+i,ruler:realms[i].ruler},
    {id:'charter_'+(i+1),page:311+i,ruler:realms[i+4].ruler},
    {id:'oath_'+(i+1),mod:'tf_sea_'+law+'_modifier',page:0,ruler:realms[i].ruler}
  ]),
  {id:'pause',ruler:9514000,flags:['tf_sea_paused']},
  {id:'inherited',ruler:9515000,page:210,flags:['tf_sea_inherited']},
  {id:'brief',ruler:9516000,page:210,flags:['tf_sea_inherited','tf_rp_brief']},
  ...realms.map(({id,ruler})=>({id:'rite_'+id,ruler,page:210,flags:['tf_rp_rites'],mod:'tf_concord_'+id})),
  ...[['vow_tide',0,'vow'],['vow_forge',1,'vow'],['vow_lights',3,'vow'],
    ['bridge',2,'bridge'],['mediate',4,'guest'],['rite_reply',5,null]].map(([id,i,mod])=>({
    id,ruler:realms[i].ruler,page:261,flags:['tf_rp_rites'],mod:mod && 'tf_concord_'+mod
  })),
  {id:'expired',key:'bell_1',ruler:9511000,page:210,mod:'tf_concord_pine'},
  {id:'reading',key:'bell_7',ruler:9518001,page:270,log:6,flags:['tf_rp_coast','tf_rp_rites','tf_sea_reading']},
  {id:'brief_camp',key:'brief',ruler:9518002,page:230,log:5,flags:['tf_rp_coast','tf_rp_brief']},
  ...Array.from({length:8},(_,i)=>({id:'log_'+(i+1),ruler:i%2?9518001:9518002,log:i+1,
    ...(i<6?{page:210,flags:['tf_rp_coast']}:i===6?{page:0}:{})}))
];
assert.equal(new Set(tests.map(t=>t.id)).size,tests.length);

function trigger({id,page,log,mod,flags=[]},index) {
  const vars=[];
  if (page!==undefined) vars.push(['tf_sea_page',page]);
  if (log) vars.push(['tf_log_count',log]);
  // Reset only values introduced for this case, immediately after the read.
  const effects=[
    ...vars.map(([key,n])=>'set_variable = { name = '+key+' value = '+n+' }'),
    ...flags.map(key=>'add_character_flag = '+key),
    ...(mod?['add_character_modifier = { modifier = '+mod+' days = 30 }']:[]),
    'debug_log = tfstatus_read_'+id,
    ...(mod?['remove_character_modifier = '+mod]:[]),
    ...flags.map(key=>'remove_character_flag = '+key),
    ...vars.map(([key])=>'remove_variable = '+key)
  ];
  return 'tfstatus.'+(index+1)+' = {\n  type = character_event\n  hidden = yes\n'+
    '  immediate = {\n    '+effects.join('\n    ')+'\n  }\n}';
}

function extras(lang) {
  const join = lang==='english'?' ':'';
  const lines=tests.map(({id,ruler})=>{
    const c="GetScriptedCharacterByHistoryID('"+ruler+"')";
    return ' tfstatus_read_'+id+':0 "TFSTATUS '+id+'|['+c+'.Custom(\'rich_presence_flavor_status\')]'+
      join+'['+c+'.GetFullName]|['+c+'.GetFullName]|"';
  });
  return new Map([
    ['mod/tidefall/common/on_action/zz_tfstatus_qa.txt',
     '\uFEFFon_game_start = { on_actions = { tfstatus_probe } }\n\ntfstatus_probe = {\n  effect = {\n'+
     tests.map(({ruler},i)=>'    character:'+ruler+' = { trigger_event = tfstatus.'+(i+1)+' }').join('\n')+'\n  }\n}\n'],
    ['mod/tidefall/events/tfstatus_qa.txt',
     '\uFEFFnamespace = tfstatus\n\n'+tests.map(trigger).join('\n\n')+'\n'],
    ['mod/tidefall/localization/'+lang+'/tfstatus_qa_l_'+lang+'.yml',
     '\uFEFFl_'+lang+':\n'+lines.join('\n')+'\n']
  ]);
}

function inventory(folder) {
  const files=new Set();
  function walk(dir) {
    const stat=fs.lstatSync(dir);
    assert(!stat.isSymbolicLink(),'Unexpected link: '+dir);
    if (stat.isDirectory()) {
      for (const name of fs.readdirSync(dir)) walk(path.join(dir,name));
    } else {
      assert(stat.isFile() && stat.nlink===1,'Unexpected file type or link: '+dir);
      files.add(slash(path.relative(folder,dir)));
    }
  }
  walk(path.join(folder,'mod'));
  return files;
}

function compare(dir,originals,additional) {
  const files = inventory(dir);
  assert.deepEqual(files,new Set([...originals,...additional.keys()]),'Unexpected QA files');
  for(const rel of originals) {
    assert(fs.readFileSync(path.join(original,rel)).equals(fs.readFileSync(path.join(dir,rel))),
      'QA differs from candidate: '+rel);
  }
  for(const [rel,data] of additional)
    assert.equal(fs.readFileSync(path.join(dir,rel),'utf8'),data,'Probe changed: '+rel);
  assert.deepEqual(JSON.parse(read(path.join(dir,'dlc_load.json'))),JSON.parse(read(path.join(original,'dlc_load.json'))));
}

function settings(lang) {
  // Keep probes independent of earlier QA runs and the local player's settings.
  const text=`"game"={
  "cloud_save"={ version=0 enabled=no }
  "rich_presence"={ version=0 enabled=no }
}
"System"={
  "language"={ version=0 value="l_${lang}" }
}
`;
  verifySettings(text,lang);
  return text;
}

function verifySettings(text,lang) {
  assert.equal(text.match(/"language"\s*=\s*\{[^}]*?\bvalue\s*=\s*"([^"]+)"/)?.[1],'l_'+lang);
  assert.equal(text.match(/"rich_presence"\s*=\s*\{[^}]*?\benabled\s*=\s*(\w+)/)?.[1],'no');
}

function dictionary(lang) {
  const file=path.join(original,'mod/tidefall/localization/'+lang+'/tf_world_l_'+lang+'.yml');
  const data=read(file);
  assert(data.startsWith('l_'+lang+':'),file);
  const dict=new Map([...data.matchAll(/^\s*(tf_(?:rp|name)_\w+):\d*\s+"([^"]*)"/gm)].map(m=>[m[1],m[2]]));
  for (const {id,ruler,key=id} of tests) {
    assert(dict.get('tf_rp_'+key),'Missing tf_rp_'+key);
    assert(dict.get('tf_name_'+ruler),'Missing tf_name_'+ruler);
  }
  return dict;
}

function checkLines(debug,lang,dict) {
  let n=0;
  for(const {id,ruler,key=id} of tests) {
    const marker='TFSTATUS '+id+'|';
    const rows=debug.split(/\r?\n/).filter(row=>row.includes(marker));
    assert(rows.length,'No rendered debug line for '+id);
    for(const row of rows) {
      const [actual,full,tail]=row.slice(row.indexOf(marker)+marker.length).split('|');
      assert(tail!==undefined && full?.trim() && !/tf_name_|[<\[]|GetFullName/.test(full),row);
      assert(full.includes(dict.get('tf_name_'+ruler)),'Unexpected name in '+row);
      assert(!full.includes('苇泽苇泽'),row);
      const status=dict.get('tf_rp_'+key);
      const expected=status+(lang==='english'?' ':'')+full;
      assert.equal(actual,expected,id+' rendered '+actual+' instead of '+expected);
      n++;
    }
    if (process.env.TF_STATUS_VERBOSE==='1') {
      console.log(rows[0].slice(rows[0].indexOf(marker)).split('|')[1]
        .replace(/\x15(?:ONCLICK:CHARACTER,\d+ |TOOLTIP:CHARACTER,\d+ |L |!)/g,''));
    }
  }
  console.log(lang,tests.length,'status cases,',n,'rendered lines matched');
}

function main([action,name,lang,...rest]) {
  assert(['prepare','verify'].includes(action) && Object.hasOwn(byLang,lang) &&
    new RegExp('^'+byLang[lang]+'[0-9]+$').test(name) && !rest.length,
    'Usage: check-presence.cjs prepare|verify rpzh120 simp_chinese (or rpen120 english)');
  const dir=path.join(work,name);
  const files=inventory(original);
  assert(files.has(entry),'Candidate lacks '+entry);
  const dict=dictionary(lang),extra=extras(lang);
  const marker=path.join(dir,'tfstatus-qa.json');
  if(fs.existsSync(dir))assert(!fs.lstatSync(dir).isSymbolicLink(),'Unsafe destination');
  if(action==='prepare') {
    const config=settings(lang);
    if (fs.existsSync(dir) && fs.readdirSync(dir).length) {
      assert(fs.existsSync(marker) && JSON.parse(read(marker)).lang===lang,'Refusing a non-QA directory');
      for(const rel of ['tfstatus-qa.json','pdx_settings.txt','dlc_load.json','mod']) {
        const p=path.join(dir,rel);
        if(fs.existsSync(p))assert(!fs.lstatSync(p).isSymbolicLink() && (rel==='mod'||fs.statSync(p).nlink===1));
      }
      if(fs.existsSync(path.join(dir,'mod'))) {
        for(const rel of inventory(dir))
          assert(files.has(rel)||extra.has(rel),'Unexpected file, use a new QA suffix: '+rel);
      }
    }
    fs.mkdirSync(dir,{recursive:true});
    fs.writeFileSync(marker,JSON.stringify({name,lang}));
    fs.cpSync(path.join(original,'mod'),path.join(dir,'mod'),{recursive:true});
    fs.copyFileSync(path.join(original,'dlc_load.json'),path.join(dir,'dlc_load.json'));
    fs.writeFileSync(path.join(dir,'pdx_settings.txt'),config);
    for(const [rel,data] of extra) {
      assert(!files.has(rel),'QA name collision');
      fs.writeFileSync(path.join(dir,rel),data,'utf8');
    }
    compare(dir,files,extra);
    console.log('Prepared',dir,lang,tests.length,'offline status probes');
    return;
  }
  compare(dir,files,extra);
  verifySettings(read(path.join(dir,'pdx_settings.txt')),lang);
  const logs=path.join(dir,'logs'),debug=read(path.join(logs,'debug.log')),err=read(path.join(logs,'error.log'));
  assert(fs.statSync(path.join(logs,'debug.log')).mtimeMs>=fs.statSync(marker).mtimeMs,'Stale debug log');
  assert(debug.includes('Tidefall|mod/tidefall.mod|Enabled') && debug.includes('Completed running through post-history.'),'Incomplete CK3 load');
  const failures=err.split(/\r?\n/).filter(x=>/tfstatus|tf_rp_|rich_presence_flavor_status|Script system error!/i.test(x));
  assert(!failures.length,failures.slice(0,6).join('\n'));
  checkLines(debug,lang,dict);
}
if(require.main===module)main(process.argv.slice(2));
module.exports={tests,extras,settings,checkLines};
