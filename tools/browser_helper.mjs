
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    ...['google-chrome','google-chrome-stable','chromium','chromium-browser'].flatMap(n => (process.env.PATH || '').split(path.delimiter).map(d => path.join(d,n))),
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ].filter(Boolean);
  return candidates.find(f => { try { return fs.statSync(f).isFile(); } catch { return false; } });
}

export async function launch() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zg-chrome-'));
  const proc = spawn(findChrome(), ['--headless=new','--no-sandbox','--disable-gpu','--remote-debugging-port=0','--user-data-dir='+dir,'--no-first-run','--no-default-browser-check','about:blank'], {stdio:['ignore','ignore','pipe']});
  const wsUrl = await new Promise((resolve,reject)=>{
    let buf=''; const timer=setTimeout(()=>reject(new Error('chrome timeout '+buf)),15000);
    proc.stderr.on('data',d=>{buf+=d; const m=buf.match(/DevTools listening on (ws:\S+)/); if(m){clearTimeout(timer);resolve(m[1]);}});
    proc.on('error',reject);
  });
  const port = new URL(wsUrl).port;
  const targets = await (await fetch('http://127.0.0.1:'+port+'/json')).json();
  const target = targets.find(t=>t.type==='page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(r=>ws.addEventListener('open',r,{once:true}));
  let id=0; const pending=new Map(); const errors=[];
  ws.addEventListener('message',ev=>{
    const m=JSON.parse(ev.data);
    if(m.id && pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(new Error(JSON.stringify(m.error))):p.resolve(m.result);}
    else if(m.method==='Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  });
  const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params}));});
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable'); await send('Network.setCacheDisabled',{cacheDisabled:true});
  const evaluate=async expression=>{
    const r=await send('Runtime.evaluate',{expression:'(async()=>('+expression+'))()',awaitPromise:true,returnByValue:true});
    if(r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const viewport=async(width=1920,height=1080)=>send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  const go=async(url)=>{await send('Page.navigate',{url}); await sleep(900);};
  const screenshot=async file=>{const r=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(file,Buffer.from(r.data,'base64'));};
  const close=async()=>{try{await send('Browser.close');}catch{} try{ws.close();}catch{} proc.kill(); await sleep(100); try{fs.rmSync(dir,{recursive:true,force:true});}catch{}};
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.__anim=[]; window.__sse=0; window.__samples=[];
    const describe=el=>{if(!el||!el.tagName)return '?';return el.tagName.toLowerCase()+(el.id?'#'+el.id:'')+(typeof el.className==='string'&&el.className?'.'+el.className.trim().split(/\\s+/).join('.'):'');};
    for(const type of ['animationstart','animationcancel','transitionrun']) document.addEventListener(type,e=>{
      window.__anim.push({type,name:e.animationName||e.propertyName,target:describe(e.target),chip:!!e.target.closest?.('.pfd-cfg-grid,.pfd-center > .chips')});
    },true);
    const Native=window.EventSource;
    window.EventSource=class extends Native {
      constructor(...args){super(...args); window.__es=this; this.addEventListener('message',e=>{window.__sse++;try{window.__last=JSON.parse(e.data);}catch(_){}});}
    };
  `});
  await viewport();
  return {send,evaluate,viewport,go,screenshot,close,errors};
}
