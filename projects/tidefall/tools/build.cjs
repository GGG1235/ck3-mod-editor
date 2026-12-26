'use strict';
// Run after the editor's production build. Use its map, scripting, localization and history APIs.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root=path.resolve(__dirname,'..'), work=path.join(root,'work');
const core=require('../../../dist-electron/core/index.js');
const editor=require('../../../dist-electron/electron/modManager.js');
const maps=require('../../../dist-electron/electron/mapService.js');
const world=require('../../../dist-electron/electron/worldService.js');
const {writeUtf8File,walkFilesRecursive}=require('../../../dist-electron/electron/fsUtils.js');
const realms=require('./realms.json').map(r=>({...r,baseCulture:r.culture,culture:'tf_'+r.id}));
const positions=require('../work/positions.json'),centers=require('../work/centers.json');
const folder='tidefall', parentDir=path.join(work,'user','mod'), modPath=path.join(parentDir,folder);
const desc={name:'潮痕纪 · 沉钟之海 | Tidefall',version:'0.11.2',supportedVersion:'1.21.2',picture:'thumbnail.png',
  tags:['Total Conversion','Alternate History','Map','Events','Characters'],
  replacePaths:['map_data','map_data/geographical_regions','gfx/map/map_object_data','gfx/map/map_object_data/generated','content_source/map_objects/masks',
    'history/characters/han','history/titles/ce3','common/bookmarks/bookmarks','common/bookmarks/challenge_characters',
    'common/bookmarks/groups','common/coat_of_arms/dynamic_definitions',
    'common/landed_titles','common/province_terrain','common/dynasties','common/dynasty_houses',
    'common/bookmarks','common/trade/county_potential_trade_goods',
    'common/religion/holy_site_types','common/roads/road_types',
    'history/characters','history/titles','history/provinces','history/province_mapping','history/cultures',
    'history/faiths','history/wars','history/artifacts','history/situations','history/struggles']};
fs.mkdirSync(modPath,{recursive:true});
const save=(p,s,bom=true)=>writeUtf8File(path.join(modPath,p),s,{bom,lineEnding:'lf'});
save('descriptor.mod',core.serializeModDescriptor(desc,{includePath:false}),false);
writeUtf8File(modPath+'.mod',core.serializeModDescriptor(desc,{includePath:true,externalPathId:folder}),{bom:false});
fs.writeFileSync(path.join(work,'user','dlc_load.json'),JSON.stringify({disabled_dlcs:[],enabled_mods:['mod/tidefall.mod']}));
const dict=new Map(),files=new Map();
function loc(key,zh,en){
  assert(key&&zh&&en,'Empty localization '+key);
  if(dict.has(key))assert.deepEqual(dict.get(key),[zh,en],key);
  dict.set(key,[zh,en]);
}
function put(rel,src){
  assert(!files.has(rel),rel);
  files.set(rel,src.trimEnd()+'\n');
}
const game=path.join(require('../../../dist-electron/electron/settings.js').loadSettings().ck3InstallPath,'game');
const context={put,loc,realms,positions,centers,game};
require('./regions.cjs')(context);
require('./compat.cjs')(context);
for(const key of ['christian','muslim']) put('common/holy_orders/00_'+key+'_holy_orders.txt','# No historical holy orders in this world.');
const keysOf=dir=>fs.readdirSync(path.join(game,dir)).filter(f=>f.endsWith('.txt')).flatMap(f=>
  core.parseClausewitz(fs.readFileSync(path.join(game,dir,f),'utf8')).ast.statements.filter(s=>s.kind==='assignment'&&s.value.kind==='block').map(s=>s.key));
put('common/religion/holy_site_types/tf_compat.txt',keysOf('common/religion/holy_site_types').map(k=>k+' = { is_dynamic = yes }').join('\n'));
context.people=require('./people.cjs')(context);
require('./traits.cjs')(context);
require('./talent.cjs')(context);
require('./chronicles.cjs')(context);
require('./wanderers.cjs')(context);
require('./isolation.cjs')(context);
require('./historical.cjs')(context);
require('./kingdoms.cjs')(context);
require('./compat.cjs').bounties(context,files.get('history/provinces/tf_settlements.txt'),
  files.get('common/trade/county_potential_trade_goods/tf_trade.txt'));
