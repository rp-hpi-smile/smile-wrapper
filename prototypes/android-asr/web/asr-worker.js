/* global importScripts, SherpaOnnx, OnlineRecognizer -- worker scope; the last two come from the engine scripts */
/* Prototype: sherpa-onnx streaming ASR in a worker.
   Messages in : {type:'init', base}, {type:'audio', pcm:Float32Array, fs}, {type:'finish'}, {type:'reset'}
   Messages out: {type:'ready', ms, mem}, {type:'text', text, decodeMs, audioSec}, {type:'final', text}, {type:'error', msg} */
let rec = null, stream = null, M = null, audioSec = 0, decodeMs = 0, last = '';
const post = (m) => postMessage(m);
function resample(x, fsIn) {             // linear, enough for a prototype
  if (fsIn === 16000) return x;
  const r = fsIn / 16000, n = Math.floor(x.length / r), y = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = i * r, k = p | 0, f = p - k; y[i] = x[k] * (1 - f) + (x[k + 1] ?? x[k]) * f; }
  return y;
}
onmessage = async (e) => {
  const d = e.data;
  try {
    if (d.type === 'init') {
      const t0 = performance.now();
      // Official sherpa-onnx web build (build-wasm-simd-web.sh, v2.0.3), factory name SherpaOnnx.
      importScripts(d.base + 'sherpa-onnx-wasm-web.js', d.base + 'sherpa-onnx-asr.js');
      M = await SherpaOnnx({ locateFile: (p) => d.base + p });
      const dir = d.model || 'model/', files = ['encoder.int8.onnx', 'decoder.int8.onnx', 'joiner.int8.onnx', 'tokens.txt'];
      const tf = performance.now();
      const bufs = await Promise.all(files.map((f) => fetch(d.base + dir + f).then((r) => r.arrayBuffer())));
      const fetchMs = performance.now() - tf;
      files.forEach((f, i) => M.FS.writeFile('/' + f, new Uint8Array(bufs[i])));
      rec = new OnlineRecognizer({
        featConfig: { sampleRate: 16000, featureDim: 80 },
        modelConfig: {
          transducer: { encoder: '/encoder.int8.onnx', decoder: '/decoder.int8.onnx', joiner: '/joiner.int8.onnx' },
          paraformer: { encoder: '', decoder: '' }, zipformer2Ctc: { model: '' }, nemoCtc: { model: '' }, toneCtc: { model: '' },
          tokens: '/tokens.txt', numThreads: 1, provider: 'cpu', debug: 0, modelType: '', modelingUnit: '', bpeVocab: '',
        },
        decodingMethod: 'greedy_search', maxActivePaths: 4, enableEndpoint: 0,
        rule1MinTrailingSilence: 2.4, rule2MinTrailingSilence: 1.2, rule3MinUtteranceLength: 20,
        hotwordsFile: '', hotwordsScore: 1.5, ctcFstDecoderConfig: { graph: '', maxActive: 3000 },
        ruleFsts: '', ruleFars: '', blankPenalty: 0, hr: { lexicon: '', ruleFsts: '' },
      }, M);
      files.forEach((f) => M.FS.unlink('/' + f));   // free the MEMFS copies
      stream = rec.createStream();
      post({ type: 'ready', ms: Math.round(performance.now() - t0), fetchMs: Math.round(fetchMs), mem: Math.round(M.HEAPU8.length / 1048576) });
    } else if (d.type === 'audio' && rec) {
      const x = resample(d.pcm, d.fs);
      const t = performance.now();
      stream.acceptWaveform(16000, x);
      while (rec.isReady(stream)) rec.decode(stream);
      decodeMs += performance.now() - t; audioSec += x.length / 16000;
      const text = rec.getResult(stream).text;
      if (text !== last) { last = text; post({ type: 'text', text, decodeMs: Math.round(decodeMs), audioSec }); }
    } else if (d.type === 'finish' && rec) {
      stream.acceptWaveform(16000, new Float32Array(Math.round(0.66 * 16000)));
      stream.inputFinished();
      while (rec.isReady(stream)) rec.decode(stream);
      post({ type: 'final', text: rec.getResult(stream).text, decodeMs: Math.round(decodeMs), audioSec, mem: Math.round(M.HEAPU8.length / 1048576) });
      stream.free(); stream = rec.createStream(); audioSec = 0; decodeMs = 0; last = '';
    }
  } catch (err) { post({ type: 'error', msg: String(err && err.stack || err) }); }
};
