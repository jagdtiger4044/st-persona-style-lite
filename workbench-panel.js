import {SECTIONS, personaChoices, newProfile, snapshot, partText, personaText, storyText, sectionMessages, isMulti, picked, INTIMACY_CHOICES} from './profile.js?v=1.3.2';
import {listModels, generate} from './api-v130.js?v=1.3.2';
function el(tag, cls='',txt=''){
  const n=document.createElement(tag);if(cls)n.className=cls;if(txt)n.textContent=txt;return n;
}
function button(text,cls='psl-outline'){
  const n=el('button','psl-button '+cls,text);n.type='button';return n;
}
function opt(select,value,label){
  const o=el('option','',label);o.value=value;select.append(o);return o;
}
function field(label,input){
  const n=el('label','psl-field');n.append(el('strong','',label),input);return n;
}
export function mountWorkbench(host){
  const dlg=el('dialog');dlg.id='psl-dialog';
  const shell=el('div','psl-shell'), header=el('div','psl-heading'), heading=el('div'), close=button('×','psl-close');
  close.setAttribute('aria-label','关闭');
  heading.append(el('span','psl-kicker','玩法档案 · v1.3.2'),el('h2','','先定故事，再捏主角'),el('p','','题题可跳过。旧档案可以只改一题，再另存一份。'));
  header.append(heading,close);
  const body=el('div','psl-body'), library=el('select'), libraryRow=el('div','psl-row'), stepper=el('select');
  library.setAttribute('aria-label','读取档案');stepper.setAttribute('aria-label','跳到某一题');
  libraryRow.append(library,stepper);
  const progress=el('div','psl-progress'),card=el('div','psl-card'),status=el('div','psl-status');
  const api=el('details','psl-settings');
  const source=el('select'),endpoint=el('input'),key=el('input'),model=el('input'),models=el('select');
  opt(source,'google','Google AI Studio');opt(source,'custom','自定义（兼容 OpenAI）');
  endpoint.type='url';endpoint.placeholder='https://example.com/v1';
  key.type='password';key.autocomplete='off';key.spellcheck=false;
  model.placeholder='可手填模型 ID';model.spellcheck=false;
  models.setAttribute('aria-label','选择已拉取的模型');
  const endpointField=field('API 端点',endpoint), load=button('拉取模型');
  const modelRow=el('div','psl-row');modelRow.append(load,models);
  const apiStatus=el('p','psl-sub');apiStatus.setAttribute('aria-live','polite');
  api.append(el('summary','','生成用 API'),field('来源',source),endpointField,field('API Key（仅在此标签页内存保留）',key),modelRow,field('模型 ID',model),apiStatus,el('p','psl-sub','只在点「拉取模型」或「AI 起草本题」时发请求。不会读取聊天、角色卡或世界书，也不改酒馆主聊天 API。'));
  const footer=el('div','psl-footer'), back=button('上一步'), next=button('下一步','psl-primary'), save=button('另存档案','psl-primary');
  const actions=el('div','psl-footer-side');actions.append(next,save);footer.append(back,actions);
  body.append(libraryRow,progress,card,api,status);shell.append(header,body,footer);dlg.append(shell);document.body.append(dlg);
  let profile=newProfile(), page=0, busy=null, saving=false, edited=false, origin='', apiConfig;
  const sessionKeys={google:'',custom:''};
  const loaded={google:[],custom:[]};
  const last=SECTIONS.length;
  const say=(text='',bad=false)=>{status.setAttribute('role',bad?'alert':'status');status.textContent=text;};
  function refreshModels(){
    models.replaceChildren();opt(models,'','选择模型');
    for(const row of loaded[source.value]||[])opt(models,row.id,row.label===row.id?row.id:row.label+' · '+row.id);
    models.value=Array.from(models.options).some(o=>o.value===model.value)?model.value:'';
    models.hidden=!loaded[source.value]?.length;
  }
  function refreshAPI(){
    source.value=apiConfig.source==='custom'?'custom':'google';
    endpoint.value=apiConfig.endpoint||'';
    endpointField.hidden=source.value!=='custom';
    model.value=apiConfig[source.value+'Model']||'';
    key.value=sessionKeys[source.value]||'';
    refreshModels();
  }
  function request(){return {source:source.value,endpoint:endpoint.value,key:key.value,model:model.value};}
  function setAPILock(v){
    for(const n of [source,endpoint,key,model,models,load]) n.disabled=v;
  }
  function updateConfig(){
    host.setApi({...apiConfig});
  }
  source.addEventListener('change',()=>{
    apiConfig.source=source.value;refreshAPI();apiStatus.textContent='';updateConfig();
  });
  endpoint.addEventListener('input',()=>{
    if(endpoint.value!==apiConfig.endpoint){sessionKeys.custom='';key.value='';loaded.custom=[];refreshModels();}
    apiConfig.endpoint=endpoint.value;apiStatus.textContent='';updateConfig();
  });
  key.addEventListener('input',()=>{
    sessionKeys[source.value]=key.value;loaded[source.value]=[];refreshModels();apiStatus.textContent='';
  });
  model.addEventListener('input',()=>{apiConfig[source.value+'Model']=model.value;refreshModels();updateConfig();});
  models.addEventListener('change',()=>{if(models.value){model.value=models.value;apiConfig[source.value+'Model']=models.value;updateConfig();}});
  load.addEventListener('click',async()=>{
    if(busy||saving)return;
    const c=new AbortController();busy=c;setAPILock(true);apiStatus.textContent='正在拉取模型…';
    try{
      const rows=await listModels({...request(),signal:c.signal});
      if(c.signal.aborted)return;
      loaded[source.value]=rows;refreshModels();
      apiStatus.textContent=rows.length?'找到 '+rows.length+' 个模型，请从列表选择。':'接口没有返回可选模型；如果知道 ID，可手填。';
    }catch(e){if(!c.signal.aborted)apiStatus.textContent=e.message;}
    finally{if(busy===c){busy=null;setAPILock(false);}}
  });
  function cancelWork(){
    if(busy){busy.abort();busy=null;}
    setAPILock(false);apiStatus.textContent='';
  }
  function switchPage(i){page=Math.max(0,Math.min(i,last));say();render();}
  function confirmSwitch(){
    return !edited || globalThis.confirm('这份改动还没另存，确定放弃吗？');
  }
  function dismiss(){
    if(saving||!confirmSwitch())return;
    cancelWork();dlg.close();
  }
  function renderIntimacy(){
    const box=el('details','psl-settings');
    const values=profile.intimacy;
    const open=Boolean(values.picks.length||values.note);
    box.open=open;
    const summary=el('summary','','成人亲密偏好（NSFW，选填）');
    const hint=el('p','psl-sub','只记录这位成年主角的偏好和边界，不规定故事要怎么写。这里独立保存，不会被「AI 起草本题」覆盖。');
    const fs=el('fieldset','psl-options'),chips=el('div','psl-chips');
    fs.append(el('legend','','主角在亲密关系中更在意什么？（可多选）'),chips);
    for(const choice of INTIMACY_CHOICES){
      const chip=button(choice,'psl-chip');
      chip.setAttribute('aria-pressed',String(values.picks.includes(choice)));
      chip.addEventListener('click',()=>{
        values.picks=values.picks.includes(choice)?values.picks.filter(x=>x!==choice):[...values.picks,choice];
        chip.setAttribute('aria-pressed',String(values.picks.includes(choice)));edited=true;
      });
      chips.append(chip);
    }
    const note=el('textarea');note.rows=2;note.maxLength=1000;note.value=values.note;
    note.placeholder='也可以只填这一栏，写下想保留的偏好、相处方式或边界';
    note.addEventListener('input',()=>{values.note=note.value;edited=true;});
    box.append(summary,hint,fs,field('主角的亲密偏好补充（选填）',note));
    return box;
  }
  function render(){
    card.replaceChildren();stepper.value=String(page);
    back.disabled=!page;next.hidden=page===last;save.hidden=page!==last;
    progress.textContent=page===last?'预览 · 确认后另存':'第 '+(page+1)+' / '+last+' 题 · '+SECTIONS[page].title;
    progress.style.setProperty('--psl-progress',100*(page+1)/(last+1)+'%');
    if(page===last){
      const name=el('input');name.value=profile.name;name.maxLength=60;name.placeholder='例如：慢热江湖';
      name.addEventListener('input',()=>{profile.name=name.value;edited=true;});
      card.append(el('h3','','预览整份档案'),field('档案名称',name));
      const summary=el('div','psl-summary');
      for(const [label,value] of [['主角人设',profile.personaMode==='card'?'跟卡，不注入玩家人设':personaText(profile)||'沿用酒馆人设'],['故事偏好',storyText(profile)||'不追加故事风格']]){
        const block=el('section');block.append(el('strong','',label),el('div','',value));summary.append(block);
      }
      card.append(summary,el('p','psl-sub','另存不会覆盖旧档案，也不会自动切换正在玩的聊天。'));
      return;
    }
    const section=SECTIONS[page], part=profile.parts[section.id];
    card.append(el('h3','',section.title),el('p','psl-sub',section.help));
    if(section.id==='persona'){
      const select=el('select');
      opt(select,'native','沿用酒馆人设（不另写）');opt(select,'card','跟卡（不注入玩家人设）');opt(select,'custom','自订主角');
      select.value=profile.personaMode;
      select.addEventListener('change',()=>{profile.personaMode=select.value;edited=true;render();});
      card.append(field('这局用什么人设？',select));
      if(profile.personaMode!=='custom')return;
    }
    for(const [i,[question,choices]] of section.qs.entries()){
      const fs=el('fieldset','psl-options'), chips=el('div','psl-chips');
      const values=section.id==='persona'&&i===0?personaChoices(profile):choices;
      const multiple=isMulti(section,i);
      for(const choice of new Set([...values,...picked(part,section,i)])){
        const chip=button(choice,'psl-chip');
        chip.setAttribute('aria-pressed',String(picked(part,section,i).includes(choice)));
        chip.addEventListener('click',()=>{
          const previous=picked(part,section,i), selected=previous.includes(choice);
          part.picks[i]=selected?previous.filter(x=>x!==choice):multiple?[...previous,choice]:[choice];
          edited=true;
          for(const b of chips.children)b.setAttribute('aria-pressed',String(part.picks[i].includes(b.textContent)));
          if(part.text)say('本题有旧正文。可以点 AI 重写，或在下面直接改正文。');
        });
        chips.append(chip);
      }
      fs.append(el('legend','',question+(multiple?'（可多选）':'（单选）')),chips);card.append(fs);
    }
    const note=el('textarea');note.rows=2;note.maxLength=6000;note.value=part.note;note.placeholder='可留空，也可以写你自己的方向';
    const draft=el('textarea');draft.rows=3;draft.maxLength=6000;draft.value=part.text;draft.placeholder='可直接写；留空时保留上面的选项和补充';
    note.addEventListener('input',()=>{part.note=note.value;edited=true;});
    draft.addEventListener('input',()=>{part.text=draft.value;edited=true;});
    const ai=button('AI 起草本题'),row=el('div','psl-row');
    ai.addEventListener('click',async()=>{
      if(busy||saving)return;
      if(!model.value.trim()||(source.value==='google'&&!key.value.trim())){
        api.open=true;apiStatus.textContent='先填 Key，拉取并选择模型，或手填模型 ID。';return;
      }
      const c=new AbortController();busy=c;
      const start=JSON.stringify(part);
      ai.disabled=true;setAPILock(true);say('只起草本题，其他栏不变…');
      try{
        const result=await generate({...request(),messages:sectionMessages(profile,section),signal:c.signal});
        if(c.signal.aborted)return;
        if(JSON.stringify(part)!==start){say('本题在生成时又改过，未覆盖。');return;}
        part.text=result.slice(0,6000);edited=true;
        if(draft.isConnected){draft.value=part.text;say('本题草稿已更新。可继续修改，确认后再另存。');}
      }catch(e){if(!c.signal.aborted)say(e.message,true);}
      finally{if(busy===c){busy=null;setAPILock(false);}ai.disabled=false;}
    });
    row.append(ai);
    card.append(field('我的补充（选填）',note),row,field('本题正文（可编辑）',draft));
    if(section.id==='persona')card.append(renderIntimacy());
  }
  library.addEventListener('change',()=>{
    if(!confirmSwitch()){library.value=origin;return;}
    cancelWork();origin=library.value;profile=snapshot(host.read(origin)||newProfile());edited=false;switchPage(0);
  });
  stepper.addEventListener('change',()=>{cancelWork();switchPage(Number(stepper.value));});
  close.addEventListener('click',dismiss);
  dlg.addEventListener('cancel',e=>{e.preventDefault();dismiss();});
  back.addEventListener('click',()=>{cancelWork();switchPage(page-1);});
  next.addEventListener('click',()=>{cancelWork();switchPage(page+1);});
  save.addEventListener('click',()=>{
    const data=snapshot(profile);
    if(!data.name){say('请填一个档案名称。',true);return;}
    if(data.personaMode==='custom'&&!personaText(data)){say('请补主角正文，或把人设选为「沿用酒馆人设」或「跟卡」。',true);return;}
    if(!storyText(data)&&data.personaMode==='native'){say('至少选一个故事方向，或设置主角人设。',true);return;}
    saving=true;save.disabled=true;
    try{host.save(data);edited=false;cancelWork();dlg.close();}
    catch(e){say(e.message,true);}
    finally{saving=false;save.disabled=false;}
  });
  return {open(id=''){
    if(dlg.open)return;
    library.replaceChildren();opt(library,'','新建玩法档案');
    for(const row of host.library())opt(library,row.id,row.label);
    library.value=Array.from(library.options).some(o=>o.value===id)?id:'';
    origin=library.value;profile=snapshot(host.read(origin)||newProfile());edited=false;
    stepper.replaceChildren();for(const [i,s] of SECTIONS.entries())opt(stepper,String(i),(i+1)+' · '+s.title);
    opt(stepper,String(last),'预览并另存');
    api.open=false;apiConfig={...host.getApi()};refreshAPI();switchPage(0);dlg.showModal();
  }};
}
