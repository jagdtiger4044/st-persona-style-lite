import { clean, geminiText } from './core.js?v=1.2.0';

const q = (id,label,options) => ({id,label,options});
export const interviews = {
  persona: [
    {title:'从身份出发', hint:'先捏个轮廓就够了，不必定名字或想完整背景。', groups:[
      q('role','这局想扮演什么样的人？',['初来乍到的外来者','身怀旧事的行家','表面普通、另有身份','带着任务来的人']),
      q('past','过去留下一条什么线索？',['欠过一个人情','刚离开熟悉的地方','经历过一次失败','有一件不愿提起的事']),
    ]},
    {title:'让人物有脾气', hint:'一个反差比十个形容词更容易演。', groups:[
      q('traits','别人第一眼会怎么看你？',['克制礼貌','嘴硬心软','热情但警觉','安静、擅长观察']),
      q('voice','平时怎么说话？',['话少但说到点上','爱用玩笑绕开真话','直来直去','先听完，再温和回应']),
    ]},
    {title:'目标与分寸', hint:'给剧情一个起点，也留些事等你在局里决定。', groups:[
      q('goal','什么事会让你主动迈一步？',['找出一件旧事的真相','保护一个人','证明自己的选择','为自己赢回自由']),
      q('limit','有哪些分寸你在意？',['不替我决定或开口','关系慢慢建立','不擅自补写我的过去','成年角色的亲密关系讲究同意']),
    ]},
  ],
  style: [
    {title:'故事是什么味道', hint:'这只影响怎么写，不决定你在这局是谁。', groups:[
      q('tone','选一个基调，也可组合。',['温暖克制','悬疑压迫','轻松日常','苍凉江湖']),
      q('prose','哪种文笔读起来舒服？',['直白清爽','短句留白','感官细腻','像镜头跟着人走']),
    ]},
    {title:'节奏与镜头', hint:'节奏看每轮发生什么，不只是字数。', groups:[
      q('pace','一轮大概推进多少？',['慢热铺垫','每轮一个有意义的变化','重点展开，过场带过','危机时加速，平时放缓']),
      q('focus','你更想看什么？',['人物对话与潜台词','动作、场景和气氛','决定带来的后果','关系变化与细节']),
    ]},
    {title:'世界与关系', hint:'把它当作偏好，不替角色卡改世界设定，也不强行安排感情线。', groups:[
      q('world','更想看怎样的世界？',['现实社会和日常细节','江湖规矩与人情','有明确规则的奇幻','世界设定随角色卡']),
      q('relationship','关系希望怎么发展？',['顺其自然，不硬推感情线','先合作，再建立信任','成人关系重视双方同意','亲密部分留白']),
    ]},
    {title:'交互与雷区', hint:'只记录你明确选择的事，没选的维持原样。', groups:[
      q('agency','希望模型怎么接你的话？',['不替玩家开口','停在需要玩家做决定的地方','不复述我的输入','多让 NPC 用行动回应']),
      q('avoid','有什么想避开？',['少用俗套转折','不要突然跳时间','不要没铺垫就改变关系','不把留白讲透']),
    ]},
  ],
};
export const getSteps = mode => interviews[mode] || interviews.persona;
export function normalizeDraft(raw,mode) {
    const draft = {name:clean(raw?.name,60), result:clean(raw?.result,mode==='style'?6000:5000), picks:{}, notes:{}, extras:{}};
    for (const [i,step] of getSteps(mode).entries()) {
        draft.notes[i] = clean(raw?.notes?.[i],350);
        for (const group of step.groups) {
            const input = raw?.picks?.[group.id];
            const extra = raw?.extras?.[group.id];
            const list = values => Array.isArray(values) ? [...new Set(values.map(s=>typeof s==='string'?clean(s,48):'').filter(Boolean))] : [];
            draft.picks[group.id] = list(input).slice(0,6);
            draft.extras[group.id] = list(extra).slice(0,3);
        }
    }
    return draft;
}
export function answerLines(mode,draft,excludeStep=-1) {
    return getSteps(mode).flatMap((s,i)=>{
        if(i===excludeStep) return [];
        return [...s.groups.flatMap(g=>(draft.picks[g.id]||[]).length ? [g.label+' '+draft.picks[g.id].join('；')] : []),
            ...(draft.notes[i]?.trim()?[s.title+'·补充：'+draft.notes[i].trim()]:[])];
    });
}
export function parseIdeas(text, step) {
    let parsed;
    try { parsed=JSON.parse(text.trim().replace(/^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$/gi,'')); } catch { throw new Error('Gemini 没有按选项格式返回，内置选项仍可继续使用。'); }
    const safe={};
    for(const g of step.groups){
        const values=Array.isArray(parsed?.[g.id])?parsed[g.id]:[];
        safe[g.id]=[...new Set(values.filter(v=>typeof v==='string').map(v=>clean(v.replace(/[\r\n]/g,' '),42)).filter(v=>v.length>=2&&!g.options.includes(v)))].slice(0,3);
    }
    if(!Object.values(safe).some(v=>v.length))throw new Error('这次没得到新的选项，内置选项仍可用。');
    return safe;
}
export async function suggestIdeas({mode, index, draft, model, apiKey, signal}) {
    const step = getSteps(mode)[index];
    if (!step) throw new Error('当前没有可建议的问答。');
    const fields = step.groups.map(g=>({key:g.id,question:g.label,alreadyShown:g.options}));
    const prompt = '为虚构故事的'+(mode==='style'?'叙事风格':'玩家人设')+'访谈给出可点击建议。每题最多3个不同方向，每项用简洁中文短语，不超过20个字；不复制已有选项，不替用户做选择。不输出思考过程或额外说明。只返回 JSON 对象，键为输入中的 key，值为建议短语字符串数组。不要推断现实个人信息。';
    const input = JSON.stringify({step:step.title,fields,answers:answerLines(mode,draft),name:draft.name||undefined});
    const reply=await geminiText({messages:[{role:'system',content:prompt},{role:'user',content:input}],model,apiKey,signal,limit:4000});
    return parseIdeas(reply,step);
}
