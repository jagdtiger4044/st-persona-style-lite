# 人设与风格 · 简版 1.0

这是一个独立的 SillyTavern 扩展，设计参考 Persona Weaver 的生成/另存流程。不覆盖 Persona Weaver，也不修改任何聊天预设、角色卡或主聊天 API。

## 安装

在 SillyTavern 中打开 **扩展 → 安装扩展**，粘贴此仓库的 HTTPS 地址，安装后刷新页面并打开一个聊天。输入框上方只会新增「人设」和「风格」两个下拉。如果不想继续使用，可以在扩展管理里禁用；不会删除原生人设，也不会改写原预设。

## 只记住两个下拉

- **人设：酒馆当前**：不替这局指定人设。不会把原有的默认或卡片绑定清空；如果解除聊天绑定，酒馆当前人设仍可能保持不变。
- **人设：跟卡**：首次使用时创建一个显示为 `User` 的中性原生人设，描述关闭、没有绑定世界书，只绑定当前聊天。不改已有的人设。已在聊天历史或角色卡里的信息仍然存在。
- **人设：新建人设…**：填写名称和正文，或用 Gemini 起草，检查后点「另存并使用」。保存在酒馆原生人设库，可在其他聊天选用；重名也不会覆盖旧人设。Chat Completion 模式中，想让已有的原生人设描述随请求发送，所用预设应启用 Persona Description。
- **风格：默认**：只清除这个扩展给当前聊天添加的风格，不改人设、不影响角色卡已有的叙事规则。
- **风格：新建／编辑风格…**：可手写、可起草。切换当前风格后再进这个入口可编辑；「保存修改」改同一份风格（其他选择了同一份风格的聊天会用到更新），「另存并使用」则另开一份。风格作为独立提示，不追加到消息正文。

风格默认不会对酒馆的静默总结或代写玩家请求生效。正文、重试和续写均使用当前聊天所选风格。扩展不会自动读取你的聊天历史生成画像。

## Gemini（可选）

在人设或风格面板的「Gemini 设置」填 Google AI Studio 的 Gemini API Key 与你的可用模型 ID，然后写几句要求，点「用 Gemini 起草」。调用 Google 的 OpenAI 兼容接口。Key 只保留在当前浏览器标签页会话，不写进酒馆扩展设置、聊天或导出包。不要分享 Key 或把 Key 写进正文。手写、保存和切换不需要 Key，也不会调用 Gemini。留意账户配额；在你的酒馆实际连通前没有使用真实 Key 测试。

## 测试范围

已对照 SillyTavern 公开的原生人设、聊天元数据和扩展提示接口；模拟环境验证了两个下拉、同名人设备份不覆盖、每局风格隔离、跟卡清空额外身份、续写不改用户输入，以及 Gemini 请求只发送手填要求。未在你的酒馆实机或真实 Gemini 账号上启用测试。老版本酒馆若提示缺少接口，先确认版本，不要用改旧聊天数据的办法绕过。

参考：
- [SillyTavern Persona](https://docs.sillytavern.app/usage/core-concepts/personas/)
- [SillyTavern UI 扩展](https://docs.sillytavern.app/for-contributors/writing-extensions/)
- [Gemini OpenAI 兼容接口](https://ai.google.dev/gemini-api/docs/openai)
- [Persona Weaver](https://github.com/sssilvia27/st-persona-weaver)（流程参考，未打包其源代码）
