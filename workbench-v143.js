import {KEY, STYLE_PROMPT_KEY, literalMacros, readStyle, stylePrompt} from './core.js?v=1.4.3';
import {newProfile, personaText, storyText, trim} from './profile.js?v=1.4.3';
import {mountWorkbench} from './workbench-panel.js?v=1.4.3';
import { default_user_avatar, getRequestHeaders, extension_prompt_types, extension_prompt_roles } from '/script.js';
import { initPersona, getUserAvatars, setUserAvatar, setPersonaLockState, persona_description_positions, user_avatar } from '/scripts/personas.js';

const dragonIcon='<svg viewBox="0 0 88 76" width="88" height="76" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><defs><path id="tt-book-title-arc" d="M6 48Q44 -13 82 48"/></defs><g fill="none" transform="translate(14.4 18) scale(1.85)"><g stroke="#211B31" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round"><path d="M8.6 13.2C4.9 10.8 4.4 6.7 6.8 4.5c.4 3.2 2.5 4.1 5 5.1m11.6 3.6c3.7-2.4 4.2-6.5 1.8-8.7-.4 3.2-2.5 4.1-5 5.1" fill="#FFF0D4"/><path d="M7.6 16 4.3 14.7l1 4.1 3.4 1.7m15.7-4.5 3.3-1.3-1 4.1-3.4 1.7" fill="#E7C6F3"/><path d="M7.1 15a8.9 8.9 0 0 1 17.8 0v6.4l2 3.3-4.6-1.2-1.6 1.9H11.3l-1.6-1.9-4.6 1.2 2-3.3Z" fill="#F5F2FF"/><path d="M9.2 15.3c2.2-.3 4.2-1.9 5.2-4.2.4 1.8 2.1 3.3 4.2 3.8l-.1-2c1 1.3 2.6 2.1 4.3 2.4v4.1c0 3.2-3.2 5.2-6.8 5.2s-6.8-2-6.8-5.2Z" fill="#FFF0E9"/></g><g fill="#7954B1"><ellipse cx="12.6" cy="18" rx="1.32" ry="1.75"/><ellipse cx="19.4" cy="18" rx="1.32" ry="1.75"/></g><g fill="#fff"><circle cx="12.25" cy="17.35" r=".45"/><circle cx="19.05" cy="17.35" r=".45"/></g><path d="M8 28a8 8 0 0 1 16 0" fill="#B897EB" stroke="#211B31" stroke-width="1.3"/><path d="M9.5 22.4c2.8-.9 4.9-.6 6.5.7 1.6-1.3 3.7-1.6 6.5-.7v6.1c-2.8-.9-4.9-.6-6.5.7-1.6-1.3-3.7-1.6-6.5-.7Z" fill="#C3A5FF" stroke="#211B31" stroke-width="1.3" stroke-linejoin="round"/><path d="M16 23.7V28m-4.2-3.6 1.9.2m4.6 0 1.9-.2" stroke="#61429A" stroke-width="1.1" stroke-linecap="round"/><g fill="#FFF0E9" stroke="#211B31" stroke-width=".8"><circle cx="10.1" cy="26" r="1.4"/><circle cx="21.9" cy="26" r="1.4"/></g></g><text fill="#f5e8ff" stroke="#21192d" stroke-width="2.1" paint-order="stroke" stroke-linejoin="round" font-family="Microsoft YaHei UI,PingFang SC,Noto Sans CJK SC,system-ui,sans-serif" font-size="13.3" font-weight="800" text-anchor="middle"><textPath href="#tt-book-title-arc" startOffset="50%" textLength="55" lengthAdjust="spacing">玩法档案</textPath></text></svg>';
function dragonRail(form) {
    if(!form?.parentNode)return null;
    let rail=document.getElementById('tt-dragon-launch-rail');
    if(!rail){
        rail=document.createElement('div');rail.id='tt-dragon-launch-rail';
        rail.style.cssText='display:flex;align-items:center;flex-wrap:wrap;gap:0 12px;width:100%;min-width:0;box-sizing:border-box;flex:0 0 auto;padding:0 6px';
    }
    if(rail.parentNode!==form.parentNode||rail.nextElementSibling!==form)form.before(rail);
    return rail;
}
const NONE='@none', MANAGE='@manage', LEGACY='@legacy';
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
let picker, controls, working=false, homeEntry, wizard;
function settings(c = ctx()) {
    const all = c.extensionSettings;
    if (!all[KEY] || typeof all[KEY] !== 'object') all[KEY] = {};
    const prefs = all[KEY];
    if (!Array.isArray(prefs.styles)) prefs.styles = [];
    if (!Array.isArray(prefs.profiles)) prefs.profiles=[];
    return prefs;
}
function report(error) {
    const msg = error instanceof Error ? error.message : String(error || '操作未完成。');
    if (globalThis.toastr?.warning) globalThis.toastr.warning(msg);
    else console.warn('[人设与风格]',msg);
}
function selectOption(select, value, label) {
    const item = document.createElement('option');
    item.value = value;
    item.textContent = label;
    select.append(item);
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
function currentProfile(c){
    const id=c.chatMetadata?.[KEY]?.profileId;
    return id?settings(c).profiles.find(x=>x?.id===id):null;
}
function setStylePrompt(generationType) {
    const c=ctx(), id=activeChat(c);
    const conversational=!['quiet','impersonate'].includes(generationType);
    const profile=id&&conversational?currentProfile(c):null;
    const style=id&&conversational?(profile?{text:storyText(profile)}:readStyle(settings(c),c.chatMetadata)):null;
    c.setExtensionPrompt(STYLE_PROMPT_KEY,stylePrompt(style),extension_prompt_types.IN_PROMPT,0,false,extension_prompt_roles.SYSTEM,()=>Boolean(id&&activeChat(ctx())===id));
}
function refresh(){
    if(!picker)return;
    const c=ctx(), id=activeChat(c), profile=id?currentProfile(c):null;
    const legacy=id&&!profile?readStyle(settings(c),c.chatMetadata):null;
    picker.replaceChildren();
    selectOption(picker,NONE,id?'玩法：不使用档案':'玩法档案');
    if(legacy){selectOption(picker,LEGACY,'旧风格：'+legacy.name);picker.options[1].disabled=true;}
    for(const r of settings(c).profiles) if(r?.id&&!r.hiddenFromLibrary)selectOption(picker,'p:'+r.id,'玩法：'+r.name);
    if(profile?.hiddenFromLibrary){
        selectOption(picker,'p:'+profile.id,'玩法：'+profile.name+'（已移出库，仅当前聊天保留）');
        picker.options[picker.options.length-1].disabled=true;
    }
    selectOption(picker,MANAGE,'新建／编辑玩法…');
    picker.value=profile?'p:'+profile.id:legacy?LEGACY:NONE;
    picker.disabled=working;
    picker.title=picker.selectedOptions[0]?.textContent||'';
    const form=document.getElementById('send_form');
    const rail=dragonRail(form);
    if(rail&&controls.parentNode!==rail)rail.prepend(controls);
    controls.classList.toggle('psl-profile-active',Boolean(profile||legacy));
    controls.querySelector('label').title=picker.title;
    if(homeEntry)homeEntry.hidden=Boolean(id&&form);
}
const names=(c)=>c.powerUserSettings?.personas||{};
async function avatarFor(r,c){
    if(r.personaMode==='card')return getNeutral();
    if(r.personaMode!=='custom')return null;
    if(r.avatar&&names(c)[r.avatar])return r.avatar;
    r.avatar=await createNativePersona({name:r.name,text:personaText(r)});
    c.saveSettingsDebounced();
    return r.avatar;
}
function assertChat(id){
    if(!id||activeChat(ctx())!==id)throw new Error('聊天已切换，请重新选择档案。');
}
async function restore(binding,id){
    if(!binding)return;
    const c=ctx();assertChat(id);
    if(c.chatMetadata?.persona!==binding.bound || user_avatar!==binding.bound)return;
    const target=(binding.previousLock&&names(c)[binding.previousLock])?binding.previousLock:null;
    const fallback=target||binding.previousAvatar;
    if(fallback){await setUserAvatar(fallback,{toastPersonaNameChange:false});assertChat(id);}
    await setPersonaLockState(Boolean(target),'chat');
    assertChat(id);
}
async function apply(id,chatId){
    assertChat(chatId);
    const c=ctx(), meta=c.chatMetadata, before=meta[KEY];
    const row=id?settings(c).profiles.find(r=>r?.id===id&&!r.hiddenFromLibrary):null;
    if(id&&!row)throw new Error('该档案已不存在。');
    const avatar=row?await avatarFor(row,c):null;
    assertChat(chatId);
    const previousLock=meta.persona||null, previousAvatar=user_avatar||null;
    const prior=before?.personaBinding;
    const base=prior&&prior.bound===previousLock&&prior.bound===previousAvatar
        ? {previousLock:prior.previousLock,previousAvatar:prior.previousAvatar}
        : {previousLock,previousAvatar};
    try{
        if(avatar){
            await setUserAvatar(avatar,{toastPersonaNameChange:false});
            assertChat(chatId);
            await setPersonaLockState(true,'chat');
            assertChat(chatId);
        }else if(prior){await restore(prior,chatId);}
        const now={...before};
        delete now.styleId;delete now.profileId;delete now.personaBinding;
        if(row){now.profileId=row.id;if(avatar)now.personaBinding={...base,bound:avatar};}
        if(Object.keys(now).length)meta[KEY]=now;else delete meta[KEY];
        await c.saveMetadata();
    }catch(e){
        if(activeChat(ctx())===chatId){
            if(before===undefined)delete meta[KEY];else meta[KEY]=before;
            if(previousAvatar&&user_avatar!==previousAvatar)await setUserAvatar(previousAvatar,{toastPersonaNameChange:false}).catch(()=>{});
            if(activeChat(ctx())===chatId){
                if(previousLock)meta.persona=previousLock;else delete meta.persona;
                await c.saveMetadata().catch(()=>{});
            }
        }
        throw e;
    }finally{setStylePrompt();}
}
function library(){
    const c=ctx(), p=settings(c);
    return [
        ...p.profiles.filter(x=>x?.id&&!x.hiddenFromLibrary).map(x=>({id:'p:'+x.id,label:x.name})),
        ...p.styles.filter(x=>x?.id).map(x=>({id:'s:'+x.id,label:'旧风格 · '+x.name})),
        ...Object.entries(names(c)).filter(([id])=>id!==p.neutralAvatar&&!p.profiles.some(v=>v?.avatar===id))
            .map(([id,name])=>({id:'n:'+id,label:'酒馆人设 · '+name})),
    ];
}
function importDraft(value){
    const c=ctx(), p=settings(c), id=value.slice(2);
    if(value.startsWith('p:'))return p.profiles.find(x=>x?.id===id&&!x.hiddenFromLibrary);
    if(value.startsWith('s:')){
        const old=p.styles.find(x=>x?.id===id);if(!old)return;
        const out=newProfile(old.name);out.parts.voice.text=old.text;return out;
    }
    if(value.startsWith('n:')){
        const name=names(c)[id],description=c.powerUserSettings?.persona_descriptions?.[id]?.description;
        if(!name)return;
        const out=newProfile(name);out.personaMode='custom';out.parts.persona.text=description||'';return out;
    }
}
function saveApi(data){
    const c=ctx();let endpoint='';
    try{
        const u=new URL(data.endpoint);
        if(!u.username&&!u.password&&!u.search&&!u.hash&&['https:','http:'].includes(u.protocol))endpoint=u.toString();
    }catch{}
    settings(c).workbenchApi={source:data.source==='custom'?'custom':'google',endpoint,googleModel:trim(data.googleModel,200),customModel:trim(data.customModel,200)};
    c.saveSettingsDebounced();
}
function mount() {
    const c=ctx();if(!c||wizard||typeof c.setExtensionPrompt!=='function'||typeof c.saveMetadata!=='function')return;
    const ext=document.getElementById('extensions_settings2')||document.getElementById('extensions_settings');
    const form=document.getElementById('send_form');
    controls=document.createElement('div');controls.id='psl-controls';
    const decorated=document.createElement('label');decorated.className='psl-picker-with-icon';
    const icon=document.createElement('span');icon.className='psl-dragon-icon';icon.innerHTML=dragonIcon;
    picker=document.createElement('select');picker.setAttribute('aria-label','玩法档案');
    decorated.append(icon,picker);controls.append(decorated);
    const rail=dragonRail(form);
    if(rail)rail.prepend(controls);else if(!ext)document.body.append(controls);
    if(ext){
        homeEntry=document.createElement('button');homeEntry.id='psl-home';homeEntry.type='button';homeEntry.className='menu_button';homeEntry.textContent='玩法档案库';
        homeEntry.addEventListener('click',()=>wizard.open());ext.append(homeEntry);
    }
    wizard=mountWorkbench({
        getApi:()=>{const p=settings();return p.workbenchApi||{source:'google',googleModel:p.model};},
        setApi:saveApi, library, read:importDraft,
        remove(value){
            if(!value.startsWith('p:'))throw new Error('只能删除玩法档案。');
            const c=ctx(), row=settings(c).profiles.find(r=>r?.id===value.slice(2)&&!r.hiddenFromLibrary);
            if(!row)throw new Error('该档案已不在库中。');
            // Keep the row as a read-only snapshot for chats that still reference it.
            row.hiddenFromLibrary=true;
            try{c.saveSettingsDebounced();}catch(e){delete row.hiddenFromLibrary;throw e;}
            refresh();
        },
        save(data){
            const c=ctx(), p=settings(c);
            const id=randomId();p.profiles.push({...data,id});
            try{c.saveSettingsDebounced();}catch(e){p.profiles.pop();throw e;}
            refresh();
            globalThis.toastr?.success?.('已另存玩法档案，可在下拉中选择。');
        }
    });
    picker.addEventListener('change',async()=>{
        const value=picker.value, id=activeChat(ctx());
        if(value===MANAGE){const current=id?currentProfile(ctx()):null;refresh();wizard.open(current?'p:'+current.id:'');return;}
        if(!id){refresh();if(value.startsWith('p:'))wizard.open(value);return;}
        if(working||value===LEGACY){refresh();return;}
        working=true;refresh();
        try{await apply(value.startsWith('p:')?value.slice(2):null,id);}
        catch(e){report(e);}finally{working=false;refresh();}
    });
    const reload=()=>{setStylePrompt();refresh();};
    const {eventSource,eventTypes}=c;
    if(eventSource&&eventTypes){
        for(const name of ['CHAT_CHANGED','PERSONA_CHANGED','PERSONA_CREATED','PERSONA_UPDATED','PERSONA_RENAMED','PERSONA_DELETED'])if(eventTypes[name])eventSource.on(eventTypes[name],reload);
        if(eventTypes.GENERATION_AFTER_COMMANDS)eventSource.on(eventTypes.GENERATION_AFTER_COMMANDS,setStylePrompt);
    }
    reload();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
else mount();
