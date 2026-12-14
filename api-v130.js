const GOOGLE='https://generativelanguage.googleapis.com/v1beta';
const str=v=>String(v??'').trim();
function connection({source='google',endpoint,key}){
    const secret=str(key);
    if(source==='google'){
        if(!secret)throw new Error('请先填写 Google AI Studio API Key。');
        return {google:true,base:GOOGLE,secret};
    }
    if(source!=='custom')throw new Error('请选择 API 来源。');
    let url;
    try{url=new URL(str(endpoint));}
    catch{throw new Error('请填写完整的 OpenAI 兼容端点，如 https://example.com/v1。');}
    const loopback=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
    if(!(url.protocol==='https:'||(loopback&&url.protocol==='http:'))||url.username||url.password||url.search||url.hash)
        throw new Error('端点需使用 HTTPS（本机回环地址可用 HTTP），且不能包含账号、密码或查询参数。');
    const path=url.pathname.replace(/\/+$/,'').replace(/\/(?:chat\/completions|models)$/,'');
    return {google:false,base:url.origin+path,secret};
}
async function json(fetcher,url,init,fallback=''){
    let response;
    try{response=await fetcher(url,{...init,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'});}
    catch(e){
        if(e?.name==='AbortError'||e?.name==='TimeoutError')throw e;
        throw new Error('无法连接 API。请检查网络、地址及浏览器跨域权限。'+fallback);
    }
    if(!response.ok){
        const hint=[401,403].includes(response.status)?'请检查 Key 和权限。':response.status===429?'请检查配额或稍后再试。':'请检查端点、模型或服务状态。';
        throw new Error('API 请求失败（HTTP '+response.status+'）。'+hint+fallback);
    }
    try{return await response.json();}
    catch(e){if(e?.name==='AbortError'||e?.name==='TimeoutError')throw e;throw new Error('API 未返回可识别的数据。'+fallback);}
}
const bearer=secret=>secret?{Authorization:'Bearer '+secret}:{};
export async function listModels(options,fetcher=fetch){
    const {google,base,secret}=connection(options), fallback='也可手动输入模型 ID。', rows=new Map();
    const add=(id,label)=>{id=str(id);if(id&&id.length<=200&&!rows.has(id))rows.set(id,{id,label:str(label).slice(0,150)||id});};
    if(google){
        const visited=new Set();let token='';
        for(let page=0;page<20;page++){
            const url=new URL(base+'/models');url.searchParams.set('pageSize','100');
            if(token)url.searchParams.set('pageToken',token);
            const data=await json(fetcher,url.toString(),{method:'GET',signal:options.signal,headers:{'x-goog-api-key':secret}},fallback);
            if(!Array.isArray(data?.models)&&data?.models!=null)throw new Error('无法识别模型列表。'+fallback);
            for(const model of data?.models||[]){
                const id=str(model?.name).replace(/^models\//,'');
                if(!Array.isArray(model?.supportedGenerationMethods)||!model.supportedGenerationMethods.includes('generateContent'))continue;
                if(!/^(?:gemini|gemma)-[\w.-]+$/i.test(id)||/(?:image|tts|audio|live|robotics|computer-use)/i.test(id))continue;
                add(id,model.displayName);
            }
            token=str(data?.nextPageToken);if(!token||visited.has(token))break;visited.add(token);
        }
    }else{
        const data=await json(fetcher,base+'/models',{method:'GET',signal:options.signal,headers:bearer(secret)},fallback);
        if(!Array.isArray(data?.data))throw new Error('端点未返回 OpenAI 兼容的模型列表。'+fallback);
        for(const row of data.data)add(row?.id,row?.name);
    }
    return [...rows.values()].sort((a,b)=>a.label.localeCompare(b.label)||a.id.localeCompare(b.id));
}
export async function generate(options,fetcher=fetch){
    const {google,base,secret}=connection(options);
    const model=google?str(options.model).replace(/^models\//,''):str(options.model);
    if(!model||model.length>200||/[\s\x00-\x1f]/.test(model))throw new Error('请先选择或手动输入有效的模型 ID。');
    const body={model,messages:options.messages,stream:false};
    const result=await json(fetcher,base+(google?'/openai':'')+'/chat/completions',{
        method:'POST',signal:options.signal,headers:{...bearer(secret),'Content-Type':'application/json'},body:JSON.stringify(body),
    });
    const content=result?.choices?.[0]?.message?.content;
    const text=Array.isArray(content)?content.filter(x=>x?.type==='text'&&typeof x.text==='string').map(x=>x.text).join('\n').trim():typeof content==='string'?content.trim():'';
    if(!text)throw new Error('模型没有返回可保存的文本。可换模型或调整答案再试。');
    return text;
}
