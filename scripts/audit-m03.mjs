import { spawn } from 'node:child_process';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const origin = 'http://127.0.0.1:5182';
const output = resolve(root, 'design', 'auditoria-missao-03');
const matrixDir = join(output, 'matriz');
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const widths = [320, 360, 375, 390, 414, 430, 768, 1024, 1440];
const routes = [
  ['home', '/'],
  ['catalogo', '/catalogo.html'],
  ['servicos', '/catalogo.html?tipo=servicos'],
  ['galeria', '/galeria'],
  ['protese', '/protese-capilar'],
  ['local', '/contato'],
  ['compartilhar', '/compartilhar.html']
];
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const sha = value => createHash('sha256').update(value).digest('hex');

const expected = await readFile(join(root, 'dist', 'index.html'));
const response = await fetch(origin + '/', { cache: 'no-store' });
const actual = Buffer.from(await response.arrayBuffer());
if (!response.ok || sha(expected) !== sha(actual) || !actual.toString().includes('<title>Aroldo Barber')) {
  throw new Error('A porta 5182 não está servindo exatamente a home da cópia isolada do Aroldo.');
}
await mkdir(matrixDir, { recursive: true });

const profile = mkdtempSync(join(tmpdir(), 'aroldo-m03-chrome-'));
const chrome = spawn(chromePath, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--disable-background-networking', '--hide-scrollbars',
  '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'
], { stdio: 'ignore', windowsHide: true });
const portFile = join(profile, 'DevToolsActivePort');
for (let i = 0; i < 100 && !existsSync(portFile); i++) await pause(100);
if (!existsSync(portFile)) throw new Error('Chromium não abriu a porta de depuração local.');
const port = Number(readFileSync(portFile, 'utf8').split(/\r?\n/)[0]);
const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const target = targets.find(item => item.type === 'page');
if (!target) throw new Error('A página de teste do Chromium não foi encontrada.');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true });
  ws.addEventListener('error', reject, { once: true });
});
let nextId = 1;
const pending = new Map();
const listeners = new Map();
ws.addEventListener('message', event => {
  const packet = JSON.parse(event.data);
  if (packet.id) {
    const job = pending.get(packet.id);
    if (!job) return;
    pending.delete(packet.id);
    packet.error ? job.reject(new Error(packet.error.message)) : job.resolve(packet.result);
  } else for (const callback of listeners.get(packet.method) || []) callback(packet.params);
});
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = nextId++;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});
const on = (event, callback) => {
  const callbacks = listeners.get(event) || [];
  callbacks.push(callback);
  listeners.set(event, callbacks);
  return () => listeners.set(event, callbacks.filter(item => item !== callback));
};
const evaluate = async expression => {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
};
const waitFor = async expression => {
  for (let i = 0; i < 80; i++) {
    if (await evaluate(expression).catch(() => false)) return;
    await pause(100);
  }
  throw new Error('Timeout: ' + expression);
};
const setWidth = async width => {
  await send('Emulation.setDeviceMetricsOverride', {
    width, height: width <= 430 ? 844 : 900, deviceScaleFactor: 1, mobile: width <= 430
  });
  await send('Emulation.setTouchEmulationEnabled', { enabled: width <= 430 });
};
const navigate = async path => {
  await send('Page.navigate', { url: origin + path });
  await waitFor(`document.readyState !== 'loading' && location.pathname === ${JSON.stringify(new URL(path, origin).pathname)}`);
  await pause(450);
};
const screenshot = async filename => {
  const result = await send('Page.captureScreenshot', {
    format: 'png', captureBeyondViewport: false, fromSurface: true
  });
  await writeFile(filename, Buffer.from(result.data, 'base64'));
};
const fullScreenshot = async filename => {
  const result = await send('Page.captureScreenshot', {
    format: 'png', captureBeyondViewport: true, fromSurface: true
  });
  await writeFile(filename, Buffer.from(result.data, 'base64'));
};
const errors = [];
on('Runtime.exceptionThrown', packet => errors.push(packet.exceptionDetails?.text || 'Exceção JavaScript'));
await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
const matrix = [];
const functional = {};
const pwa = {};
try {
  for (const width of widths) {
    await setWidth(width);
    for (const [name, path] of routes) {
      const errorStart = errors.length;
      await navigate(path);
      if (name === 'catalogo' || name === 'servicos') await waitFor("document.querySelectorAll('.catalog-card').length > 0");
      if (name === 'galeria') await waitFor("document.querySelectorAll('.gallery-card').length > 0");
      const metrics = await evaluate(`(() => {
        const doc = document.documentElement, shell = document.querySelector('.home-shell');
        const nav = document.querySelector('.app-nav');
        const box = nav?.getBoundingClientRect();
        const shown = el => { const r=el.getBoundingClientRect(),s=getComputedStyle(el); return r.width>0 && r.height>0 && s.visibility!=='hidden' && s.display!=='none'; };
        const taps = [...document.querySelectorAll('a,button')].filter(el=>!el.classList.contains('skip')&&shown(el)).map(el => ({text:(el.textContent||el.getAttribute('aria-label')||'').trim().slice(0,30),width:Math.round(el.getBoundingClientRect().width),height:Math.round(el.getBoundingClientRect().height)}));
        const broken = [...document.images].filter(img => img.complete && img.naturalWidth===0).map(img => img.getAttribute('src'));
        return {title:document.title,viewport:innerWidth,docWidth:doc.scrollWidth,shellWidth:shell?.scrollWidth??null,
          horizontalScroll:doc.scrollWidth>innerWidth+1 || (shell?.scrollWidth??0)>innerWidth+1,
          navFixed:!!nav && getComputedStyle(nav).position==='fixed',navBottom:box?Math.round(innerHeight-box.bottom):null,
          navItems:nav?.querySelectorAll('a,button').length??0,
          smallTaps:taps.filter(t=>t.width<44 || t.height<44).slice(0,12),
          brokenImages:broken,cardCount:document.querySelectorAll('.catalog-card,.gallery-card').length,
          bodyText:(document.body.innerText||'').slice(0,140)};
      })()`);
      matrix.push({ page: name, width, ...metrics, errors: errors.slice(errorStart) });
      await screenshot(join(matrixDir, `${name}-${width}.png`));
      if (width === 390) await fullScreenshot(join(output, `aroldo-${name}-390.png`));
      process.stdout.write(`${name} ${width}: ${metrics.horizontalScroll ? 'ROLAGEM HORIZONTAL' : 'ok'}\n`);
    }
  }

  functional.homeScroll = {};
  for (const width of [320,390]) {
    await setWidth(width);
    await navigate('/');
    functional.homeScroll[width] = await evaluate(`(() => {const shell=document.querySelector('.home-shell');shell.scrollTop=shell.scrollHeight;const share=document.querySelector('.share-link').getBoundingClientRect();const nav=document.querySelector('.app-nav').getBoundingClientRect();return {scrollTop:shell.scrollTop,shareTop:Math.round(share.top),shareBottom:Math.round(share.bottom),navTop:Math.round(nav.top),shareVisible:share.top>=0&&share.bottom<=nav.top,videoVisible:document.querySelector('.video-card').getBoundingClientRect().bottom<=nav.top};})()`);
    await pause(150);
    await screenshot(join(output, `aroldo-home-${width}-final.png`));
  }

  await send('Emulation.setDeviceMetricsOverride', {width:965,height:1630,deviceScaleFactor:1,mobile:false});
  await send('Emulation.setTouchEmulationEnabled', {enabled:false});
  await navigate('/');
  await screenshot(join(output, 'aroldo-home-965-referencia.png'));

  await setWidth(390);
  await navigate('/catalogo.html');
  await waitFor("document.querySelectorAll('.catalog-card').length === 48");
  functional.catalogInitial = await evaluate("document.querySelectorAll('.catalog-card').length");
  functional.search = await evaluate(`(() => { const field=document.getElementById('catalog-search');field.value='Mullet';field.dispatchEvent(new Event('input',{bubbles:true}));return {count:document.querySelectorAll('.catalog-card').length,name:document.querySelector('.catalog-card strong')?.textContent}; })()`);
  functional.clearSearch = await evaluate(`(() => {document.getElementById('clear-search').click();return document.querySelectorAll('.catalog-card').length})()`);
  functional.services = await evaluate(`(() => { [...document.querySelectorAll('#kind-filter button')].find(x=>x.textContent.includes('Serviços')).click();return {count:document.querySelectorAll('.catalog-card').length,firstPrice:document.querySelector('.catalog-card .price')?.textContent}; })()`);
  functional.styles = await evaluate(`(() => { [...document.querySelectorAll('#kind-filter button')].find(x=>x.textContent.includes('Estilos')).click(); const first=document.querySelector('.catalog-card'); first.click(); const result={count:document.querySelectorAll('.catalog-card').length,stylePrice:!!first.querySelector('.price'),dialogPrice:!!document.querySelector('#item-dialog .dialog-price'),dialogOpen:document.getElementById('item-dialog').open};document.getElementById('item-dialog').close();return result; })()`);
  await fullScreenshot(join(output, 'aroldo-catalogo-estilos-390.png'));

  await navigate('/galeria');
  await waitFor("document.querySelectorAll('.gallery-card').length === 15");
  functional.gallery = await evaluate(`(() => { const count=document.querySelectorAll('.gallery-card').length;const filter=[...document.querySelectorAll('#gallery-categories button')].find(x=>x.dataset.category==='barbas');filter.click();return {total:count,filtered:document.querySelectorAll('.gallery-card').length,status:document.getElementById('gallery-status').textContent}; })()`);

  await navigate('/');
  functional.home = await evaluate(`(() => { document.getElementById('more-open').click();const more=document.getElementById('more-dialog').open;document.getElementById('more-close').click();document.getElementById('video-open').click();const video=document.getElementById('video-dialog').open;const source=document.querySelector('#video-dialog source')?.src;document.getElementById('video-close').click();return {more,video,source,nav:[...document.querySelectorAll('.app-nav a')].map(a=>a.getAttribute('href')),links:[...document.querySelectorAll('.service-grid a')].map(a=>a.getAttribute('href'))}; })()`);
  functional.homeVideoPlayback = await evaluate(`(async()=>{const v=document.querySelector('#video-dialog video');document.getElementById('video-open').click();v.muted=true;try{await v.play();await new Promise(r=>setTimeout(r,650));const result={paused:v.paused,currentTime:v.currentTime,readyState:v.readyState};v.pause();document.getElementById('video-close').click();return result}catch(e){document.getElementById('video-close').click();return {error:String(e)}}})()`);
  await navigate('/protese-capilar');
  functional.prosthesisVideoPlayback = await evaluate(`(async()=>{const v=document.querySelector('main video');if(!v)return {error:'Vídeo não encontrado'};v.muted=true;try{await v.play();await new Promise(r=>setTimeout(r,650));const result={paused:v.paused,currentTime:v.currentTime,readyState:v.readyState};v.pause();return result}catch(e){return {error:String(e)}}})()`);

  await navigate('/compartilhar.html');
  functional.share = await evaluate(`(() => {document.getElementById('whatsapp-share').click();return {qr:!!document.querySelector('#qr-preview svg'),target:document.getElementById('qr-target').textContent,feedback:document.getElementById('share-feedback').textContent};})()`);

  const config = await (await fetch(origin + '/api/public/config')).json();
  const sim = async serverNow => {
    const remove = on('Fetch.requestPaused', packet => {
      const body = Buffer.from(JSON.stringify({ ...config, serverNow })).toString('base64');
      send('Fetch.fulfillRequest', {requestId:packet.requestId,responseCode:200,responseHeaders:[{name:'content-type',value:'application/json'}],body}).catch(() => {});
    });
    await send('Fetch.enable', {patterns:[{urlPattern:origin + '/api/public/config',requestStage:'Request'}]});
    await navigate('/');
    await waitFor("document.getElementById('home-status').dataset.tone !== 'unavailable'");
    const result = await evaluate("({tone:document.getElementById('home-status').dataset.tone,text:document.getElementById('home-status').textContent,schedule:document.getElementById('schedule-copy').textContent})");
    await send('Fetch.disable');
    remove();
    return result;
  };
  functional.openSimulated = await sim('2026-11-30T14:00:00.000Z');
  functional.closedSimulated = await sim('2026-11-30T23:00:00.000Z');

  await navigate('/');
  pwa.manifest = await (await fetch(origin + '/manifest.webmanifest')).json();
  pwa.workerReady = await evaluate("(async()=>{try{const r=await navigator.serviceWorker.ready;return {scope:r.scope,state:r.active?.state}}catch(e){return {error:String(e)}}})()");
  pwa.caches = await evaluate("(async()=>await caches.keys())()");
  await navigate('/');
  await send('Network.emulateNetworkConditions', {offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await navigate('/catalogo.html');
  await waitFor("document.querySelectorAll('.catalog-card').length === 48");
  pwa.offlineCatalog = await evaluate("({title:document.title,count:document.querySelectorAll('.catalog-card').length})");
  await send('Network.emulateNetworkConditions', {offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await navigate('/');
  pwa.updateSimulated = await evaluate(`(async()=>{const old='aroldo-barber-v118-teste-antigo';await caches.open(old);const reg=await navigator.serviceWorker.register('/sw.js?auditoria-m03=atualizacao',{scope:'/'});for(let i=0;i<80 && (!reg.active?.scriptURL.includes('auditoria-m03') || (await caches.keys()).includes(old));i++)await new Promise(r=>setTimeout(r,100));return {active:reg.active?.scriptURL,oldCacheRemoved:!(await caches.keys()).includes(old),caches:await caches.keys()}})()`);
  await send('Network.emulateNetworkConditions', {offline:false,latency:400,downloadThroughput:50000,uploadThroughput:20000});
  await navigate('/');
  await waitFor("document.getElementById('home-status')?.textContent !== 'CONSULTANDO HORÁRIO'");
  pwa.slowConnection = await evaluate("({title:document.title,status:document.getElementById('home-status')?.textContent})");
  await send('Network.emulateNetworkConditions', {offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
} finally {
  await writeFile(join(output, 'resultados-automatizados.json'), JSON.stringify({origin,homeSha256:sha(expected),chromium:target.browserContextId||'local',matrix,functional,pwa,errors},null,2));
  await send('Browser.close').catch(() => {});
  ws.close();
  chrome.kill();
}
console.log(JSON.stringify({matrix:matrix.length,functional,pwa,errors:errors.length},null,2));
