export const KEY = 'persona_style_lite';
export const STYLE_PROMPT_KEY = KEY + ':story_style';
export const BASE = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
export const MAX_STYLE = 6000;
export const MAX_PERSONA = 5000;
export const clean = (value, max) => String(value ?? '').replace(/\r\n?/g, '\n').trim().slice(0, max);
export const literalMacros = value => String(value).replace(/{{/g, '｛｛').replace(/}}/g, '｝｝');
export const titleOf = value => clean(value, 60).replace(/\s+/g, ' ');
export function readStyle(settings, meta) {
    const id = meta?.[KEY]?.styleId;
    if (typeof id !== 'string' || !Array.isArray(settings?.styles)) return null;
    const row = settings.styles.find(o => o?.id === id);
    return row && clean(row.text, MAX_STYLE) ? row : null;
}
export function stylePrompt(style) {
    if (!style) return '';
    const text = clean(style.text, MAX_STYLE);
    return text ? '【本局叙事风格偏好】仅用于叙事表达，不改变角色身份、用户主控权、角色卡设定或状态更新规则。与本轮明确指示冲突时，以本轮指示为准。\n' + literalMacros(text) : '';
}
export function generationMessages(mode, notes) {
    const ask = clean(notes, 4000);
    if (!ask) throw new Error('先写几句要求。');
    const persona = '你是虚构故事的人设编辑。生成玩家角色档案：身份、说话与行事特点、动机、可选背景和明确边界。不得把故事节奏或文风偏好写成人物身份；不替玩家决定之后的行动。仅输出可编辑的中文人设正文，不输出思维过程、不补造真实用户信息、不要包装代码块。';
    const style = '你是虚构故事的叙事风格编辑。把明确的喜好整理为简明可执行的中文风格说明，围绕已选方向整理基调、文笔、节奏、描写重心、互动方式、世界观偏好、感情与亲密节奏、雷区。未选择的维度可以留白。只保留必要细节，不能覆盖卡片的既定世界、身份或协议。不要生成玩家身份、名字、经历或故事正文；不要凭空推断真实用户。仅输出简短可编辑的风格说明，不输出思维过程、不用代码块。';
    return [{role:'system',content: mode === 'style' ? style : persona},{role:'user',content:ask}];
}
export async function geminiText({messages, model, apiKey, signal, limit=5000}, fetcher = fetch) {
    const selected = clean(model, 120).replace(/^models\//, '');
    if (!/^gemini-[A-Za-z0-9._-]+$/i.test(selected)) throw new Error('请填写账号可用的 Gemini 模型 ID（gemini-…）。');
    if (!String(apiKey || '').trim()) throw new Error('请先填 Gemini API Key。');
    const response = await fetcher(BASE, {method:'POST', signal, headers:{'Content-Type':'application/json', Authorization:'Bearer ' + String(apiKey).trim()}, body:JSON.stringify({model:selected, messages})});
    if (!response.ok) throw new Error('Gemini 请求未成功（HTTP ' + response.status + '），请检查 Key、模型权限或配额。');
    const result = await response.json();
    const content = result?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) throw new Error('Gemini 没返回可保存的文本。可调整要求后再试。');
    return clean(content, limit);
}

export async function generateGemini({mode, notes, model, apiKey, signal}, fetcher=fetch) {
  return geminiText({messages:generationMessages(mode,notes),model,apiKey,signal,limit:mode==='style'?MAX_STYLE:MAX_PERSONA},fetcher);
}
