import { KEY, STYLE_PROMPT_KEY, MAX_STYLE, MAX_PERSONA, clean, titleOf, literalMacros, readStyle, stylePrompt, generateGemini } from './core.js';
import { default_user_avatar, getRequestHeaders, extension_prompt_types, extension_prompt_roles } from '/script.js';
import { initPersona, getUserAvatars, setUserAvatar, setPersonaLockState, persona_description_positions } from '/scripts/personas.js';

const FOLLOW = '@follow', DEFAULT = '@default', MANAGE = '@manage', NATIVE = '@native';
const SESSION_KEY = KEY + ':gemini';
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
let selectors, dialog, working = false, pending = null, panel = null;
function settings(c = ctx()) {
    const all = c.extensionSettings;
    if (!all[KEY] || typeof all[KEY] !== 'object') all[KEY] = {};
    const prefs = all[KEY];
    if (!Array.isArray(prefs.styles)) prefs.styles = [];
    return prefs;
}
function setStatus(msg, isError = false) {
    const node = dialog?.querySelector('#psl-status');
    if (node) { node.textContent = msg; node.setAttribute('role', isError ? 'alert' : 'status'); }
}
function report(error) {
    const msg = error instanceof Error ? error.message : String(error || '操作未完成。');
    if (dialog?.open) setStatus(msg, true);
    else if (globalThis.toastr?.warning) globalThis.toastr.warning(msg);
    else console.warn('[人设与风格]', msg);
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
    const c = ctx(), prefs = settings(c), id = activeChat(c);
    const names = c.powerUserSettings?.personas || {};
    const p = selectors.persona, s = selectors.style;
    p.replaceChildren(); s.replaceChildren();
    selectOption(p, NATIVE, '人设：酒馆当前');
    selectOption(p, FOLLOW, '人设：跟卡');
    for (const [avatar, name] of Object.entries(names)) {
        if (avatar !== prefs.neutralAvatar) selectOption(p, 'p:' + avatar, '人设：' + name);
    }
    selectOption(p, MANAGE, '新建人设…');
    selectOption(s, DEFAULT, '风格：默认');
    for (const row of prefs.styles) if (typeof row?.id === 'string') selectOption(s, 's:' + row.id, '风格：' + row.name);
    selectOption(s, MANAGE, '新建／编辑风格…');

    const lock = id && c.chatMetadata?.persona;
    const follow = Boolean(lock && lock === prefs.neutralAvatar);
    p.value = follow ? FOLLOW : lock && names[lock] ? 'p:' + lock : NATIVE;
    const style = id && readStyle(prefs, c.chatMetadata);
    s.value = style ? 's:' + style.id : DEFAULT;
    p.disabled = s.disabled = !id || working;
    p.title = !id ? '先打开一个聊天' : p.selectedOptions[0]?.textContent || '';
    s.title = !id ? '先打开一个聊天' : s.selectedOptions[0]?.textContent || '';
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
    if (value === NATIVE) {
        // Unbind only this chat. A native lock on the character/default is not erased.
        await setPersonaLockState(false, 'chat');
        return;
    }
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
function showPanel(mode) {
    const c = ctx(), chatId = activeChat(c);
    if (!chatId) return;
    const prefs = settings(c);
    const style = mode === 'style' ? readStyle(prefs,c.chatMetadata) : null;
    panel = {mode, chatId, styleId:style?.id || null};
    const el = id => dialog.querySelector('#psl-' + id);
    el('heading').textContent = mode === 'style' ? '故事风格' : '新建人设';
    el('tip').textContent = mode === 'style' ? '只写希望故事怎么写，不写玩家是谁。可手写，也可用 Gemini 整理。' : '只写玩家在这局是谁。可手写，也可用 Gemini 起草；保存会新建酒馆原生人设。';
    el('name').value = style?.name || '';
    el('notes').value = '';
    el('output').value = style?.text || '';
    el('output').maxLength = mode === 'style' ? MAX_STYLE : MAX_PERSONA;
    el('update').hidden = !style;
    el('model').value = prefs.model || '';
    try { el('key').value = sessionStorage.getItem(SESSION_KEY) || ''; } catch { el('key').value = ''; }
    el('api').open = false;
    setStatus('');
    dialog.showModal();
}
function createDialog() {
    const node = document.createElement('dialog');
    node.id = 'psl-dialog';
    node.setAttribute('aria-labelledby','psl-heading');
    node.innerHTML = `
<h3 id="psl-heading"></h3><p id="psl-tip" class="psl-tip"></p>
<label>名称<input id="psl-name" maxlength="60" autocomplete="off"></label>
<label>写几句要求（不用 AI 可跳过）<textarea id="psl-notes" maxlength="4000"></textarea></label>
<button id="psl-generate" type="button">用 Gemini 起草</button>
<details id="psl-api"><summary>Gemini 设置</summary>
<label>模型 ID<input id="psl-model" placeholder="gemini-…" maxlength="120" autocomplete="off"></label>
<label>API Key（仅此浏览器标签页会话记住）<input id="psl-key" type="password" autocomplete="off"></label>
<p class="psl-tip">只把上面手填的要求发给 Google；不会发送聊天室历史、角色卡或世界书。</p>
</details>
<label>可编辑正文<textarea id="psl-output"></textarea></label>
<div id="psl-status" role="status" aria-live="polite"></div>
<div class="psl-actions"><button id="psl-close" type="button">关闭</button><button id="psl-update" type="button" hidden>保存修改</button><button id="psl-save" type="button">另存并使用</button></div>`;
    document.body.append(node);
    const el = id => node.querySelector('#psl-' + id);
    const stop = () => { pending?.abort(); pending = null; };
    node.addEventListener('close', stop);
    node.addEventListener('cancel', e => { if (working) e.preventDefault(); });
    el('close').addEventListener('click', () => { if (!working) node.close(); });
    el('generate').addEventListener('click', async () => {
        if (!panel || working || pending) return;
        const here = panel;
        const a = new AbortController();
        const timer = setTimeout(() => a.abort(), 75000);
        pending = a;
        const model = clean(el('model').value,120), apiKey = el('key').value.trim();
        if (!model || !apiKey) el('api').open = true;
        el('generate').disabled = true;
        setStatus('正在起草，不会自动保存…');
        try {
            const text = await generateGemini({mode:here.mode, notes:el('notes').value, model, apiKey, signal:a.signal});
            const c = ctx();
            settings(c).model = model;
            c.saveSettingsDebounced();
            try { sessionStorage.setItem(SESSION_KEY,apiKey); } catch {}
            if (dialog.open && panel === here && pending === a) {
                el('output').value = text;
                setStatus('草稿已生成，检查后再保存。');
            }
        } catch (e) { if (node.open && panel === here) report(e.name === 'AbortError' ? '这次请求已停止或超时。' : e); }
        finally { clearTimeout(timer); if (pending === a) pending = null; if (!pending) el('generate').disabled = false; }
    });
    async function save(overwrite) {
        if (!panel || pending || working) return;
        const here = panel;
        if (here.chatId !== activeChat(ctx())) { report(new Error('聊天已切换，未保存。')); return; }
        const name = titleOf(el('name').value);
        const text = clean(el('output').value, here.mode === 'style' ? MAX_STYLE : MAX_PERSONA);
        if (!name || !text) { setStatus('请先填写名称和正文。', true); return; }
        working = true; refresh(); el('save').disabled = el('update').disabled = true;
        setStatus('正在保存…');
        try {
            if (here.mode === 'persona') {
                const avatar = await createNativePersona({name,text});
                if (activeChat(ctx()) !== here.chatId) {
                    setStatus('已另存到酒馆人设库。聊天已切换，未自动使用。');
                    return;
                }
                try { await usePersona('p:' + avatar, here.chatId); }
                catch (error) { setStatus('已另存到酒馆人设库，但未自动使用：' + error.message,true); return; }
            } else {
                const c = ctx(), prefs = settings(c);
                const ix = overwrite ? prefs.styles.findIndex(x => x?.id === here.styleId) : -1;
                if (overwrite && ix < 0) throw new Error('原风格已不存在。请选「另存并使用」。');
                const id = ix < 0 ? randomId() : prefs.styles[ix].id;
                const row = {id,name,text};
                if (ix < 0) prefs.styles.push(row); else prefs.styles[ix] = row;
                c.saveSettingsDebounced();
                try { await useStyle(id,here.chatId); }
                catch (error) { setStatus('风格已保存，但未应用到聊天：' + error.message,true); return; }
            }
            node.close();
        } catch (e) { report(e); }
        finally { working = false; refresh(); el('save').disabled = el('update').disabled = false; }
    }
    el('save').addEventListener('click', () => void save(false));
    el('update').addEventListener('click', () => void save(true));
    return node;
}
function mount() {
    const c = ctx();
    const form = document.getElementById('send_form');
    if (!c || !form || document.getElementById('psl-controls')) return;
    if (typeof c.setExtensionPrompt !== 'function' || typeof c.saveMetadata !== 'function') {
        console.warn('[人设与风格] 此酒馆版本缺少必要的扩展接口。');
        return;
    }
    const box = document.createElement('div');
    box.id = 'psl-controls';
    const p = uiSelect('人设'), s = uiSelect('风格');
    selectors = {persona:p,style:s};
    box.append(p,s);
    form.before(box);
    dialog = createDialog();
    p.addEventListener('change', async () => {
        const value = p.value;
        if (value === MANAGE) { refresh(); showPanel('persona'); return; }
        if (working) { refresh(); return; }
        const chatId = activeChat(ctx());
        working = true; refresh();
        try { await usePersona(value,chatId); } catch (e) { report(e); }
        finally { working = false; refresh(); }
    });
    s.addEventListener('change', async () => {
        const value = s.value;
        if (value === MANAGE) { refresh(); showPanel('style'); return; }
        if (working) { refresh(); return; }
        const chatId = activeChat(ctx());
        working = true; refresh();
        try { await useStyle(value === DEFAULT ? null : value.slice(2),chatId); } catch (e) { report(e); }
        finally { working = false; refresh(); }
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
