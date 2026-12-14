import {KEY,clean,titleOf,MAX_STYLE,MAX_PERSONA,generateGemini} from './core.js?v=1.2.0';
import {getSteps,normalizeDraft,answerLines,suggestIdeas} from './interview.js?v=1.2.0';
const STORAGE_KEY=KEY+':gemini';
const local = {
    get(k){try{return sessionStorage.getItem(k)}catch{return null}},
    set(k,v){try{sessionStorage.setItem(k,v)}catch{}},
    del(k){try{sessionStorage.removeItem(k)}catch{}},
};

export function mountWizard({getModel,setModel,onSave,switchLibraryMode}) {
  const node=document.createElement('dialog');
  node.id='psl-dialog';
  node.setAttribute('aria-labelledby','psl-heading');
  node.innerHTML=[
    '<div class="psl-shell">',
    '<header class="psl-heading"><div><div id="psl-kicker" class="psl-kicker">创作工作台</div><h2 id="psl-heading"></h2><p id="psl-tip"></p></div><button id="psl-close" class="psl-close" type="button" aria-label="关闭">×</button></header>',
    '<div class="psl-body">',
    '<div id="psl-collection" class="psl-collection" hidden><label for="psl-mode">资料库</label><select id="psl-mode"><option value="persona">玩家人设</option><option value="style">故事风格</option></select></div><div id="psl-progress" class="psl-progress" aria-live="polite"></div>',
    '<section id="psl-questions" class="psl-card"><h3 id="psl-step-title"></h3><p id="psl-step-hint" class="psl-sub"></p><div id="psl-groups"></div>',
    '<label class="psl-field">我还有一点想补充 <span>选填</span><textarea id="psl-notes" maxlength="350" rows="2" placeholder="说半句也行。例：他不轻易道歉，但会把欠的人情记很久。"></textarea></label>',
    '<button id="psl-suggest" class="psl-button psl-outline" type="button">Gemini 再给几个选项</button></section>',
    '<section id="psl-review" class="psl-card" hidden><h3>先看选了什么，再写草稿</h3><p id="psl-summary" class="psl-summary"></p>',
    '<label class="psl-field">取个名字<input id="psl-name" maxlength="60" autocomplete="off" placeholder="例如：旧梦来客 / 慢热武侠"></label>',
    '<button id="psl-generate" class="psl-button psl-outline" type="button">用 Gemini 整理成草稿</button>',
    '<label class="psl-field">可直接编辑草稿<textarea id="psl-output" rows="7" placeholder="也可以直接手写。只有你按保存，它才会进入本局。"></textarea></label></section>',
    '<details id="psl-api" class="psl-settings"><summary>Gemini 设置</summary>',
    '<label class="psl-field">模型 ID<input id="psl-model" placeholder="gemini-…" maxlength="120" autocomplete="off"></label>',
    '<label class="psl-field">API Key <span>只在此标签页会话保留</span><input id="psl-key" type="password" autocomplete="off"></label>',
    '<p class="psl-sub">只在你点 Gemini 时发送这个面板里的选项和补充；不读取或发送聊天、角色卡、世界书。</p></details>',
    '<div id="psl-status" class="psl-status" role="status" aria-live="polite"></div></div>',
    '<footer class="psl-footer"><div class="psl-footer-side"><button id="psl-prev" class="psl-button psl-outline" type="button" hidden>上一步</button><button id="psl-direct" class="psl-button psl-link" type="button">直接写草稿</button></div>',
    '<div class="psl-footer-side"><button id="psl-skip" class="psl-button psl-link" type="button">跳过本步</button><button id="psl-next" class="psl-button psl-primary" type="button">下一步</button><button id="psl-update" class="psl-button psl-outline" type="button" hidden>保存修改</button><button id="psl-save" class="psl-button psl-primary" type="button" hidden>另存并使用</button></div></footer>',
    '</div>',
  ].join('');
  document.body.append(node);
  const $=id=>node.querySelector('#psl-'+id);
  let panel=null,pending=null,saving=false;
  function status(msg,error=false) {
    $('status').textContent=msg;
    $('status').setAttribute('role',error?'alert':'status');
  }
  const keyOf=p=>KEY+':draft:v11:'+p.chatId+':'+p.mode+':'+(p.styleId||'new');
  function capture(){
    if(!panel)return;
    if(panel.step<panel.steps.length) panel.draft.notes[panel.step]=clean($('notes').value,350);
    else {panel.draft.name=$('name').value;panel.draft.result=$('output').value;}
  }
  function cache() {
    if(!panel) return;
    capture();
    local.set(keyOf(panel),JSON.stringify({step:panel.step,draft:normalizeDraft(panel.draft,panel.mode)}));
  }
  function chip(group,text,generated=false) {
    const b=document.createElement('button');
    b.type='button';
    b.className='psl-chip';
    b.textContent=text;
    if(generated)b.dataset.source='ai';
    const pressed=()=>b.setAttribute('aria-pressed',String(panel.draft.picks[group.id].includes(text)));
    b.addEventListener('click',()=>{
        if(saving||!node.open)return;
        const selected=panel.draft.picks[group.id];
        if(selected.includes(text))panel.draft.picks[group.id]=selected.filter(x=>x!==text);
        else if(selected.length<6)selected.push(text);
        else {status('这题最多留 6 个方向。',true);return;}
        pressed();cache();
    });
    pressed();
    return b;
  }
  function render(){
    const {steps,draft,step}=panel;
    const reviewing=step===steps.length;
    $('questions').hidden=reviewing;
    $('review').hidden=!reviewing;
    for(const id of ['next','skip','direct'])$(id).hidden=reviewing;
    $('prev').hidden=step===0;
    $('save').hidden=!reviewing;
    $('update').hidden=!reviewing||!panel.styleId;
    $('progress').textContent='第 '+(step+1)+' / '+(steps.length+1)+' 步 · '+(reviewing?'编辑草稿':steps[step].title);
    node.style.setProperty('--psl-progress',((step+1)*100/(steps.length+1))+'%');
    if(reviewing){
      const answers=answerLines(panel.mode,draft);
      $('summary').textContent=answers.length?answers.join('\n'):'尚未选方向。可以直接手写，或让 Gemini 给一份保留余地的起稿。';
      $('name').value=draft.name;
      $('output').maxLength=panel.mode==='style'?MAX_STYLE:MAX_PERSONA;
      $('output').value=draft.result;
      return;
    }
    const stepDef=steps[step];
    $('step-title').textContent=stepDef.title;
    $('step-hint').textContent=stepDef.hint;
    $('notes').placeholder=panel.mode==='style'?'例：平时慢一点，遇到危机再加速。':'例：看着很镇定，其实不擅长向别人求助。';
    $('notes').value=draft.notes[step]||'';
    const groups=$('groups');groups.replaceChildren();
    for(const group of stepDef.groups){
      const field=document.createElement('fieldset');field.className='psl-options';
      const legend=document.createElement('legend');legend.textContent=group.label;field.append(legend);
      const opts=document.createElement('div');opts.className='psl-chips';
      const built=new Set(group.options);
      const latest=new Set(draft.extras[group.id]||[]);
      for(const t of built)opts.append(chip(group,t));
      for(const t of new Set([...latest,...draft.picks[group.id]])) if(!built.has(t))opts.append(chip(group,t,true));
      field.append(opts);groups.append(field);
    }
    $('next').textContent=step===steps.length-1?'预览草稿':'下一步';
  }
  function move(index){
    if(!panel||saving||pending)return;
    capture();
    panel.step=Math.max(0,Math.min(panel.steps.length,index));
    render();cache();status('');
  }
  function open({mode,chatId,style,existing,library=false}){
    const p={mode,chatId,styleId:style?.id||null,steps:getSteps(mode),library};
    let stored;
    try{stored=JSON.parse(local.get(keyOf(p))||'null')}catch{}
    p.draft=normalizeDraft(stored?.draft||{name:style?.name||existing?.name,result:style?.text||existing?.text},mode);
    p.step=Number.isInteger(stored?.step)?Math.max(0,Math.min(p.steps.length,stored.step)):style||existing?p.steps.length:0;
    panel=p;
    $('collection').hidden=!library; $('mode').value=mode;
    $('save').textContent=chatId?'另存并使用':'保存到库';
    $('kicker').textContent=(mode==='style'?'叙事偏好':'玩家人设')+' · v1.2';
    $('heading').textContent=mode==='style'?'这局怎么写':'这局我是谁';
    $('tip').textContent='选几个有感觉的方向就行。题题都能跳过，不用从白纸开始。';
    $('model').value=getModel()||'';
    $('key').value=local.get(STORAGE_KEY)||'';
    $('api').open=false;
    status('');render();if(!node.open)node.showModal();
  }
  for(const input of ['name','notes','output'])$(input).addEventListener('input',cache);
  $('mode').addEventListener('change',()=>{if(pending||saving){$('mode').value=panel.mode;return;}cache();switchLibraryMode?.($('mode').value);});
  $('next').addEventListener('click',()=>move(panel.step+1));
  $('skip').addEventListener('click',()=>move(panel.step+1));
  $('prev').addEventListener('click',()=>move(panel.step-1));
  $('direct').addEventListener('click',()=>move(panel.steps.length));
  const progressButtons=['generate','suggest','next','skip','direct','prev','save','update','mode'];
  function busy(state){for(const id of progressButtons)$(id).disabled=state;}
  node.addEventListener('close',()=>{
    if(pending)pending.abort();
    pending=null;busy(false);
  });
  function leave(){if(saving)return;cache();node.close();}
  node.addEventListener('cancel',e=>{e.preventDefault();leave();});
  $('close').addEventListener('click',leave);
  async function request(ideas){
    if(!panel||pending||saving)return;
    cache();
    const here=panel,index=here.step, a=new AbortController();
    const model=clean($('model').value,120), apiKey=$('key').value.trim();
    if(!model||!apiKey){$('api').open=true;status('先填写 Gemini 模型和 Key。也可以继续用内置方向，不必配置。',true);return;}
    pending=a;busy(true);
    const timer=setTimeout(()=>a.abort(),75000);
    status(ideas?'正在想几个新方向，不会替你勾选…':'正在整理你选过的内容，不会自动保存…');
    try{
      if(ideas){
        const extra=await suggestIdeas({mode:here.mode,index,draft:here.draft,model,apiKey,signal:a.signal});
        if(!node.open||panel!==here||pending!==a)return;
        capture();
        Object.assign(here.draft.extras,extra);
        render();cache();status('新方向已放在题目下方，喜欢哪个再点。');
      }else{
        const answers=answerLines(here.mode,here.draft);
        const before=here.draft.result;
        const notes=[...(here.draft.name?['名称：'+here.draft.name]:[]),...answers,
          ...(before?['已有草稿，请在保留明确设定的基础上整理：'+before.slice(0,2000)]:[])]
          .join('\n')|| (here.mode==='style'?'给一份简洁、可编辑且不预设玩家身份的故事风格。':'给一份简洁、可编辑的人设草稿，把未确认的细节留白。');
        const result=await generateGemini({mode:here.mode,notes,model,apiKey,signal:a.signal});
        if(!node.open||panel!==here||pending!==a)return;
        if($('output').value!==before){
          status('你在生成时编辑了草稿；已保留你的修改，未替换。');return;
        }
        $('output').value=result;
        cache();status('草稿已生成，可以改完再保存。');
      }
      setModel(model);local.set(STORAGE_KEY,apiKey);
    }catch(e){
      if(node.open&&panel===here&&pending===a)status(e.name==='AbortError'?'这次请求已停止或超时。':e.message,true);
    }finally{
      clearTimeout(timer);
      if(pending===a){pending=null;busy(false);}
    }
  }
  $('suggest').addEventListener('click',()=>void request(true));
  $('generate').addEventListener('click',()=>void request(false));
  async function commit(overwrite){
    if(!panel||pending||saving)return;
    cache();
    const here=panel,name=titleOf(here.draft.name),text=clean(here.draft.result,here.mode==='style'?MAX_STYLE:MAX_PERSONA);
    if(!name||!text){status('先填个名字，再写或生成一份草稿。',true);return;}
    saving=true;busy(true);status('正在保存…');
    try{
      const outcome=await onSave({panel:here,overwrite,name,text});
      if(outcome){status(outcome,true);return;}
      local.del(keyOf(here));node.close();
    }catch(e){status(e.message,true)}
    finally{saving=false;busy(false)}
  }
  $('save').addEventListener('click',()=>void commit(false));
  $('update').addEventListener('click',()=>void commit(true));
  return {node,open,status};
}
