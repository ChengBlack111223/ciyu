// Provider profiles are private to this process. The browser token exists
// only in this closure. It never enters the data schema, DOM or backups.
const aiProviders = {
  deepseek: { name: 'DeepSeek', model: 'deepseek-flash', base: 'https://api.deepseek.com' },
  openai: { name: 'OpenAI', model: 'gpt-4.1-mini', base: 'https://api.openai.com/v1' },
  qwen: { name: '通义千问 · 百炼', model: 'qwen-plus', base: 'https://dashscope.aliyuncs.com/compatible-mode/v1' },
  custom: { name: '自定义 · OpenAI 兼容', model: '', base: '' },
};
function aiEndpoint(input) {
  if (!input || input.length > 365 || /[\s\\?#@]/.test(input) || !/^https:\/\//i.test(input)) return '';
  try {
    const u = new URL(input);
    if (
      !u.hostname.includes('.') ||
      /(\.local|\.localhost|\.internal|\.\d+|\.)$/.test(u.hostname) ||
      !/^\/[a-zA-Z0-9_~./-]*$/.test(u.pathname) ||
      u.username ||
      u.password
    )
      return '';
    let parts = u.pathname.replace(/\/+$/, '');
    if (!parts) parts = '/v1';
    if (!parts.endsWith('/chat/completions')) parts += '/chat/completions';
    u.pathname = parts;
    return u.href.length < 400 ? u.href : '';
  } catch {
    return '';
  }
}
const aiProblems = {
  indexKey: '请核对单独的 Tavily 搜索密钥。这里不使用 AI 模型密钥。',
  sources: '这次没有可核对的来源。试试更具体的主题，或使用公开索引检索。',
  vault: '无法读取或更新 Windows 密钥，请重新输入，或尝试仅本次使用。',
  auth: '身份验证失败。请核对密钥、服务商和模型权限。',
  model: '模型或接口不匹配。请核对模型名和 Chat Completions 地址。',
  limit: '服务商限流或额度不足，请核对账户后稍后重试。',
  balance: '服务商提示余额不足，请检查账户额度。',
  network: '连接失败。请检查网络和接口地址。' + (desk ? '' : '部分服务不接受浏览器跨域请求，可改用桌面版。'),
  timeout: '这次请求超时了。没有自动重试，请先查看服务商的调用记录。',
  redirect: '服务商要求重定向。为保护密钥，请直接填写最终的 HTTPS 接口地址。',
  format: '返回内容不符合练习格式，未覆盖原有作品。请检查模型是否支持文本对话。',
  emptyWords: '短文没有用到所选新词。请调整选词或换一个模型再试。',
  size: '模型输出过长或不完整，已保留原有作品。请换用支持完整回答的模型。',
  server: '服务商暂时无法完成请求，请稍后重试。',
  missing: '请先设置 API Key。',
  changed: '配置或学习进度已变更，本次结果未保存。',
  cancel: '已取消生成。服务商可能已经计费。',
};
const aiProblem = (e) => (Object.hasOwn(aiProblems, e?.message) ? aiProblems[e.message] : aiProblems.network);
const aiService = (() => {
  let current = { ready: false },
    secret = '',
    unreadable = false;
  const prepare = async () => {
    if (!desk) return;
    try {
      current = await hostRequest('status');
    } catch {
      unreadable = true;
    }
  };
  const configure = async ({ provider, endpoint, model, token, remember }) => {
    if (!token && !(current.ready && current.provider === provider && current.endpoint === endpoint))
      throw Error('missing');
    if (desk) current = await hostRequest('configure', { provider, endpoint, model, token, remember });
    else {
      secret = token || secret;
      current = { ready: true, provider, endpoint, model, remember: false };
    }
    unreadable = false;
  };
  const forget = async () => {
    if (desk) await hostRequest('forget');
    current = { ready: false };
    secret = '';
    unreadable = false;
  };
  const generate = async ({ instruction, input }, signal) => {
    const bound = current;
    if (!bound.ready) throw Error('missing');
    const { model, endpoint, provider } = bound;
    if (desk) return hostRequest('complete', { model, endpoint, instruction, input }, signal);
    const payload = {
      model,
      stream: false,
      messages: [
        { role: 'system', content: instruction },
        { role: 'user', content: input },
      ],
    };
    if (provider === 'deepseek') payload.thinking = { type: 'disabled' };
    const raw = await directText(
      endpoint,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + secret },
        body: JSON.stringify(payload),
      },
      signal,
      160000,
      78000,
    );
    if (bound !== current) throw Error('changed');
    let reply;
    try {
      reply = JSON.parse(raw).choices?.[0];
    } catch {
      throw Error('format');
    }
    if (reply?.finish_reason === 'length') throw Error('size');
    const s = reply?.message?.content;
    if (typeof s !== 'string' || s.length > 16000 || s.includes(secret)) throw Error('format');
    return s;
  };
  const search = async ({ instruction, input }, signal) => {
    const profile = current;
    if (!hasHostedSearch(profile)) throw Error('model');
    const { provider, model, endpoint } = profile;
    if (desk) return hostRequest('webfind', { model, endpoint, instruction, input }, signal);
    const raw = await directText(
      seekEndpoints[provider],
      {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' },
        body: JSON.stringify(hostedPayload(provider, model, instruction, input)),
      },
      signal,
      650000,
      78000,
    );
    if (profile !== current) throw Error('changed');
    if (raw.includes(secret)) throw Error('format');
    const parsed = searchResponse(raw, provider);
    if (JSON.stringify(parsed).includes(secret) || parsed.text.length > 26000) throw Error('format');
    return parsed;
  };
  return { prepare, configure, forget, generate, search, info: () => ({ ...current, unreadable }) };
})();
function aiSettingsRow() {
  const account = aiService.info();
  return btn(
    'aiSettings',
    '',
    I('KeyRound', 18) +
      'AI 服务与密钥<span>' +
      (account.ready ? esc(aiProviders[account.provider].name) : '设置 API Key') +
      '</span>' +
      I('ChevronRight', 16),
    'settingline aiSettingEntry',
  );
}
function serviceForm(o) {
  const p = aiService.info(),
    provider = o.provider || p.provider || 'deepseek',
    preset = aiProviders[provider];
  const same = p.ready && p.provider === provider;
  const base = same ? p.endpoint.replace(/\/chat\/completions$/, '') : preset.base;
  const model = same ? p.model : preset.model;
  const editable = provider === 'custom' || provider === 'qwen';
  return `<div class="aiForm">
  <p class="aiInfo">${I('ShieldCheck', 18)}<span>${p.ready ? '已配置 ' + esc(aiProviders[p.provider].name) + ' · ' + (p.remember ? 'Windows 加密保存' : '仅本次有效') : '可选功能。背词和阅读新闻无需填写密钥。'} 保存设置不会调用模型。</span></p>
  <label class="field">服务商<select id="aiProvider">${Object.entries(aiProviders)
    .map(
      ([k, v]) => '<option value="' + k + '" ' + (k === provider ? 'selected' : '') + '>' + esc(v.name) + '</option>',
    )
    .join('')}</select></label>
  <label class="field">模型名称<input type="text" spellcheck="false" autocomplete="off" id="aiModel" maxlength="120" value="${esc(model)}" placeholder="填写服务商提供的模型 ID"></label>
  <label class="field">接口地址 · Base URL<input type="url" spellcheck="false" autocomplete="off" id="aiBase" value="${esc(base)}" maxlength="365" placeholder="https://api.example.com/v1" ${editable ? '' : 'readonly'}></label>
  ${editable ? '<p class="hint">仅填写你信任的 HTTPS 地址。支持基础地址或完整的 /chat/completions 地址。' + (provider === 'qwen' ? '使用专属业务空间时，请粘贴该空间的兼容接口。' : '') + '</p>' : ''}
  <label class="field">API Key<input type="password" spellcheck="false" autocapitalize="off" autocomplete="new-password" maxlength="2048" id="aiToken" placeholder="${same ? '已有密钥，留空继续使用' : '在这里粘贴你的 API Key'}"></label>
  ${desk ? `<label class="aiRemember"><input id="aiRemember" type="checkbox" ${same && p.remember ? 'checked' : ''}>记住密钥，用当前 Windows 账户加密保存</label>` : ''}
  <p class="hint">${desk ? '未勾选时，关闭软件即清除密钥。' : '本页仅在内存中使用密钥，刷新后需重新填写。建议使用额度受限的个人密钥。'}密钥不会写入学习备份。生成、批改、AI 摘词和智能搜文会将相应题目、选词、回答、文章或搜索主题发送给服务商，可能计费。口语录音在本机转写，批改仅发送英文文本和计时信息。</p>
  <div class="aiError" id="aiFormError" role="alert">${p.unreadable ? esc(aiProblems.vault) : ''}</div>
  <div class="aiFormActions">${p.ready || p.unreadable ? btn('aiForget', '', '清除密钥', 'outline') : ''}${btn('aiSave', '', I('Check', 17) + '保存设置', 'primary')}</div></div>`;
}
function aiKeyChanged() {
  const key = $('#aiToken');
  if (!key) return;
  key.value = '';
  key.placeholder = '地址已更改，请重新填写 API Key';
}
async function saveService(o, clear = false) {
  const show = (msg) => {
    if (currentPop() === o) $('#aiFormError').textContent = msg;
  };
  if (o.busy) return;
  try {
    if (clear) {
      o.busy = true;
      await aiService.forget();
      if (currentPop() === o) {
        paintPop();
        toast('密钥已清除。');
      }
      return;
    }
    const provider = $('#aiProvider').value,
      model = $('#aiModel').value.trim();
    let endpoint = aiEndpoint($('#aiBase').value.trim());
    const token = $('#aiToken').value.trim(),
      remember = !!$('#aiRemember')?.checked;
    if (!Object.hasOwn(aiProviders, provider)) return;
    if (provider === 'deepseek') endpoint = aiProviders.deepseek.base + '/chat/completions';
    if (provider === 'openai') endpoint = aiProviders.openai.base + '/chat/completions';
    if (!/^[a-zA-Z0-9_./:-]{1,120}$/.test(model)) return show('请填写有效的模型名称。');
    if (!endpoint) return show('请使用不含账号、参数或片段的 HTTPS 接口地址。');
    if (token && !/^[!-~]{6,2048}$/.test(token)) return show('请粘贴完整的 API Key，不要包含空格或 Bearer 前缀。');
    o.busy = true;
    await aiService.configure({ provider, endpoint, model, token, remember });
    if (currentPop() === o) {
      $('#aiToken').value = '';
      popBack();
      toast('AI 设置已保存，尚未调用模型。');
    }
  } catch (e) {
    show(aiProblem(e));
  } finally {
    o.busy = false;
  }
}
