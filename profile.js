export const LIMIT=6000;
export const trim=(v,n=LIMIT)=>String(v??'').trim().slice(0,n);
export const SECTIONS=[
  {id:'theme',title:'题材与基调',help:'先定这是什么故事。题材可以自填，也可以跟随角色卡。',qs:[
    ['故事在哪里发生？',['现代都市','古风武侠','架空奇幻','科幻未来','跟随角色卡']],
    ['想要什么气氛？',['温暖日常','幽默轻松','悬疑紧张','冷峻写实','浪漫冒险']],
  ]},
  {id:'persona',title:'主角人设',help:'顺着前面的题材定主角。角色卡已经写好主角时，选「跟卡」，不追加玩家人设。',qs:[
    ['主角的身份是什么？',[]],
    ['主角最在意什么？',['守住承诺','查清往事','谋一个出路','保护身边的人']],
  ]},
  {id:'voice',title:'文笔与描写',help:'选你喜欢的写法，不改角色设定。',qs:[
    ['读起来像什么？',['直白利落','含蓄留白','细腻有画面','轻松口语']],
    ['更想看什么？',['人物对话','动作与场面','环境细节','人物心理']],
  ]},
  {id:'pace',title:'节奏与互动',help:'想让故事、关系和行动各推进到什么程度？',qs:[
    ['剧情怎么走？',['慢慢铺垫','张弛交替','紧凑快进','关键场景放慢']],
    ['互动怎么写？',['慢热关系','多给互动机会','自然发展不强推','玩家决定关键行动']],
  ]},
  {id:'bounds',title:'边界与世界规则',help:'说清雷区，或补一条世界观偏好。既有角色卡的设定优先。',qs:[
    ['有哪些雷区？',['不强推感情线','不替玩家说话','不突然跳时','不强行反转']],
    ['世界按什么规则运转？',['以卡片设定为准','人物知情有边界','行动要有因果','设定前后一致']],
  ]},
];
const roles=[
  [/现代|都市|校园|职场/u,['刚入行的调查记者','小店店主','回乡的旧居民','临时被派来的顾问']],
  [/古风|武侠|江湖/u,['初出山门的弟子','押镖的老江湖','隐姓埋名的郎中','奉命查案的捕快']],
  [/奇幻|魔法|异世界/u,['四处游历的学徒','流亡的使节','城镇守夜人','替人解咒的旅者']],
  [/科幻|未来|星际/u,['边境飞船技师','失联站点调查员','旧城区维修员','独立数据档案员']],
];
// Unrelated preferences can coexist; theme, main identity and primary pace are single choices.
const SINGLE_FIRST=new Set(['theme','persona','pace']);
export const isMulti=(section,index)=>index!==0||!SINGLE_FIRST.has(section.id);
export function picked(part,section,index){
  const value=part?.picks?.[index];
  const values=(Array.isArray(value)?value:[value]).filter(x=>typeof x==='string').map(x=>trim(x,100)).filter(Boolean);
  return [...new Set(values)].slice(0,isMulti(section,index)?24:1);
}
function answer(part,section,index,skipFollowCard=false){
  return picked(part,section,index).filter(x=>!skipFollowCard||x!=='跟随角色卡').join('、');
}
export function personaChoices(profile){
  const theme=profile?.parts?.theme;
  const context=[answer(theme,SECTIONS[0],0),theme?.note,theme?.text].join(' ');
  return roles.find(([k])=>k.test(context))?.[1]??['初来乍到的外来者','身怀旧事的行家','表面普通、另有身份','带着任务来的人'];
}
export const INTIMACY_GROUPS=[
  ['什么情况下会愿意靠近？',['建立信任后才亲近','重视情感连接','只有在双方明确表达意愿时','亲密不等于承诺']],
  ['平时怎么表达好感？',['会主动表达好感','更擅长用行动表达','不主动推进亲密关系']],
  ['怎样相处才舒服？',['会先沟通彼此的界限','想停下就停下','不把沉默当成同意']],
];
const INTIMACY_CHOICES=INTIMACY_GROUPS.flatMap(([,choices])=>choices);
function intimacySnapshot(value){
  const picks=Array.isArray(value?.picks)?value.picks:[];
  return {picks:INTIMACY_CHOICES.filter(x=>picks.includes(x)),note:trim(value?.note,1000)};
}
export function newProfile(name=''){
  return {name,personaMode:'native',intimacy:intimacySnapshot(),parts:Object.fromEntries(SECTIONS.map(s=>[s.id,{picks:[[],[]],note:'',text:''}]))};
}
export function partText(part, section){
  if(!part) return '';
  if(trim(part.text)) return trim(part.text);
  return trim([...section.qs.map(([q],i)=>{const a=answer(part,section,i,true);return a?q+' '+a:'';}),part.note].filter(Boolean).join('\n'));
}
export function snapshot(profile) {
  const result=newProfile(trim(profile.name,60));
  result.personaMode=['native','card','custom'].includes(profile.personaMode)?profile.personaMode:'native';
  if(result.personaMode==='custom')result.intimacy=intimacySnapshot(profile.intimacy);
  for(const s of SECTIONS){
    const p=profile.parts?.[s.id];
    result.parts[s.id]={picks:s.qs.map((_,i)=>picked(p,s,i)),note:trim(p?.note),text:trim(p?.text)};
  }
  return result;
}
export function personaText(profile) {
  if(profile.personaMode!=='custom')return '';
  const base=partText(profile.parts.persona,SECTIONS[1]);
  const {picks,note}=intimacySnapshot(profile.intimacy);
  if(!picks.length&&!note)return trim(base,5000);
  const block='【主角的成人亲密偏好（仅适用于成年角色）】\n'+[picks.join('、'),note].filter(Boolean).join('\n');
  return [trim(base,5000-block.length-2),block].filter(Boolean).join('\n\n');
}
export function storyText(profile){
  return SECTIONS.filter(s=>s.id!=='persona').map(s=>{
    const value=partText(profile.parts?.[s.id],s);
    return value?'【'+s.title+'】\n'+value:'';
  }).filter(Boolean).join('\n\n').slice(0,6000);
}
export function sectionMessages(profile,s){
  const p=profile.parts[s.id];
  const answers=s.qs.map(([q],i)=>{const a=answer(p,s,i);return a?q+' '+a:'';}).filter(Boolean).join('\n');
  return [
    {role:'system',content:'你是虚构角色扮演设定编辑。只写指定栏目，输出一段可直接编辑的简短中文正文，不输出思考过程、不代替玩家做决定、不覆盖角色卡事实或协议。题材和其余栏是背景，只用于保持一致，不要复述或重写。先遵守本栏的新答案和补充，没说的偏好不要当作已确认；可对虚构身份给一个可修改的方向。'},
    {role:'user',content:'要重写的栏目：'+s.title+'\n本栏新答案：\n'+answers+'\n本栏补充：'+trim(p.note,2000)+'\n本栏旧稿（仅供参考，如冲突以新答案为准）：'+trim(p.text,1600)+'\n其他栏目（只作背景）：\n'+SECTIONS.filter(x=>x.id!==s.id&&(x.id!=='persona'||profile.personaMode==='custom')).map(x=>x.title+'：'+trim(partText(profile.parts[x.id],x),450)).join('\n')}
  ];
}
