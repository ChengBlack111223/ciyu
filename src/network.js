// The app host posts only replies to matching requests. Requests are never
// retried, including after a timeout. AI requests may be billable.
const serviceJobs = new Map();
let serviceNumber = 0;
function hostRequest(op, payload = {}, signal) {
  return new Promise((resolve, reject) => {
    if (!desk || signal?.aborted) {
      reject(Error('cancel'));
      return;
    }
    const id = Date.now().toString(36) + '-' + (++serviceNumber).toString(36);
    const finish = (value, error) => {
      if (!serviceJobs.delete(id)) return;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      if (error) reject(Error(error));
      else resolve(value);
    };
    const stop = (error) => {
      finish(null, error);
      try {
        desk.postMessage('service ' + JSON.stringify({ id, op: 'cancel' }));
      } catch {}
    };
    const abort = () => stop('cancel');
    const timer = setTimeout(() => stop('timeout'), ['complete','webfind'].includes(op) ? 81000 : op==='webindex'?28000:op === 'news' ? 13000 : 5000);
    serviceJobs.set(id, finish);
    signal?.addEventListener('abort', abort, { once: true });
    try {
      desk.postMessage('service ' + JSON.stringify({ ...payload, op, id }));
    } catch {
      finish(null, 'network');
    }
  });
}
function receiveService(event) {
  if (typeof event.data !== 'string' || !event.data.startsWith('service ')) return;
  try {
    const { id, error, value } = JSON.parse(event.data.slice(8));
    serviceJobs.get(id)?.(value, error);
  } catch {}
}
async function boundedText(response, max) {
  if (Number(response.headers.get('content-length')) > max) throw Error('size');
  if (!response.body) throw Error('format');
  const stream = response.body.getReader(),
    decoder = new TextDecoder();
  let text = '',
    length = 0;
  try {
    for (;;) {
      const { done, value } = await stream.read();
      if (done) return text + decoder.decode();
      length += value.byteLength;
      if (length > max) {
        await stream.cancel();
        throw Error('size');
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    stream.releaseLock();
  }
}
async function directText(url, options, signal, max, ms) {
  const control = new AbortController();
  const cancel = () => control.abort();
  signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(cancel, ms);
  try {
    if (signal?.aborted) throw Error('cancel');
    const res = await fetch(url, {
      ...options,
      signal: control.signal,
      cache: 'no-store',
      redirect: 'error',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (!res.ok)
      throw Error(
        { 401: 'auth', 403: 'auth', 402: 'balance', 429: 'limit', 400: 'model', 404: 'model', 422: 'model' }[
          res.status
        ] || 'server',
      );
    return await boundedText(res, max);
  } catch (e) {
    if (signal?.aborted) throw Error('cancel');
    if (control.signal.aborted) throw Error('timeout');
    if (e instanceof TypeError) throw Error('network');
    throw e;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}
