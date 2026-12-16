// Native search is opt-in per query. Source URLs must come from the search
// provider's structured metadata, never a free-form model response.
const seekEndpoints = {
  openai: 'https://api.openai.com/v1/responses',
  qwen: 'https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation',
};
function hasHostedSearch(profile) {
  return (
    profile.ready &&
    Object.hasOwn(seekEndpoints, profile.provider) &&
    profile.endpoint === aiEndpoint(aiProviders[profile.provider].base)
  );
}
function hostedPayload(provider, model, instruction, input) {
  if (provider === 'openai')
    return {
      model,
      store: false,
      instructions: instruction,
      input,
      tools: [{ type: 'web_search' }],
      tool_choice: 'required',
      include: ['web_search_call.action.sources'],
    };
  return {
    model,
    input: {
      messages: [
        { role: 'system', content: instruction },
        { role: 'user', content: input },
      ],
    },
    parameters: {
      result_format: 'message',
      enable_search: true,
      enable_thinking: false,
      search_options: { forced_search: true, enable_source: true, search_strategy: 'turbo' },
    },
  };
}
function searchResponse(raw, provider) {
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw Error('format');
  }
  const sources = [],
    parts = [];
  if (provider === 'openai') {
    if (data.status === 'incomplete') throw Error('size');
    for (const part of data.output || []) {
      if (part.type === 'message')
        for (const m of part.content || []) {
          if (m.type !== 'output_text') continue;
          parts.push(m.text);
          for (const source of m.annotations || []) if (source.type === 'url_citation') sources.push(source);
        }
      if (part.type === 'web_search_call') sources.push(...(part.action?.sources || []));
    }
  } else {
    const output = data.output || {};
    const content = output.choices?.[0]?.message?.content || output.text;
    if (Array.isArray(content)) parts.push(...content.map((x) => x.text));
    else if (typeof content === 'string') parts.push(content);
    sources.push(...(output.search_info?.search_results || []));
  }
  if (!sources.length) throw Error('sources');
  if (!parts.length) throw Error('format');
  return {
    text: parts.join('\n'),
    sources: sources.slice(0, 150).map((s) => ({ url: s.url, title: s.title, index: s.index })),
  };
}
// The optional external search credential is deliberately separate from the
// learning model and is never written to preferences or an exported backup.
const extraIndex = (() => {
  let key = '';
  const configure = (value) => {
    if (!/^tvly-[a-zA-Z0-9_-]{8,240}$/.test(value)) return false;
    key = value;
    return true;
  };
  const forget = () => {
    key = '';
  };
  const search = async (query, signal) => {
    const bound = key;
    if (!bound) throw Error('indexKey');
    try {
      const raw = desk
        ? await hostRequest('webindex', { token: bound, query }, signal)
        : await directText(
            'https://api.tavily.com/search',
            {
              method: 'POST',
              headers: { Authorization: 'Bearer ' + bound, 'Content-Type': 'application/json' },
              body: JSON.stringify({
                query,
                search_depth: 'basic',
                topic: 'general',
                max_results: 8,
                include_answer: false,
                include_raw_content: false,
              }),
            },
            signal,
            500000,
            25000,
          );
      if (bound !== key) throw Error('changed');
      if (raw.includes(bound)) throw Error('format');
      const list = JSON.parse(raw).results;
      if (!Array.isArray(list)) throw Error('sources');
      return list;
    } catch (e) {
      if (e.message === 'auth') throw Error('indexKey');
      throw e;
    }
  };
  return { configure, forget, ready: () => !!key, search };
})();
