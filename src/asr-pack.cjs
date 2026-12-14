// Adapt only the Vosk/Kaldi WebAssembly core of vosk-browser 0.0.8.
// Vosk-browser (Ciaran O'Reilly), Vosk (Alpha Cephei), Apache 2.0.
// We do not need the package's microphone, networking or persistent cache code.
// Replace the generated Embind eval helpers with closures so our page keeps its
// no-eval content policy. Fail loudly on any unreviewed dependency change.
const fs = require('node:fs'),
  { createHash } = require('node:crypto'),
  zlib = require('node:zlib');
function digest(b) {
  return createHash('sha256').update(b).digest('hex');
}
function speechPackage(dir = 'node_modules') {
  const entry = fs.readFileSync(dir + '/vosk-browser/dist/vosk.js', 'utf8');
  if (digest(entry) !== '29504515526e974f4cb053cf08811c4de5fb2a74007c0a5a957db50eaa8d5d0c')
    throw Error('Unrecognized vosk-browser build');
  const start = "createBase64WorkerFactory('",
    i = entry.indexOf(start) + start.length;
  let source = Buffer.from(entry.slice(i, entry.indexOf("'", i)), 'base64').toString();
  const end = source.indexOf('var ClientMessage;');
  if (end <= 0) throw Error('Missing Vosk worker');
  source = source.slice(0, end);
  function closure(first, next, fn) {
    const a = source.indexOf('function ' + first + '('),
      b = source.indexOf(next, a);
    if (a < 0 || b < a) throw Error('Unknown worker helper ' + first);
    source = source.slice(0, a) + fn.toString() + ';' + source.slice(b);
  }
  closure('createNamedFunction', 'var emval_free_list=', function createNamedFunction(name, body) {
    const f = function () {
      return body.apply(this, arguments);
    };
    Object.defineProperty(f, 'name', { value: makeLegalFunctionName(name) });
    return f;
  });
  closure(
    'craftInvokerFunction',
    'function heap32VectorToArray',
    function craftInvokerFunction(label, types, context, call, ptr) {
      const hasThis = types[1] !== null && context !== null,
        first = hasThis ? 1 : 2;
      const stack = types.slice(1).some((t) => t != null && t.destructorFunction === undefined);
      return function () {
        if (arguments.length !== types.length - 2) throwBindingError('Bad argument count for ' + label);
        const dtors = stack ? [] : null,
          values = [];
        for (let k = first; k < types.length; k++)
          values.push(types[k].toWireType(dtors, k === 1 ? this : arguments[k - 2]));
        const answer = call(ptr, ...values);
        if (dtors) runDestructors(dtors);
        else
          for (let k = first; k < types.length; k++)
            if (types[k].destructorFunction) types[k].destructorFunction(values[k - first]);
        if (types[0].name !== 'void') return types[0].fromWireType(answer);
      };
    },
  );
  closure('__emval_get_method_caller', 'function __emval_incref', function __emval_get_method_caller(count, p) {
    const types = __emval_lookupTypes(count, p);
    return __emval_addMethodCaller((obj, name, dtors, address) => {
      const values = [];
      for (let k = 1; k < count; k++) {
        values.push(types[k].readValueFromPointer(address));
        address += types[k].argPackAdvance;
      }
      const answer = obj[name](...values);
      for (let k = 1; k < count; k++) if (types[k].deleteObject) types[k].deleteObject(values[k - 1]);
      if (!types[0].isVoid) return types[0].toWireType(dtors, answer);
    });
  });
  if (source.includes('new Function(') || source.includes('new_(Function,')) throw Error('Unexpected runtime code');
  source =
    '/* Vosk-browser 0.0.8 / Vosk, Apache-2.0. Embind and input protocol modified for Ciyu. */\n' +
    source +
    fs.readFileSync('asr-worker.js', 'utf8') +
    '\n})({});';
  new Function(source);
  const model = fs.readFileSync('english-v015.tar.gz');
  const expected = '365b536b5f15707d577e6637b7b83a660adac0d9f30e5500b337777bdf43d1c6';
  if (digest(model) !== expected) throw Error('Unexpected Vosk model, review before updating.');
  return { worker: zlib.gzipSync(source, { level: 6 }), model, expected };
}
module.exports = speechPackage;
