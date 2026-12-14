import { KEY, STYLE_PROMPT_KEY, literalMacros, readStyle, stylePrompt } from './core.js?v=1.2.0';
import {mountWizard} from './panel.js?v=1.2.0';
import { default_user_avatar, getRequestHeaders, extension_prompt_types, extension_prompt_roles } from '/script.js';
import { initPersona, getUserAvatars, setUserAvatar, setPersonaLockState, persona_description_positions, user_avatar } from '/scripts/personas.js';

const FOLLOW = '@follow', DEFAULT = '@default', MANAGE = '@manage', NATIVE = '@native', LIBRARY = '@library';
const ctx = () => globalThis.SillyTavern?.getContext?.();
function activeChat(c) {
    const id = c?.getCurrentChatId?.();
    if (id === null || id === undefined || id === '') return null;
    return JSON.stringify([c.groupId ?? null, c.characters?.[c.characterId]?.avatar ?? c.characterId ?? null, id]);
}
function randomId() {
    if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
}
let selectors, working = false, homeEntry;
function settings(c = ctx()) {
    const all = c.extensionSettings;
    if (!all[KEY] || typeof all[KEY] !== 'object') all[KEY] = {};
    const prefs = all[KEY];
    if (!Array.isArray(prefs.styles)) prefs.styles = [];
    return prefs;
}
function report(error) {
    const msg = error instanceof Error ? error.message : String(error || '操作未完成。');
    if (wizard?.node.open) wizard.status(msg,true);
    else if (globalThis.toastr?.warning) globalThis.toastr.warning(msg);
    else console.warn('[人设与风格]',msg);
}
function selectOption(select, value, label) {
    const item = document.createElement('option');
    item.value = value;
    item.textContent = label;
    select.append(item);
}
function setStylePrompt(generationType) {
    const c = ctx();
    const id = activeChat(c);
    const conversational = !['quiet','impersonate'].includes(generationType);
    const style = id && conversational ? readStyle(settings(c), c.chatMetadata) : null;
    c.setExtensionPrompt(STYLE_PROMPT_KEY, stylePrompt(style), extension_prompt_types.IN_PROMPT, 0, false, extension_prompt_roles.SYSTEM, () => Boolean(id && activeChat(ctx()) === id));
}
function refresh() {
    if (!selectors) return;
    const c=ctx(),prefs=settings(c),id=activeChat(c),user=c.powerUserSettings||{};
    const names=user.personas||{}, p=selectors.persona, s=selectors.style;
    const lock=id&&c.chatMetadata?.persona;
    // For an unbound chat show what SillyTavern is already using, without offering a redundant mode.
    const pickedAvatar=lock || (id && user_avatar);
    p.replaceChildren();s.replaceChildren();
    if(!id){
        selectOption(p,LIBRARY,'人设库');
        selectOption(s,LIBRARY,'风格库');
        p.options[0].disabled=true;s.options[0].disabled=true;
    } else {
        if(!names[pickedAvatar] && pickedAvatar!==prefs.neutralAvatar){
            selectOption(p,NATIVE,'人设：'+(c.name1||'User'));
            p.options[0].disabled=true;
        }
        selectOption(p,FOLLOW,'人设：跟卡');
        selectOption(s,DEFAULT,'风格：不加风格');
    }
    for(const [avatar,name] of Object.entries(names)){
        if(avatar!==prefs.neutralAvatar)selectOption(p,'p:'+avatar,'人设：'+name);
    }
    selectOption(p,MANAGE,'新建人设…');
    for(const row of prefs.styles)if(typeof row?.id==='string')selectOption(s,'s:'+row.id,'风格：'+row.name);
    selectOption(s,MANAGE,'新建／编辑风格…');
    if(!id){p.value=s.value=LIBRARY;}
    else{
        const follow=Boolean(pickedAvatar && pickedAvatar===prefs.neutralAvatar);
        if(follow)p.value=FOLLOW;
        else if(pickedAvatar&&names[pickedAvatar])p.value='p:'+pickedAvatar;
        else {
            if(!Array.from(p.options).some(o=>o.value===NATIVE)){
                selectOption(p,NATIVE,'人设：'+(c.name1||'User'));
                Array.from(p.options).find(o=>o.value===NATIVE).disabled=true;
            }
            p.value=NATIVE;
        }
        const style=readStyle(prefs,c.chatMetadata);s.value=style?'s:'+style.id:DEFAULT;
    }
    p.disabled=s.disabled=working;
    p.title=p.selectedOptions[0]?.textContent||'';
    s.title=s.selectedOptions[0]?.textContent||'';
    if(homeEntry)homeEntry.hidden=Boolean(id);
}
function isNeutral(c, id) {
    const d = c.powerUserSettings?.persona_descriptions?.[id];
    return Boolean(c.powerUserSettings?.personas?.[id] && d && !String(d.description || '').trim() && !d.lorebook && d.position === persona_description_positions.NONE);
}
async function createNativePersona({ name, text, neutral = false }) {
    const id = 'psl-' + randomId() + '.png';
    const avatarImage = await fetch(new URL(default_user_avatar, document.baseURI));
    if (!avatarImage.ok) throw new Error('无法读取酒馆的默认头像。');
    const file = new File([await avatarImage.blob()], 'avatar.png', {type:'image/png'});
    const form = new FormData();
    form.append('avatar', file);
    form.append('overwrite_name', id);
    const response = await fetch('/api/avatars/upload', {
        method:'POST', headers:getRequestHeaders({omitContentType:true}), body:form,
    });
    if (!response.ok) throw new Error('酒馆未能创建人设头像（HTTP ' + response.status + '）。');
    const data = await response.json();
    const returned = typeof data?.path === 'string' ? data.path.split(/[\\/]/).at(-1) : '';
    if (!returned || !/^psl-[a-f0-9-]+\.png$/i.test(returned)) throw new Error('酒馆未返回可用的人设头像。');
    await initPersona(returned, name, literalMacros(text), neutral ? '跟卡（不注入）' : '', {
        position:neutral ? persona_description_positions.NONE : persona_description_positions.IN_PROMPT,
        lorebook:'',
    });
    await getUserAvatars(true, returned).catch(() => {});
    return returned;
}
async function getNeutral() {
    const c = ctx(), prefs = settings(c);
    if (isNeutral(c, prefs.neutralAvatar)) return prefs.neutralAvatar;
    const id = await createNativePersona({name:'User',text:'',neutral:true});
    const fresh = ctx();
    settings(fresh).neutralAvatar = id;
    fresh.saveSettingsDebounced();
    return id;
}
async function usePersona(value, chatId) {
    if (!chatId || activeChat(ctx()) !== chatId) throw new Error('聊天已切换，请重新选择。');
    if (value===NATIVE || value===LIBRARY) return;
    const avatar = value === FOLLOW ? await getNeutral() : value.slice(2);
    if (activeChat(ctx()) !== chatId) throw new Error('聊天已切换，未绑定人设。');
    if (!ctx().powerUserSettings?.personas?.[avatar]) throw new Error('此人设已不存在。');
    await setUserAvatar(avatar, {toastPersonaNameChange:false});
    if (activeChat(ctx()) !== chatId) throw new Error('聊天已切换，未绑定人设。');
    await setPersonaLockState(true, 'chat');
    if (activeChat(ctx()) === chatId) await ctx().saveMetadata();
}
async function useStyle(id, chatId) {
    const c = ctx();
    if (!chatId || activeChat(c) !== chatId) throw new Error('聊天已切换，请重新选择。');
    const meta = c.chatMetadata;
    const before = meta[KEY];
    const row = id ? settings(c).styles.find(x => x?.id === id) : null;
    if (id && !row) throw new Error('这个风格已不存在。');
    if (id) meta[KEY] = {...before, styleId:id};
    else if (before?.styleId) { const rest = {...before}; delete rest.styleId; if (Object.keys(rest).length) meta[KEY] = rest; else delete meta[KEY]; }
    else { setStylePrompt(); return; }
    try {
        await c.saveMetadata();
    } catch (e) {
        if (before === undefined) delete meta[KEY]; else meta[KEY] = before;
        setStylePrompt();
        throw e;
    }
    setStylePrompt();
}
function uiSelect(label) {
    const n = document.createElement('select');
    n.setAttribute('aria-label', label);
    return n;
}
let wizard;
async function saveWizard({panel: here,overwrite,name,text}) {
    if (here.chatId && here.chatId !== activeChat(ctx())) throw new Error('聊天已切换，未保存。');
    working = true;refresh();
    try {
        if(here.mode==='persona'){
            const avatar=await createNativePersona({name,text});
            if(!here.chatId){globalThis.toastr?.success?.('已保存到库，未应用到聊天。');return '';}
            if(activeChat(ctx())!==here.chatId)return '已另存到酒馆人设库。聊天已切换，未自动使用。';
            try {await usePersona('p:'+avatar,here.chatId);}
            catch(e){return '已另存到酒馆人设库，但未自动使用：'+e.message;}
        }else{
            const c=ctx(),prefs=settings(c);
            const ix=overwrite?prefs.styles.findIndex(x=>x?.id===here.styleId):-1;
            if(overwrite&&ix<0)throw new Error('原风格已不存在，请选「另存并使用」。');
            const id=ix<0?randomId():prefs.styles[ix].id;
            const row={id,name,text};
            if(ix<0)prefs.styles.push(row);else prefs.styles[ix]=row;
            c.saveSettingsDebounced();
            if(!here.chatId){globalThis.toastr?.success?.('已保存到库，未应用到聊天。');return '';}
            try{await useStyle(id,here.chatId);}
            catch(e){return '风格已保存，但未应用到聊天：'+e.message;}
        }
        return '';
    }finally{working=false;refresh();}
}
function showPanel(mode,{styleId=null,personaId=null,library=false}={}) {
    const c=ctx(),chatId=activeChat(c),prefs=settings(c);
    const style=mode==='style'?(styleId?prefs.styles.find(x=>x.id===styleId):chatId?readStyle(prefs,c.chatMetadata):null):null;
    const existing=personaId?{
        name:c.powerUserSettings?.personas?.[personaId]||'',
        text:c.powerUserSettings?.persona_descriptions?.[personaId]?.description||'',
    }:null;
    wizard.open({mode,chatId,style,existing,library:library||!chatId});
}
function mount() {
    const c=ctx();
    if(!c || wizard) return;
    if(typeof c.setExtensionPrompt!=='function'||typeof c.saveMetadata!=='function'){
        console.warn('[人设与风格] 此酒馆版本缺少必要的扩展接口。');return;
    }
    const form=document.getElementById('send_form');
    const controls=document.createElement('div');controls.id='psl-controls';
    const p=uiSelect('人设'),s=uiSelect('风格');
    selectors={persona:p,style:s};
    controls.append(p,s);
    if(form)form.before(controls);
    const ext=document.getElementById('extensions_settings2')||document.getElementById('extensions_settings');
    if(ext){
        homeEntry=document.createElement('button');homeEntry.type='button';homeEntry.id='psl-home';homeEntry.className='menu_button';homeEntry.textContent='人设与风格库';
        homeEntry.addEventListener('click',()=>showPanel('persona',{library:true}));
        ext.append(homeEntry);
    }else if(!form){document.body.append(controls);}
    wizard=mountWizard({
        getModel:()=>settings(ctx()).model,
        setModel:(m)=>{const c=ctx();settings(c).model=m;c.saveSettingsDebounced();},
        onSave:saveWizard,
        switchLibraryMode:(mode)=>showPanel(mode,{library:true}),
    });
    p.addEventListener('change',async ()=>{
        const value=p.value,id=activeChat(ctx());
        if(value===MANAGE){refresh();showPanel('persona');return;}
        if(!id){refresh();if(value.startsWith('p:'))showPanel('persona',{personaId:value.slice(2)});return;}
        if(working||value===NATIVE){refresh();return;}
        working=true;refresh();
        try{await usePersona(value,id);}catch(e){report(e);}finally{working=false;refresh();}
    });
    s.addEventListener('change',async ()=>{
        const value=s.value,id=activeChat(ctx());
        if(value===MANAGE){refresh();showPanel('style');return;}
        if(!id){refresh();if(value.startsWith('s:'))showPanel('style',{styleId:value.slice(2)});return;}
        if(working){refresh();return;}
        working=true;refresh();
        try{await useStyle(value===DEFAULT?null:value.slice(2),id);}catch(e){report(e);}finally{working=false;refresh();}
    });
    const reload = () => { setStylePrompt(); refresh(); };
    const {eventSource,eventTypes} = c;
    if (eventSource && eventTypes) {
        for (const name of ['CHAT_CHANGED','PERSONA_CHANGED','PERSONA_CREATED','PERSONA_UPDATED','PERSONA_RENAMED','PERSONA_DELETED']) {
            if (eventTypes[name]) eventSource.on(eventTypes[name],reload);
        }
        if (eventTypes.GENERATION_AFTER_COMMANDS) eventSource.on(eventTypes.GENERATION_AFTER_COMMANDS,setStylePrompt);
    }
    reload();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',mount,{once:true});
else mount();