require('./cultures.cjs')(context);
require('./troops.cjs')(context);
require('./harbor-mesh.cjs')(context);
require('./preview-landmarks.cjs');
require('./gazetteer.cjs')(context);
require('./caravan.cjs')(context);
require('./story.cjs')(context);
require('./presence.cjs')(context);
const roadFile='common/roads/road_types/tf_routes.txt';
const routes=fs.readFileSync(path.join(work,'roads',roadFile),'utf8');
put(roadFile,routes);
const town=id=>dict.get('PROV'+id);
for(const [k,a,b] of routes.matchAll(/tf_route_(\d+)_(\d+)/g)){
  loc(k,town(a)[0]+'至'+town(b)[0]+'驿道',town(a)[1]+'–'+town(b)[1]+' Road');
}
const positionsOut=positions.map((v,i)=>{const [r,g,b]=require('../work/palette.json')[i+1];return {id:v.id,r,g,b,name:v.name}});
const m=maps.saveMapProvinces({modPath,provincesPngBase64:fs.readFileSync(path.join(work,'provinces.png')).toString('base64'),definitions:positionsOut,backup:false});
assert.equal(m.definitionCount,positions.length);
fs.cpSync(path.join(work,'resources'),modPath,{recursive:true});
fs.cpSync(path.join(work,'roads','gfx'),path.join(modPath,'gfx'),{recursive:true});
fs.copyFileSync(path.join(root,'art','bell.png'),path.join(modPath,'thumbnail.png'));
save('map_data/default.map',[
 'definitions = "definition.csv"','provinces = "provinces.png"','rivers = "rivers.png"',
 'topology = "heightmap.heightmap"','adjacencies = "adjacencies.csv"','island_region = "island_region.txt"',
 'seasons = "seasons.txt"',`sea_zones = RANGE { 513 ${positions.length} }`,''
].join('\n'),false);
save('map_data/adjacencies.csv','From;To;Type;Through;start_x;start_y;stop_x;stop_y;Comment\n-1;-1;;-1;-1;-1;-1;-1;\n',false);
put('map_data/island_region.txt','# One connected continent. No isolated land clusters.');
put('map_data/geographical_regions/entrepot_regions.txt','entrepot_counties_region = { counties = { '+realms.map(r=>r.county).join(' ')+' } }');
put('map_data/seasons.txt',['winter','spring','summer','autumn'].flatMap((season,i)=>{
  const start=['12.01','03.01','06.01','09.01'][i],end=['02.28','05.31','08.31','11.30'][i];
  return [season,'tree_'+season,'tree_'+season+'2'].map(k=>`${k} = { start_date = 00.${start} end_date = 00.${end} }`);
}).join('\n'));
put('common/defines/zz_tf_map.txt','NJominiMap = { WORLD_EXTENTS_X = 2047 WORLD_EXTENTS_Y = 50 WORLD_EXTENTS_Z = 1023 WATERLEVEL = 3 }\nNGame = { BENCHMARK_OBSERVE_CHARACTER = k_tf_mist }');
put('common/defines/graphic/zz_tf_camera.txt','NCamera = { PANNING_WIDTH = 2048 PANNING_HEIGHT = 1024 START_ZOOM_STEP = 21 }\nNGraphics = { SURROUND_MAP_INNER_RECT = { 0.0 0.0 2048.0 1024.0 } FLAT_MAP_ZOOM_STEP = 19 }\nNMainMenu = { DEFAULT_MAIN_BOOKMARK_CHARACTER = "tf_bm_mist" DEFAULT_HEIR_BOOKMARK_CHARACTER = "tf_bm_dawn" DEFAULT_SECONDARY_BOOKMARK_CHARACTER = "tf_bm_pine" }');
put('common/event_backgrounds/tf_scenes.txt',[
 ['bell','courtyard','castle_courtyard_western'],
 ['hall','corridor','castle_corridor_night'],
 ['storm','battlefield','battlefield_gloomy']
].map(([name,env,ambience])=>`tf_${name} = {
\tbackground = {
\t\treference = "gfx/interface/illustrations/event_scenes/tf_${name}.dds"
\t\tenvironment = "environment_event_${env}"
\t\tambience = "event:/SFX/Events/Backgrounds/${ambience}"
\t}
}`).join('\n'));
// Avoid the historical bookmark's on-start invasions, specific dynasty spawns and scripted territorial changes.
put('common/on_action/game_start.txt',`on_game_start = {
\teffect = {
\t\tset_global_variable = { name = is_game_start_date days = 1 }
\t\tset_global_variable = { name = start_epidemic_grace value = yes years = 8 }
\t\tset_global_variable = mongols_have_appeared
\t\tset_global_variable = { name = natural_disaster_initial_grace_period years = natural_disaster_initial_grace_period_years }
\t\tsetup_rite_tenet_permissions_effect = yes
\t}
}
on_game_start_after_lobby = {
\teffect = {
\t\tset_global_variable = game_has_started
\t\tevery_in_global_list = {
\t\t\tvariable = rd_chars_needing_regencies
\t\t\ttrigger_event = diarchy.0011
\t\t\tsave_temporary_scope_as = tf_regent_candidate
\t\t\tremove_list_global_variable = { name = rd_chars_needing_regencies target = scope:tf_regent_candidate }
\t\t}
\t}
}`);
const layers=['building','unit','activities','travel','combat','special_building','map','temp','effects'];
put('gfx/map/map_object_data/game_object_layers.txt',layers.map(n=>`layer = { name = "${n}_layer" fade_in = 0 fade_out = 9 category = "" masks = "" visibility_tags = "" }`).join('\n'));
for(const [file,name,layer,dx,dz] of [
 ['building','buildings','building',0,0],['special_building','special_building','building',2,-1],
 ['entrepot','entrepot','building',-2,1],['combat','combat','unit',0,2],
 ['siege','siege','unit',1,-2],['stack','unit_stack','unit',-2,-1],
 ['other_stack','unit_stack_other_owner','unit',-2,2],['player_stack','unit_stack_player_owned','unit',2,2]
]){
 const rows=positions.filter(v=>layer==='unit'||v.id<=512).map(v=>
  `\t\t{ id = ${v.id} position = { ${v.x+dx}.5 0.0 ${v.z+dz}.5 } rotation = { 0.0 0.0 0.0 1.0 } scale = { 1.0 1.0 1.0 } }`);
 put('gfx/map/map_object_data/'+file+'_locators.txt',`game_object_locator = {
\tname = "${name}"
\trender_pass = Map
\tclamp_to_water_level = ${file==='siege'?'no':'yes'}
\tgenerated_content = no
\tlayer = "${layer}_layer"
\tinstances = {
${rows.join('\n')}
\t}
}`);
}
for(const [relativePath,content] of files){
  const result=editor.writeModFile({modPath,relativePath,content,bom:true,backup:false,validate:true});
  if(!result.success)throw new Error(relativePath+' '+JSON.stringify(result.issues.filter(i=>i.severity==='error').slice(0,3)));
  const warnings=result.issues.filter(i=>i.severity==='warning');
  if(warnings.length)console.log(relativePath,'warnings',warnings.length,warnings[0].message.slice(0,150));
}
for(const [n,language] of ['simp_chinese','english'].entries()){
 const entries=[...dict].map(([key,values])=>({key,value:values[n],version:0}));
 const relativePath='localization/'+language+'/tf_world_l_'+language+'.yml';
 const result=editor.saveLocalization({modPath,relativePath,language,entries,backup:false});
 assert.deepEqual(result.issues.filter(i=>i.severity==='error').slice(0,3),[]);
 assert.equal(editor.readLocalization(modPath,relativePath).entries.length,dict.size);
}
for(const rel of walkFilesRecursive(modPath).map(f=>path.relative(modPath,f).replaceAll('\\','/'))){
 if(!files.has(rel)&&!['map_data/default.map','map_data/definition.csv','map_data/adjacencies.csv','map_data/provinces.png','descriptor.mod','thumbnail.png'].includes(rel)&&!rel.startsWith('localization/')&&!fs.existsSync(path.join(work,'resources',rel)))throw Error('Untracked content in staging folder: '+rel);
}
const map=maps.loadMapBundle(modPath);
const titles=world.readLandedTitles(modPath,'common/landed_titles/tf_lands.txt');
const history=world.readHistoryTitles(modPath,'history/titles/tf_coronation.txt');
const provinces=world.readHistoryProvinces(modPath,'history/provinces/tf_settlements.txt');
const books=world.readBookmarks(modPath,'common/bookmarks/bookmarks/tf_bookmarks.txt');
const eventFile={entries:['tf_sea_events','tf_pedigree','tf_talent_events','tf_wanderers','tf_gazetteer','tf_road','tf_schism','tf_presence'].flatMap(name=>editor.readEvents(modPath,'events/'+name+'.txt').entries)};
const count=[...realms.map(r=>r.id),'wanderers'].reduce((sum,key)=>sum+world.readHistoryCharacters(modPath,'history/characters/tf_'+key+'.txt').totalCount,0);
const stats={map:[map.width,map.height],definitions:map.definitions.length,empires:titles.titles.length,heldTitles:history.entries.length,settlements:provinces.entries.length,bookmarks:books.bookmarks.length,people:count,events:eventFile.entries.length,localizations:dict.size};
console.log(stats);
assert.equal(stats.settlements,512);assert.equal(stats.heldTitles,168);assert.equal(count,355);assert.equal(stats.events,140);
assert.equal(stats.bookmarks,3);
fs.writeFileSync(path.join(work,'stats.json'),JSON.stringify(stats,null,2));
console.log('Editor readback OK',modPath);
