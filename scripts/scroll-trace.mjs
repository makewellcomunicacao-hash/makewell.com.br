// Mede a rolagem logo depois de abrir a página (tarefas longas, intervalos entre quadros, quadros perdidos).
// Uso: HEADFUL=1 node scripts/scroll-trace.mjs <url> [esperaMs] [cpuThrottle]
// Só o Chrome visível (HEADFUL=1) vale como medida: sem janela ele não tem placa de vídeo de verdade e já mostrou
// uma parada falsa de 0,9 s (~LayerTreeHost 1 s depois da navegação). Rodar 3 vezes ou mais; as rodadas variam.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url, waitMs = '0', throttle = '1'] = process.argv.slice(2);
const port = 9500 + Math.floor(Math.random() * 300);
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [...(process.env.HEADFUL ? [] : ['--headless=new']), `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tr-'))}`, '--window-size=1440,900', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  let t; for (let i = 0; i < 40 && !t; i++) { await sleep(250); t = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' }).then((r) => r.json()).catch(() => null); }
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let id = 0; const w = new Map(); const events = []; const frames = []; const on = new Map();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && w.has(m.id)) { w.get(m.id)(m.result); w.delete(m.id); }
    else if (m.method === 'Tracing.dataCollected') events.push(...m.params.value);
    else if (m.method === 'Page.frameAttached') frames.push(m.params); else if (on.has(m.method)) on.get(m.method)(m.params);
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; w.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const once = (method) => new Promise((r) => on.set(method, (p) => { on.delete(method); r(p); }));
  if (!process.env.HEADFUL) await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false }); else await send('Page.bringToFront');
  if (+throttle > 1) await send('Emulation.setCPUThrottlingRate', { rate: +throttle });
  await send('Page.enable');
  await send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'v8.execute', 'loading', 'blink.user_timing', 'cc', 'benchmark', 'disabled-by-default-devtools.timeline.frame', 'gpu', 'viz'] } });
  const loaded = once('Page.loadEventFired');
  await send('Page.navigate', { url });
  await loaded; await sleep(+waitMs);
  const mark = await send('Runtime.evaluate', { expression: 'performance.mark("ROLAGEM"); performance.now()', returnByValue: true });
  for (let i = 0; i < 240; i++) { send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 700, y: 450, deltaX: 0, deltaY: 60 }); await sleep(16); }
  await sleep(500);
  const done = once('Tracing.tracingComplete'); await send('Tracing.end'); await done;
  ws.close();

  const m = events.find((e) => e.name === 'ROLAGEM' && e.cat.includes('blink.user_timing'));
  const t0 = m.ts, main = m.tid, pid = m.pid;
  const dur = events.filter((e) => e.ph === 'X' && e.pid === pid && e.ts + (e.dur || 0) >= t0);
  const mainEv = dur.filter((e) => e.tid === main);
  const tasks = mainEv.filter((e) => e.name === 'RunTask' && e.dur >= 30000).sort((a, b) => b.dur - a.dur).slice(0, 8);
  console.log(`\n${url}  espera=${waitMs}ms  cpu×${throttle}`);
  console.log(`Tarefas longas (≥30 ms) na thread principal depois do início da rolagem: ${mainEv.filter((e) => e.name === 'RunTask' && e.dur >= 30000).length}`);
  for (const k of tasks) {
    const inside = mainEv.filter((e) => e !== k && e.ts >= k.ts && e.ts + e.dur <= k.ts + k.dur && e.dur >= 4000 && e.name !== 'RunTask');
    const agg = {};
    for (const e of inside) {
      const d = e.args?.data || e.args?.beginData || {};
      const where = d.url ? ` ${String(d.url).split('/').slice(-1)[0].slice(0, 40)}${d.lineNumber != null ? ':' + d.lineNumber : ''}${d.functionName ? ' ' + d.functionName : ''}` : (d.type ? ` ${d.type}` : '');
      const key = e.name + where; agg[key] = Math.max(agg[key] || 0, e.dur);
    }
    const top = Object.entries(agg).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([n, d]) => `${n} ${(d / 1000).toFixed(0)}ms`).join(' | ');
    console.log(`  +${((k.ts - t0) / 1000).toFixed(0)}ms  ${(k.dur / 1000).toFixed(0)}ms  → ${top}`);
  }
  const sum = {};
  for (const e of mainEv) if (!['RunTask', 'ThreadControllerImpl::RunTask', 'ThreadController::Task'].includes(e.name) && e.ts >= t0) sum[e.name] = (sum[e.name] || 0) + e.dur;
  console.log('Soma na thread principal (ms, inclui aninhados): ' + Object.entries(sum).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([n, d]) => `${n} ${(d / 1000).toFixed(0)}`).join(' | '));
  const other = {};
  for (const e of dur) if (e.tid !== main && e.dur >= 20000 && e.ts >= t0) { other[e.name] = other[e.name] || { n: 0, max: 0 }; other[e.name].n++; other[e.name].max = Math.max(other[e.name].max, e.dur); }
  console.log('Outras threads, eventos ≥20 ms: ' + (Object.entries(other).sort((a, b) => b[1].max - a[1].max).slice(0, 8).map(([n, d]) => `${n} ×${d.n} máx ${(d.max / 1000).toFixed(0)}ms`).join(' | ') || 'nenhum'));
  const dec = dur.filter((e) => /Decode ?Image|ImageDecodeTask|Decode LazyPixelRef/i.test(e.name) && e.ts >= t0);
  console.log(`Decodificação de imagem durante a rolagem: ${dec.length} eventos, total ${(dec.reduce((s, e) => s + e.dur, 0) / 1000).toFixed(0)}ms, maior ${(Math.max(0, ...dec.map((e) => e.dur)) / 1000).toFixed(0)}ms`);

  const lth = events.filter((e) => e.ph === 'X' && /~LayerTreeHost|ProxyMain::Stop|FinishGLOnImplThread/.test(e.name));
  for (const k of lth) console.log(`  [destr] ${k.name} pid=${k.pid === pid ? 'página' : k.pid} ${(k.dur / 1000).toFixed(0)}ms em ${((k.ts - t0) / 1000).toFixed(0)}ms da rolagem`);
  const big = lth.find((e) => e.name.includes('~LayerTreeHost') && e.dur > 100000);
  if (big) {
    const ctx = events.filter((e) => e.pid === big.pid && e.tid === big.tid && e.ts >= big.ts - 40000 && e.ts <= big.ts + 2000 && e !== big).sort((a, b) => a.ts - b.ts);
    console.log('  contexto antes: ' + [...new Set(ctx.map((e) => e.name + (e.args?.data?.url ? '(' + String(e.args.data.url).slice(0, 60) + ')' : '') + (e.args?.data?.frame ? '' : '')))].slice(0, 60).join(' › '));
    const par = events.filter((e) => e.ph === 'X' && e.pid === big.pid && e.tid === big.tid && e.ts <= big.ts && e.ts + e.dur >= big.ts + big.dur && e !== big).map((e) => e.name + ' ' + JSON.stringify(e.args || {}).slice(0, 200));
    console.log('  dentro de: ' + par.join(' ‹ '));
  }
  const nav = events.filter((e) => /navigationStart|CommitLoad|FrameStartedLoading|loadEventEnd|firstContentfulPaint|FrameDeletedInBrowser|FrameCommittedInBrowser|ProcessReadyInBrowser/.test(e.name)).map((e) => `${e.name}@${((e.ts - t0) / 1000).toFixed(0)} ${String(e.args?.data?.url || e.args?.data?.documentLoaderURL || e.args?.frame || '').slice(0, 50)}`);
  console.log('  marcos: ' + nav.join(' | '));

  console.log('  frames criados: ' + (frames.map((f) => `${f.frameId.slice(0, 6)} pai=${f.parentFrameId.slice(0, 6)} ${(f.stack?.callFrames || []).slice(0, 2).map((c) => c.functionName + '@' + String(c.url).split('/').pop().slice(0, 30) + ':' + c.lineNumber).join('<') || 'sem pilha (HTML)'}`).join(' | ') || 'nenhum'));
  const tEnd = t0 + 240 * 16 * 1000 + 600000;
  const draws = events.filter((e) => e.name === 'DrawFrame' && e.ts >= t0 && e.ts <= tEnd).map((e) => e.ts).sort((a, b) => a - b);
  const gaps = draws.slice(1).map((t, i) => ({ at: (draws[i] - t0) / 1000, gap: (t - draws[i]) / 1000 }));
  const med = gaps.map((g) => g.gap).sort((a, b) => a - b)[gaps.length >> 1] || 0;
  console.log(`  quadros desenhados: ${draws.length}, intervalo mediano ${med.toFixed(1)}ms, intervalos ≥50ms: ${gaps.filter((g) => g.gap >= 50).length}, ≥100ms: ${gaps.filter((g) => g.gap >= 100).length}`);
  console.log('  maiores paradas: ' + gaps.sort((a, b) => b.gap - a.gap).slice(0, 6).map((g) => `${g.gap.toFixed(0)}ms em +${g.at.toFixed(0)}ms`).join(' | '));
  const dropped = events.filter((e) => /DroppedFrame/.test(e.name) && e.ts >= t0 && e.ts <= tEnd).length;
  console.log('  DroppedFrame: ' + dropped);
  const gpuLong = events.filter((e) => e.ph === 'X' && e.pid !== pid && e.dur >= 50000 && e.ts >= t0 && e.ts <= tEnd).sort((a, b) => b.dur - a.dur).slice(0, 6).map((e) => `${e.name} ${(e.dur / 1000).toFixed(0)}ms pid${e.pid}`);
  console.log('  outros processos ≥50ms: ' + (gpuLong.join(' | ') || 'nenhum'));
} finally { chrome.kill(); }
