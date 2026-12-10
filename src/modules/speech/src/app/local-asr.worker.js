/* global importScripts, SherpaOnnx, OnlineRecognizer -- classic worker; the last two come from the engine scripts */
/* ==========================================================================
   In-browser streaming transcription worker (see local-asr.js).
   Engine: sherpa-onnx v2.0.3 browser build. Model: Tiny-Malaysian-STT-
   Transducer, streaming 640 ms (English, Mandarin, Malay, Tamil). Both are
   fetched from the app's own origin; audio never leaves this worker.

   Messages in : {type:'init', base}  {type:'start', sid}
                 {type:'audio', pcm:Float32Array, fs}  {type:'finish'}
   Messages out: {type:'ready'}  {type:'error', msg}
                 {type:'progress', sid, text, audioSec}  {type:'final', sid, text}
   Messages that arrive while the model loads are queued, so a recording
   started during loading is still transcribed once it's ready.
   ========================================================================== */
let rec = null, stream = null, sid = 0, audioSec = 0, lastText = '';
let ready = false, failed = false;
const queue = [];

/* Streaming 16 kHz resampler: 4th-order Butterworth low-pass (two biquads)
   at 7.2 kHz, then linear interpolation. Filter state and read position
   carry across chunks. */
function makeResampler(fsIn){
  const ratio = fsIn / 16000;
  if(Math.abs(ratio - 1) < 1e-6) return (x) => x;
  const fc = 7200, w = Math.tan(Math.PI * fc / fsIn);
  const qs = [1.8477591, 0.7653669];               // 1/Q of the two sections of a 4th-order Butterworth
  const st = qs.map((k) => {
    const n = 1 / (1 + k * w + w * w);
    return { b0: w * w * n, a1: 2 * (w * w - 1) * n, a2: (1 - k * w + w * w) * n, x1: 0, x2: 0, y1: 0, y2: 0 };
  });
  let pos = 0, prev = 0;                           // next output position (input samples, relative to chunk start); last filtered sample
  return (x) => {
    const y = new Float32Array(x.length);
    for(let i = 0; i < x.length; i++){
      let v = x[i];
      for(const s of st){
        const o = s.b0 * v + 2 * s.b0 * s.x1 + s.b0 * s.x2 - s.a1 * s.y1 - s.a2 * s.y2;
        s.x2 = s.x1; s.x1 = v; s.y2 = s.y1; s.y1 = o; v = o;
      }
      y[i] = v;
    }
    const out = [];
    while(pos < x.length - 1){
      const k = Math.floor(pos), f = pos - k;
      const a = k < 0 ? prev : y[k];
      out.push(a * (1 - f) + y[k + 1] * f);
      pos += ratio;
    }
    pos -= x.length; prev = y[x.length - 1];
    return Float32Array.from(out);
  };
}
let resample = null, resampleFs = 0;

async function init(base){
  try {
    importScripts(base + 'sherpa-onnx-wasm-web.js', base + 'sherpa-onnx-asr.js');
    const M = await SherpaOnnx({ locateFile: (p) => base + p });
    const files = ['encoder.int8.onnx', 'decoder.int8.onnx', 'joiner.int8.onnx', 'tokens.txt'];
    const bufs = await Promise.all(files.map(async (f) => {
      const r = await fetch(base + 'model/' + f);
      if(!r.ok) throw new Error('model file ' + f + ': HTTP ' + r.status);
      return r.arrayBuffer();
    }));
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
    files.forEach((f) => M.FS.unlink('/' + f));    // the recogniser holds its own copy
    ready = true;
    postMessage({ type: 'ready' });
    queue.splice(0).forEach(handle);
  } catch(err){
    failed = true; queue.length = 0;
    postMessage({ type: 'error', msg: String((err && err.message) || err) });
  }
}

function handle(d){
  if(d.type === 'start'){
    if(stream) stream.free();
    stream = rec.createStream(); sid = d.sid; audioSec = 0; lastText = ''; resample = null;
  } else if(d.type === 'audio' && stream){
    if(!resample || resampleFs !== d.fs){ resample = makeResampler(d.fs); resampleFs = d.fs; }
    const x = resample(d.pcm);
    stream.acceptWaveform(16000, x);
    while(rec.isReady(stream)) rec.decode(stream);
    audioSec += x.length / 16000;
    const text = rec.getResult(stream).text;
    postMessage({ type: 'progress', sid, text: text === lastText ? null : text, audioSec });
    lastText = text;
  } else if(d.type === 'finish' && stream){
    stream.acceptWaveform(16000, new Float32Array(Math.round(0.66 * 16000)));   // flush the model's look-ahead
    stream.inputFinished();
    while(rec.isReady(stream)) rec.decode(stream);
    postMessage({ type: 'final', sid, text: rec.getResult(stream).text });
    stream.free(); stream = null;
  }
}

onmessage = (e) => {
  const d = e.data;
  if(d.type === 'init'){ if(!rec && !failed) init(d.base); }
  else if(failed) { /* ignored: the main thread already got 'error' */ }
  else if(!ready) queue.push(d);
  else handle(d);
};
