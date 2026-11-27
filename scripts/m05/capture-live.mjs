import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const origin=process.env.AROLDO_TEST_URL||'http://127.0.0.1:5183';
const output=resolve('design/auditoria-missao-05');
await mkdir(output,{recursive:true});
const profile=mkdtempSync(join(tmpdir(),'aroldo-m05-chrome-'));
const chrome=spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',[
  '--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-extensions','--disable-background-networking',
  '--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'
],{stdio:'ignore',windowsHide:true});
let ws;
const results=[];
try{
  const portFile=join(profile,'DevToolsActivePort');
  for(let i=0;i<100&&!existsSync(portFile);i++)await new Promise(r=>setTimeout(r,100));
  if(!existsSync(portFile))throw new Error('Chromium não iniciou.');
  const port=Number(readFileSync(portFile,'utf8').split(/\r?\n/)[0]);
  const targets=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  ws=new WebSocket(targets.find(x=>x.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})});
  let next=1;const pending=new Map();
  ws.addEventListener('message',event=>{const packet=JSON.parse(event.data);if(packet.id&&pending.has(packet.id)){const task=pending.get(packet.id);pending.delete(packet.id);packet.error?task.reject(new Error(packet.error.message)):task.resolve(packet.result)}});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=next++;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
  const evaluate=async expression=>{const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw new Error(result.exceptionDetails.text);return result.result.value};
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
  const pages=[['home','/'],['catalogo','/catalogo.html'],['galeria','/galeria'],['protese','/protese-capilar'],['local','/local'],['painel-login','/painel']];
  for(const [name,path] of pages){
    for(const width of [320,360,375,390,414,430,768,1024,1440]){
      await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<700});
      await send('Emulation.setTouchEmulationEnabled',{enabled:width<700});
      await send('Page.navigate',{url:origin+path});
      for(let i=0;i<80;i++){if(await evaluate('document.readyState === "complete"').catch(()=>false))break;await new Promise(r=>setTimeout(r,100))}
      await new Promise(r=>setTimeout(r,250));
      const data=await evaluate('({title:document.title,width:innerWidth,scroll:document.documentElement.scrollWidth,body:document.body.innerText.slice(0,250)})');
      const pass=data.title.includes('Aroldo')&&data.scroll<=width+1&&!/Oxente/i.test(data.body);
      results.push({page:name,width,pass,scroll:data.scroll,title:data.title});
      if([390,1440].includes(width)){
        for(let i=0;i<25;i++){
          const pending=await evaluate('/Carregando catálogo|CONSULTANDO HORÁRIO|Carregando galeria/i.test(document.body.innerText)').catch(()=>false);
          if(!pending)break;
          await new Promise(r=>setTimeout(r,120));
        }
        await new Promise(r=>setTimeout(r,250));
        const image=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
        await writeFile(join(output,`${name}-${width}.png`),Buffer.from(image.data,'base64'));
      }
    }
  }
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:900,deviceScaleFactor:1,mobile:true});
  await send('Page.navigate',{url:origin+'/'});
  for(let i=0;i<80;i++){if(await evaluate('document.readyState === "complete"').catch(()=>false))break;await new Promise(r=>setTimeout(r,100))}
  const pwa=await evaluate('(async()=>{const registration=await navigator.serviceWorker.ready;const keys=await caches.keys();return {registered:!!registration.active,caches:keys.filter(x=>x.startsWith("aroldo-barber-")),manifest:!!document.querySelector("link[rel=manifest]")}})()');
  const catalog=await fetch(origin+'/api/public/catalog');
  if(!catalog.ok)throw new Error('API pública indisponível antes do teste offline.');
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await send('Page.reload',{ignoreCache:false});
  await new Promise(r=>setTimeout(r,600));
  const offline=await evaluate('({title:document.title,logo:!!document.querySelector(".brand-logo"),body:document.body.innerText.slice(0,100)})').catch(()=>({title:'',logo:false}));
  await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await writeFile(join(output,'resultado-live.json'),JSON.stringify({at:new Date().toISOString(),origin,results,pwa,offline},null,2)+'\n');
  console.log(JSON.stringify({checked:results.length,passed:results.filter(x=>x.pass).length,pwa,offline},null,2));
  if(results.some(x=>!x.pass))process.exitCode=1;
}finally{ws?.close();chrome.kill();}
