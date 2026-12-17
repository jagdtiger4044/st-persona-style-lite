import {KEY, STYLE_PROMPT_KEY, literalMacros, readStyle, stylePrompt} from './core.js?v=1.4.4';
import {newProfile, personaText, storyText, trim} from './profile.js?v=1.4.4';
import {mountWorkbench} from './workbench-panel.js?v=1.4.4';
import { default_user_avatar, getRequestHeaders, extension_prompt_types, extension_prompt_roles } from '/script.js';
import { initPersona, getUserAvatars, setUserAvatar, setPersonaLockState, persona_description_positions, user_avatar } from '/scripts/personas.js';

const dragonIcon='<svg viewBox="0 0 88 76" width="88" height="76" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><image x="6" y="0" width="76" height="76" href="data:image/webp;base64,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"/></svg>';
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
