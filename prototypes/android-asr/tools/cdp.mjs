/* global process -- Node script */
// node cdp.mjs '<js expression>' [urlPrefix]  -> evaluates in the tablet tab (awaits promises)
const prefix = process.argv[3] || 'http://localhost:8090';
const list = await (await fetch('http://localhost:9222/json/list')).json();
const page = list.find((p) => p.type === 'page' && p.url.startsWith(prefix));
if (!page) { console.log('no tab for ' + prefix); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id === 1) {
    const r = d.result;
    console.log(r?.result?.value !== undefined ? (typeof r.result.value === 'string' ? r.result.value : JSON.stringify(r.result.value, null, 1))
      : JSON.stringify(r?.exceptionDetails?.exception?.description || d));
    ws.close(); process.exit(0);
  }
};
ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: process.argv[2], awaitPromise: true, returnByValue: true, userGesture: true } }));
