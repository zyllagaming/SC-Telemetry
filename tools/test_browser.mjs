// Browser integration tests using real HTTP server-sent events and synthetic telemetry.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { launch, sleep, findChrome } from './browser_helper.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.join(here, '..', 'web');

export async function runBrowserTests(check) {
  console.log('v4.3.1 browser SSE integration');
  if (!findChrome()) {
    if (process.env.ZG_REQUIRE_BROWSER === '1') {
      check('Chrome or Chromium is available', false);
    } else {
      console.log('  skip browser tests: Chrome/Chromium not installed (set CHROME_PATH to enable)');
    }
    return;
  }
  const fixtures = JSON.parse(fs.readFileSync(path.join(here, 'browser_fixtures.json'), 'utf8'));
  const clone = x => JSON.parse(JSON.stringify(x));
  const fixture = name => {
    const s = clone(fixtures[name]);
    s.source = 'live'; s.status = 'live'; delete s.demoScene;
    return s;
  };
  let snap = fixture('anvil');
  let paused = false, offline = false;
  const clients = new Set();
  let resetMode = 'deny', resetCalls = 0, releaseReset = null;
  const json = (res, data, status = 200) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(data));
  };
  const types = { '.js':'text/javascript', '.css':'text/css', '.html':'text/html', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.woff2':'font/woff2', '.woff':'font/woff', '.ttf':'font/ttf' };
  function emit() {
    if (paused || offline) return;
    snap.seq = (snap.seq || 0) + 1;
    const data = 'data: ' + JSON.stringify(snap) + '\n\n';
    for (const c of clients) c.write(data);
  }
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://localhost');
    if (u.pathname === '/events') {
      if (offline) { res.writeHead(503); res.end(); return; }
      res.writeHead(200, { 'Content-Type':'text/event-stream', 'Cache-Control':'no-store', 'Connection':'keep-alive' });
      res.write(': connected\n\n');
      clients.add(res);
      if (!paused) res.write('data: ' + JSON.stringify(snap) + '\n\n');
      req.on('close', () => clients.delete(res));
      return;
    }
    if (u.pathname === '/api/state') return json(res, snap);
    if (u.pathname === '/api/scenes') return json(res, []);
    if (u.pathname === '/api/config') return json(res, {});
    if (u.pathname === '/api/session/reset') {
      resetCalls++;
      if (resetMode === 'deny') return json(res, { ok:false }, 403);
      if (resetMode === 'invalid') return json(res, { ok:false });
      releaseReset = () => json(res, { ok:true });
      return;
    }
    if (u.pathname.startsWith('/api/')) return json(res, {});
    let name = decodeURIComponent(u.pathname).slice(1);
    if (!name || name === 'portrait') name = 'dashboard.html';
    if (name === 'chyron') name = 'chyron.html';
    const file = path.resolve(web, name);
    if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404); res.end(); return;
    }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const timer = setInterval(emit, 100);
  let b;
  try {
    b = await launch();
    const ev = b.evaluate;
    async function waitFor(expr, timeout = 5000) {
      const end = Date.now() + timeout;
      while (Date.now() < end) {
        try { if (await ev(expr)) return true; } catch (_) {}
        await sleep(60);
      }
      return false;
    }
    async function open(layout = 'landscape', view = 'expanded') {
      paused = false; offline = false;
      const query = '/?nosplash=1&layout=' + layout + (view ? '&view=' + view : '');
      await b.go(base + query);
      const ok = await waitFor('window.__sse > 0');
      if (!ok) throw new Error('Dashboard did not receive SSE');
    }
    const click = sel => ev('document.querySelector(' + JSON.stringify(sel) + ').click()');
    const glanceAction = async act => {
      if (await ev('document.body.classList.contains("view-expanded")')) await click('#backToGlanceBtn');
      await click('#glanceRoot [data-act="'+act+'"]');
    };
    const visible = (id) => ev('(()=>{const e=document.getElementById(' + JSON.stringify(id) + ');if(!e)return false;const r=e.getBoundingClientRect(),s=getComputedStyle(e);const h=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return s.display!=="none"&&s.visibility!=="hidden"&&r.width>=90&&r.height>=36&&r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&!!h&&(e===h||e.contains(h));})()');

    for (const [w,h,layout] of [[1920,1080,'landscape'],[1280,720,'landscape'],[1080,1920,'portrait']]) {
      snap = fixture('anvil');
      await b.viewport(w,h);
      await open(layout,'expanded');
      const sizes = [];
      let previous = null;
      await sleep(350);
      await ev('(window.__gridNodes=[...document.querySelectorAll("#grid .panel")], window.__chip=document.querySelector(".pfd-cfg-grid,.pfd-center > .chips"), window.__anim.length=0, true)');
      for (const v of [-0.04, 0, -0, 0.04, -3.2, 3.2, -18.8, -125.4, 1234.5, null]) {
        snap.vehicle.vsi = v;
        snap.vehicle.heading += 1;
        emit();
        await sleep(35);
        sizes.push(await ev('(()=>{const p=document.querySelector(".pfd-core");return {text:document.querySelector(".pfd-vsi-val")?.textContent,height:p?.getBoundingClientRect().height,chip:window.__chip?.getBoundingClientRect().top}})()'));
      }
      const label = w + 'x' + h + ' ' + layout;
      check(label + ': VSI formats zero and signed values', sizes.slice(0,6).map(x=>x.text).join(',') === '0.0,0.0,0.0,0.0,-3.2,+3.2' && sizes[9].text === '—', JSON.stringify(sizes.map(x=>x.text)));
      check(label + ': flight panel and chip positions stay stable', sizes.every(x=>x.height != null && Math.abs(x.height-sizes[0].height)<0.5 && Math.abs(x.chip-sizes[0].chip)<0.5), JSON.stringify(sizes));
      const stable = await ev('(()=>({panels:window.__gridNodes.every(n=>n.isConnected),chip:!!window.__chip&&window.__chip.isConnected,entry:window.__anim.filter(a=>a.type==="animationstart"&&["panelIn","zgFadeSlideIn","zgCardIn","zgModalIn"].includes(a.name))}))()');
      check(label + ': SSE ticks preserve Expanded nodes without replaying entry animations', stable.panels && stable.chip && stable.entry.length===0, JSON.stringify(stable));

      await ev('(document.getElementById("main").scrollTop=10000,true)');
      check(label + ': Glance button is visible and clickable at bottom of Expanded', await visible('backToGlanceBtn'));
      await ev('(document.getElementById("main").scrollTop=0,true)');
      check(label + ': Glance button is visible and clickable at top of Expanded', await visible('backToGlanceBtn'));
      await click('#backToGlanceBtn');
      check(label + ': Glance button switches back and saves preference', await ev('document.body.classList.contains("view-glance") && localStorage.getItem("zg_view_v41")==="glance" && !new URLSearchParams(location.search).has("view")'));
      await open(layout,null);
      check(label + ': Glance preference survives reload', await ev('document.body.classList.contains("view-glance")'));

      await sleep(300);
      await ev('(window.__footer=document.querySelector("#glanceRoot .gl-footer"),window.__gl=document.querySelector("#glanceRoot .gl-body > *"),window.__anim.length=0,true)');
      snap.vehicle.speed += 3;
      await sleep(350);
      check(label + ': Glance ticks preserve body and footer', await ev('window.__footer.isConnected && window.__gl.isConnected && !window.__anim.some(a=>a.name==="zgFadeSlideIn")'));
      await click('#glanceRoot [data-act="expanded"]');
      check(label + ': Expanded preference is saved', await ev('document.body.classList.contains("view-expanded") && localStorage.getItem("zg_view_v41")==="expanded"'));
      await open(layout,null);
      check(label + ': Expanded preference survives reload', await ev('document.body.classList.contains("view-expanded")'));
      await click('#backToGlanceFooterBtn');
      check(label + ': footer button also returns to Glance', await ev('document.body.classList.contains("view-glance") && localStorage.getItem("zg_view_v41")==="glance"'));
    }

    await b.viewport(1920,1080);
    snap=fixture('anvil');
    await open('landscape','expanded');
    let mismatched=[];
    for(const name of ['anvil','turret','salvage','onfoot']) {
      snap=fixture(name); emit(); await sleep(400);
      await ev('(window.__anim.length=0,window.__nodes=[...document.querySelectorAll("#grid .panel")],true)');
      for(let i=0;i<3;i++){ if(snap.vehicle){snap.vehicle.speed=(snap.vehicle.speed||0)+1;snap.vehicle.heading=((snap.vehicle.heading||0)+7)%360;} emit();await sleep(110); }
      const result=await ev('(()=>{let bad=[];for(const body of document.querySelectorAll("#grid [data-body],#masterCaution")){if(body._zgHTML==null)continue;const t=document.createElement("template");t.innerHTML=body._zgHTML;if(t.innerHTML!==body.innerHTML)bad.push(body.closest(".panel")?.dataset.pid||body.id);}return {bad,stable:window.__nodes.every(n=>n.isConnected),entry:window.__anim.filter(a=>a.type==="animationstart"&&["panelIn","zgFadeSlideIn"].includes(a.name)).length};})()');
      check(name + ': patched DOM matches current telemetry and remains stable', !result.bad.length && result.stable && !result.entry, JSON.stringify(result));
    }

    snap=fixture('salvage');
    snap.actor.contract={title:'Delivery Assignment',objective:'Deliver a package',done:1,total:2};
    snap.session.webDelta=true;
    await open('landscape','expanded');
    check('Expanded salvage uses accurate labels', await ev('(()=>{const t=document.getElementById("grid").innerText.toUpperCase();return t.includes("SHIP SPEED")&&t.includes("TRACKED CONTRACT")&&t.includes("NET AUEC CHANGE")&&!t.includes("DRIFT SPEED");})()'));
    snap.session.webDelta=false; emit(); await sleep(200);
    const deltaText=await ev('window.ZG_GLANCE.computeSessionEarnings(window.__last).deltaText');
    check('web visibility hides Expanded session balance change', await ev('!document.getElementById("grid").innerText.includes('+JSON.stringify(deltaText)+') && document.getElementById("topDeltaPill").hidden'));
    await click('#backToGlanceBtn'); await sleep(200);
    check('web visibility hides Glance session balance change', await ev('!document.getElementById("glanceRoot").innerText.includes('+JSON.stringify(deltaText)+')'));
    await click('#glanceRoot [data-act="session"]');
    check('Session modal still shows balance change on demand', await ev('document.getElementById("sessionModal").innerText.includes('+JSON.stringify(deltaText)+')'));

    snap=fixture('anvil');snap.actor.location=['Stanton','ArcCorp','Area18'];
    await open('landscape','expanded');
    await click('#mapBtn');
    check('major landing zone opens star map by default', await ev('document.querySelector("#mapModal [data-map-tab=star]").getAttribute("aria-selected")==="true" && !!document.querySelector("#mapModal .sm-beacon")'));
    snap.actor.location=['Nyx','Delamar','Levski'];emit();
    check('open map follows system jump', await waitFor('document.querySelector("#mapModal .sm-loc-trail")?.textContent.includes("Levski") && document.querySelector("#mapModal [data-map-sys=nyx]")?.getAttribute("aria-pressed")==="true"'));

    await ev('(()=>{const e=document.querySelector("#mapModal [data-map-sys=pyro]");e.focus();window.__focus=e;e.click();window.__svg=document.querySelector("#mapModal .sm-canvas-wrap svg");return true;})()');
    snap.actor.location=['Stanton','microTech','Calliope'];emit();await sleep(200);
    check('manual map system and keyboard focus survive telemetry update', await ev('document.querySelector("#mapModal [data-map-sys=pyro]").getAttribute("aria-pressed")==="true" && document.activeElement===window.__focus && document.querySelector("#mapModal .sm-loc-trail").textContent.includes("Calliope")'));
    await click('#mapModal [data-map-tab="city"]');
    snap.actor.location=['Stanton','ArcCorp','Area18'];emit();await sleep(200);
    check('selected landing-zone tab survives telemetry update', await ev('document.querySelector("#mapModal [data-map-tab=city]").getAttribute("aria-selected")==="true" && document.querySelector("#mapModal .sm-lz-title").textContent.includes("Area18")'));
    await click('#mapModal [data-map-tab="star"]');
    await click('#mapModal [data-map-sys="stanton"]');

    paused=true;
    await click('#closeMapModal');await click('#mapBtn');
    paused=false;emit();await sleep(150);
    check('opening map after fresh data restores current marker', await waitFor('!!document.querySelector("#mapModal .sm-beacon") && !document.querySelector("#mapModal .sm-stale")'));
    paused=true;
    const before=await ev('document.getElementById("diagModalBody").textContent');
    await sleep(3200);
    await sleep(600);
    check('timer marks open map stale without new telemetry', await ev('!!document.querySelector("#mapModal .sm-stale") && !document.querySelector("#mapModal .sm-beacon") && document.getElementById("mapModalBody").textContent.includes("LAST KNOWN")'), await ev("document.getElementById(\"mapModalBody\").innerText.slice(0,300)"));
    await glanceAction('diag');
    check('rerendering diagnostics does not refresh stale telemetry', await ev('document.getElementById("diagModalBody").innerText.includes("STALE")'));
    await click('#closeDiagModal');

    paused=false;snap=fixture('anvil');emit();
    check('fresh telemetry restores map after stale state', await waitFor('!!document.querySelector("#mapModal .sm-beacon") && !document.querySelector("#mapModal .sm-stale")'));

    offline=true;
    for(const c of clients)c.destroy();
    clients.clear();
    check('SSE disconnect clears current-location marker', await waitFor('document.querySelector("#mapModal .sm-stale")?.textContent.includes("Disconnected") && !document.querySelector("#mapModal .sm-beacon")'));
    await glanceAction('diag');
    check('diagnostics reports SSE disconnect', await waitFor('document.getElementById("diagModalBody").innerText.includes("DISCONNECTED") && document.getElementById("diagModalBody").innerText.includes("RECONNECTING")'));
    offline=false;snap=fixture('anvil');snap.game.packetLoss=0.5;snap.actor.location=['Nyx','Delamar','Levski'];
    check('reconnect restores diagnostics and formats 0.5% packet loss', await waitFor('(()=>{const c=[...document.querySelectorAll("#diagModalBody .diag-cell")];const get=n=>c.find(e=>e.querySelector(".diag-lbl")?.textContent===n)?.querySelector(".diag-val")?.textContent||"";return get("Connection Status").includes("LIVE")&&get("Packet Loss")==="0.5%" })()'));
    await click('#closeDiagModal');await click('#mapBtn');
    check('reconnect restores current map location', await waitFor('!!document.querySelector("#mapModal .sm-beacon") && document.querySelector("#mapModal .sm-loc-trail").textContent.includes("Levski")'));
    snap={version:'4.3.1',source:'live',status:'offline',message:'Game disconnected',game:{},session:snap.session};emit();
    check('game disconnect keeps only last known map location', await waitFor('!!document.querySelector("#mapModal .sm-stale") && !document.querySelector("#mapModal .sm-beacon") && document.querySelector("#mapModal .sm-loc-trail").textContent.includes("Levski")'));
    snap=fixture('anvil');emit();
    check('game reconnect restores live location', await waitFor('!!document.querySelector("#mapModal .sm-beacon") && !document.querySelector("#mapModal .sm-stale")'));

    await click('#closeMapModal');
    await glanceAction('session');
    resetMode='deny';resetCalls=0;
    await click('#sessionModalResetBtn');
    check('403 reset shows an error and never success', await waitFor('document.getElementById("sessionModalResetStatus").textContent.includes("Reset denied")') && await ev('!document.getElementById("sessionModalResetBtn").textContent.includes("Session Reset!") && !document.getElementById("sessionModalResetBtn").disabled'));
    resetMode='invalid';
    await click('#resetSessionBtn');
    check('reset rejects unsuccessful response body', await waitFor('document.getElementById("resetSessionStatus").textContent.includes("Could not confirm")'));
    resetMode='hold';resetCalls=0;
    await click('#sessionModalResetBtn');
    await waitFor('document.getElementById("sessionModalResetBtn").disabled');
    await click('#sessionModalResetBtn');await click('#resetSessionBtn');
    await sleep(100);
    check('pending reset disables both buttons and prevents duplicate requests', resetCalls===1 && await ev('document.getElementById("sessionModalResetBtn").disabled && document.getElementById("resetSessionBtn").disabled'));
    if(releaseReset) releaseReset();
    check('accepted reset reports success and reenables buttons', await waitFor('document.getElementById("sessionModalResetStatus").textContent.includes("Session counters reset.") && !document.getElementById("sessionModalResetBtn").disabled'));

    snap=fixture('anvil');snap.game.state='FRONT_END';
    await open('landscape','expanded');await sleep(550);
    check('standby overlay keeps a usable Glance button',await visible('backToGlanceStandbyBtn'));
    await click('#backToGlanceStandbyBtn');
    check('standby Glance button returns to Glance',await ev('document.body.classList.contains("view-glance")'));
    snap=fixture('anvil');snap.vehicle.quantum={state:'TRAVELING',spool:1,calib:1,dest:'Hurston'};
    await open('landscape','expanded');await sleep(550);
    check('quantum overlay keeps a usable Glance button',await visible('backToGlanceQuantumBtn'));
    await click('#backToGlanceQuantumBtn');
    check('quantum Glance button returns to Glance',await ev('document.body.classList.contains("view-glance")'));

    await b.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    snap=fixture('anvil');await open('landscape','expanded');
    await click('#backToGlanceBtn');
    check('reduced motion suppresses view transition',await ev('!document.querySelector(".zg-anim-enter") && getComputedStyle(document.getElementById("glanceRoot")).animationName==="none"'));
    // ---------- v4.4.0 real-browser integration tests ----------
    await b.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});

    // 1. Master Mode badge in Glance and Expanded (SCM blue, NAV purple, unknown dimmed dash)
    snap=fixture('anvil');snap.vehicle.masterMode='SCM';
    await open('landscape','glance');await sleep(300);
    check('Glance topbar shows SCM blue badge',await ev('document.getElementById("mmBadge").textContent==="SCM" && document.getElementById("mmBadge").classList.contains("mm-scm") && getComputedStyle(document.getElementById("mmBadge")).display!=="none"'));
    snap=fixture('anvil');snap.vehicle.masterMode='NAVIGATION';
    await sleep(300);
    check('Glance topbar updates to NAV purple badge',await ev('document.getElementById("mmBadge").textContent==="NAV" && document.getElementById("mmBadge").classList.contains("mm-nav")'));
    snap=fixture('anvil');snap.vehicle.masterMode='';
    await sleep(300);
    check('Glance topbar shows dimmed dash when masterMode unreported',await ev('document.getElementById("mmBadge").textContent==="—" && document.getElementById("mmBadge").classList.contains("mm-unknown")'));

    // 2. Expanded Shields & Hull Integrity: on-ring percents, no separate 4 boxes
    snap=fixture('anvil');
    await open('landscape','expanded');await sleep(350);
    check('Expanded shields panel puts per-face % on ring and removes 4 boxes',await ev('!document.querySelector(".shield-sectors") && !!document.querySelector("[data-shield-face=front]") && !!document.querySelector("[data-shield-face=stbd]") && document.querySelectorAll(".shield-bar-lg").length===2'));

    // 3. Power-state overlay: first-load ON -> no boot, ON->OFF flicker -> offline, OFF->ON boot -> on, footer never blocked
    snap=fixture('anvil');snap.vehicle.power={Powerplant:true};
    await open('landscape','glance');await sleep(300);
    check('Power first-load ON has no boot overlay',await ev('document.getElementById("powerOverlay").hidden===true'));
    snap=fixture('anvil');snap.vehicle.power={Powerplant:false};
    await sleep(200);
    check('Power ON->OFF enters flicker_off',await ev('document.getElementById("powerOverlay").dataset.phase==="flicker_off"'));
    await sleep(700);
    check('Power flicker settles to offline with SYSTEMS OFFLINE',await ev('document.getElementById("powerOverlay").dataset.phase==="offline" && document.getElementById("powerOverlay").hidden===false'));
    check('Power offline does not block Glance footer buttons',await ev('(()=>{const r=document.querySelector(".gl-foot-btn").getBoundingClientRect();const el=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return Boolean(el && el.closest(".gl-foot-btn"));})()'));
    snap=fixture('anvil');snap.vehicle.power={Powerplant:true};
    await sleep(300);
    check('Power OFF->ON shows Initializing Systems boot screen',await ev('document.getElementById("powerOverlay").dataset.phase==="booting" && document.getElementById("powerOverlay").textContent.includes("INITIALIZING SYSTEMS")'));
    await sleep(2000);
    check('Power boot finishes and reveals live dashboard',await ev('document.getElementById("powerOverlay").hidden===true && document.getElementById("powerOverlay").dataset.phase==="on"'));

    // 4. On-Foot animated vitals + no DOM rebuild on steady 10 Hz ticks + viewport fit at 1280x720 and 1080x1920
    snap=fixture('onfoot');
    await open('landscape','glance');await sleep(350);
    await ev('(window.__vtRef = document.querySelector("[data-vital-kind=heartRate]"), true)');
    await sleep(450); // several 10 Hz SSE ticks
    check('On-Foot vitals tile DOM node is preserved across steady ticks',await ev('document.querySelector("[data-vital-kind=heartRate]") === window.__vtRef'));
    await b.send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});
    await sleep(200);
    check('On-Foot vitals fits 1920x1080 landscape without overflow',await ev('document.documentElement.scrollWidth<=1922 && document.documentElement.scrollHeight<=1082'));
    await b.send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
    await sleep(250);
    check('On-Foot vitals fits 1280x720 landscape without overflow',await ev('document.documentElement.scrollWidth<=1282 && document.documentElement.scrollHeight<=722'));
    await b.send('Emulation.setDeviceMetricsOverride',{width:1080,height:1920,deviceScaleFactor:1,mobile:false});
    await open('portrait','glance');await sleep(350);
    check('On-Foot vitals fits 1080x1920 portrait without overflow',await ev('document.documentElement.scrollWidth<=1082 && document.documentElement.scrollHeight<=1922'));
    await b.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await sleep(150);
    check('Reduced motion freezes On-Foot vitals animations',await ev('getComputedStyle(document.querySelector(".vt-ic-breathe")).animationName==="none" && getComputedStyle(document.querySelector(".vt-ecg-trace")).animationName==="none"'));
    snap=fixture('anvil');snap.vehicle.power={Powerplant:false};
    await b.send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
    await open('landscape','glance');await sleep(250);
    snap=fixture('anvil');snap.vehicle.power={Powerplant:true};
    await sleep(250);
    check('Reduced motion skips power boot animation instantaneously',await ev('document.getElementById("powerOverlay").hidden===true && document.getElementById("powerOverlay").dataset.phase==="on"'));

    // v4.4.1: reported-only Glance altitude and stable DOM/layout.
    await b.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
    const update441=async()=>{
      emit();
      const seq=snap.seq;
      const ok=await waitFor('window.__last && window.__last.seq >= '+seq);
      await sleep(80);
      if(!ok)throw new Error('Telemetry update was not received');
    };
    const readAlt=s=>{
      const read=id=>{const e=document.getElementById(id);if(!e)return null;const r=e.getBoundingClientRect(),st=getComputedStyle(e);return {text:e.textContent,visible:st.display!=='none'&&st.visibility!=='hidden'&&r.width>0&&r.height>0};};
      const rect=e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(n=>Math.round(n*10)/10);};
      return {
        asl:read('glAlt-asl'),agl:read('glAlt-agl'),
        stable:[...document.querySelectorAll('#glanceRoot .gl-card,#glFlightSpeed,#glFlightVSI,#glanceRoot .gl-hdg-row,#glanceRoot .gl-drift-hero,#glanceRoot .gl-salv-ifcs-row')].map(rect),
        text:document.getElementById('glanceRoot').innerText
      };
    };
    const altState=()=>ev('('+readAlt.toString()+')()');
    const sameRects=(a,b)=>a.length===b.length && a.every((r,i)=>r&&b[i]&&r.every((n,j)=>Math.abs(n-b[i][j])<0.6));
    for(const [w,h,layout] of [[1920,1080,'landscape'],[1280,720,'landscape'],[1080,1920,'portrait']]) {
      await b.viewport(w,h);
      const label='v4.4.1 '+w+'x'+h+' '+layout;
      for(const mode of ['pilot','salvage','ground','quantum']) {
        snap=fixture(mode==='salvage'?'salvage':'anvil');
        if(mode==='ground'){snap.vehicle.type='GROUND';snap.actor.operatorMode='';}
        if(mode==='quantum'){snap.vehicle.quantum={state:'TRAVELING',dest:'microTech',remainKm:100,eta:10};}
        snap.vehicle.altitude=4280;snap.vehicle.radarAlt=1240;
        await open(layout,'glance');
        if(mode==='quantum'){
          // Reveal the underlying Glance instruments behind the quantum takeover for layout checks.
          await ev('(document.getElementById("qtOverlay").style.display="none",true)');
        }
        await sleep(350);
        const initial=await altState();
        check(label+' '+mode+': reported altitudes are visible',
          initial.asl?.visible && initial.asl.text==='ALT ASL4,280m' && initial.agl?.visible && initial.agl.text==='RADAR ALT (AGL)1,240m',JSON.stringify([initial.asl,initial.agl]));
        await ev('(window.__a441=document.getElementById("glAlt-asl"),window.__g441=document.getElementById("glAlt-agl"),window.__s441=document.getElementById("glFlightSpeed"),window.__anim.length=0,true)');
        const ticks=[];
        for(const [a,g] of [[999,9],[1000,10],[999999,999999],[-25,0]]) {
          snap.vehicle.altitude=a;snap.vehicle.radarAlt=g;
          await update441();ticks.push(await altState());
        }
        const style441=await ev('(()=>{const es=[...document.querySelectorAll("#glanceRoot .gl-altitude")];return {same:document.getElementById("glAlt-asl")===window.__a441&&document.getElementById("glAlt-agl")===window.__g441,style:es.every(e=>{const c=e.closest(".gl-card").getBoundingClientRect(),r=e.getBoundingClientRect();return r.left>=c.left-0.5&&r.right<=c.right+0.5&&r.top>=c.top-0.5&&r.bottom<=c.bottom+0.5&&[...e.querySelectorAll(".gl-m-lbl,.gl-m-val")].every(x=>{const s=getComputedStyle(x),q=x.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(x);const t=range.getBoundingClientRect();return s.whiteSpace==="nowrap"&&s.fontVariantNumeric.includes("tabular-nums")&&q.right<=r.right+1&&t.right<=r.right+1&&x.scrollWidth<=x.clientWidth+1;});}),anim:window.__anim.filter(a=>a.target.includes("gl-altitude")||a.name==="zgFadeSlideIn")};})()');
        check(label+' '+mode+': altitude ticks keep DOM nodes and fit on one line',
          style441.same&&style441.style&&!style441.anim.length&&ticks[3].asl?.text==='ALT ASL-25m'&&ticks[3].agl?.text==='RADAR ALT (AGL)0m',JSON.stringify(style441));

        snap.vehicle.altitude=null;snap.vehicle.radarAlt=321;
        await update441();const onlyRadar=await altState();
        snap.vehicle.altitude=654;snap.vehicle.radarAlt=null;
        await update441();const onlyAsl=await altState();
        check(label+' '+mode+': ASL and radar altitude appear independently',
          !onlyRadar.asl&&onlyRadar.agl?.text==='RADAR ALT (AGL)321m'&&onlyAsl.asl?.text==='ALT ASL654m'&&!onlyAsl.agl);

        delete snap.vehicle.altitude;snap.vehicle.radarAlt=null;
        await update441();const absent=await altState();
        check(label+' '+mode+': unreported altitude is removed without placeholders',
          !absent.asl&&!absent.agl&&!/ALT ASL|RADAR ALT|ALTITUDE/.test(absent.text));
        snap.vehicle.altitude=4280;snap.vehicle.radarAlt=1240;
        await update441();const restored=await altState();
        const states=[...ticks,onlyRadar,onlyAsl,absent,restored];
        check(label+' '+mode+': showing, hiding, and ticking altitude does not shift layout',
          restored.asl&&restored.agl&&states.every(x=>sameRects(initial.stable,x.stable)),
          JSON.stringify({initial:initial.stable,changed:states.find(x=>!sameRects(initial.stable,x.stable))?.stable}));

        if(mode==='pilot') {
          await ev('(()=>{window.__mut441=0;window.__obs441=new MutationObserver(ms=>{for(const m of ms)if(m.type!=="attributes"||m.attributeName!=="style")window.__mut441++;});for(const id of ["glAlt-asl","glAlt-agl"])window.__obs441.observe(document.getElementById(id),{subtree:true,childList:true,characterData:true,attributes:true});return true;})()');
          snap.vehicle.speed+=1;
          await update441();await sleep(350);
          const quiet=await ev('(()=>{window.__obs441.disconnect();return window.__mut441===0&&document.getElementById("glAlt-asl")===window.__a441||document.getElementById("glAlt-asl")&&window.__mut441===0;})()');
          check(label+': unchanged altitude produces no DOM mutations',quiet);
          if(w!==1280&&process.env.ZG_SCREENSHOTS==='1')await b.screenshot('/workspace/sc_telemetry_overlay/verify_v441_glance_altitude_'+layout+'.png');
          snap.vehicle.altitude=1000000;snap.vehicle.radarAlt=1000000;
          await update441();const sentinel=await altState();
          check(label+': unavailable altitude sentinels stay hidden',!sentinel.asl&&!sentinel.agl);
          if(layout==='portrait'&&process.env.ZG_SCREENSHOTS==='1')await b.screenshot('/workspace/sc_telemetry_overlay/verify_v441_glance_altitude_not_reported.png');
          snap.actor.locomotion='ON_FOOT';snap.actor.operatorMode='';snap.vehicle=null;
          await update441();const foot=await altState();
          check(label+': on-foot view has no altitude',!foot.asl&&!foot.agl);
        }
      }
    }

    // v4.4.1: NAV suppresses only intentionally disabled weapons and shields.
    const navFixture=()=>{
      const s=fixture('anvil');
      const v=s.vehicle;
      v.shieldLevel=0;v.shieldFaces=[0,0,0,0];
      v.power.Weapons=false;v.power['Shield Gen']=false;v.power['Shield Emit']=false;
      v.hull=0.2;v.h2=0.1;v.qtFuel=0.05;
      s.actor.vitals.health={cur:40,max:100};
      v.annunciators=[
        {name:'WPN',state:'major-flash'},{name:'SHLD',state:'minor-flash'},
        {name:'PWR',state:'minor'},{name:'QDRV',state:'minor'},
        {name:'FUEL',state:'minor'},{name:'MISL',state:'minor'}
      ];
      for(const x of s.weapons.weapons){x.powered=false;x.ready=false;}
      return s;
    };
    for(const [w,h,layout] of [[1920,1080,'landscape'],[1080,1920,'portrait']]) {
      await b.viewport(w,h);
      snap=navFixture();
      await open(layout,'glance');await sleep(300);
      await ev('(window.__navRing=document.querySelector("#glanceRoot .vc-svg"),window.__navCard=document.querySelector("#glanceRoot .gl-zone-cond"),true)');
      for(const mode of ['SCM','NAVIGATION','SCM','NAV',undefined,null,'UNKNOWN','STEALTH','NAVIGATION']) {
        if(mode===undefined)delete snap.vehicle.masterMode;else snap.vehicle.masterMode=mode;
        await update441();
        const nav=mode==='NAVIGATION'||mode==='NAV';
        const d=await ev('(()=>{const root=document.getElementById("glanceRoot"),banner=root.querySelector(".gl-alert-wrap");return {text:banner.innerText,meta:banner.querySelector(".gl-alert-meta")?.textContent,badge:document.getElementById("mmBadge").textContent,shield:root.querySelectorAll(".gl-cond-summary > span")[2]?.innerHTML,rings:[...root.querySelectorAll(".sh-ring-pill .sh-ring-val")].map(e=>({text:e.textContent,color:e.getAttribute("fill")})),same:window.__navRing===root.querySelector(".vc-svg")&&window.__navCard===root.querySelector(".gl-zone-cond")};})()');
        const count=parseInt(d.meta||'0',10);
        // Drawer content is hidden until opened; open it only for reading the complete alert list.
        await click('#glanceRoot [data-act="alerts"]');
        const full=await ev('document.querySelector("#glanceRoot .gl-alert-wrap").innerText');
        await click('#glanceRoot [data-act="alerts"]');
        const suppressed=['WEAPONS WARNING','SHIELDS CAUTION','SHIELDS LOW'];
        const retained=['POWER CAUTION','QUANTUM DRIVE CAUTION','FUEL CAUTION','MISSILE LOCK CAUTION','HULL CRITICAL','HYDROGEN LOW','QUANTUM FUEL LOW','HEALTH'];
        check('v4.4.1 '+layout+' Glance '+String(mode)+' warning behavior',
          (nav?suppressed.every(t=>!full.includes(t)):suppressed.every(t=>full.includes(t)))&&
          retained.every(t=>full.includes(t))&&count===(nav?8:11)&&
          (!nav||d.badge==='NAV')&&
          (nav?d.shield.includes('nav')||d.shield.includes('muted'):d.shield.includes('crit'))&&
          d.rings.length===4&&d.rings.every(r=>r.text==='0%'&&(nav?!r.color.includes('--crit'):r.color.includes('--crit')))&&d.same,
          JSON.stringify({...d,full,count}));
        if(nav&&w===1920&&mode==='NAVIGATION'&&process.env.ZG_SCREENSHOTS==='1')
          await b.screenshot('/workspace/sc_telemetry_overlay/verify_v441_nav_no_weapon_shield_warnings.png');
      }

      snap=navFixture();
      await open(layout,'expanded');await sleep(300);
      await ev('(window.__navPanels=[...document.querySelectorAll("#grid .panel")],true)');
      for(const mode of ['SCM','NAVIGATION','SCM',undefined,null,'UNKNOWN','NAV']) {
        if(mode===undefined)delete snap.vehicle.masterMode;else snap.vehicle.masterMode=mode;
        await update441();
        const nav=mode==='NAVIGATION'||mode==='NAV';
        const d=await ev('(()=>{const mc=document.getElementById("masterCaution"),bar=[...document.querySelectorAll("#grid .bar-row")].find(e=>e.querySelector(".bar-top span")?.textContent.startsWith("Total Shields")),hull=[...document.querySelectorAll("#grid .bar-row")].find(e=>e.querySelector(".bar-top span")?.textContent==="Hull Integrity");const ann=[...document.querySelectorAll("#grid .ann")];return {mc:mc.innerText,hidden:mc.hidden,pulse:document.getElementById("cautionPulse").className,bar:bar?.innerText,barCls:bar?.querySelector("b")?.className,hull:hull?.querySelector("b")?.className,wp:ann.filter(e=>["WPN","SHLD"].includes(e.textContent)).map(e=>({cls:e.className,anim:getComputedStyle(e).animationName})),other:ann.filter(e=>["PWR","QTM","MISL"].includes(e.textContent)).map(e=>e.className),weapons:[...document.querySelectorAll("#grid .wpn-row .chip")].map(e=>({cls:e.className,text:e.textContent})),rings:[...document.querySelectorAll("#grid .sh-ring-pill .sh-ring-val")].map(e=>e.getAttribute("fill")),same:window.__navPanels.every(e=>e.isConnected)};})()');
        check('v4.4.1 '+layout+' Expanded '+String(mode)+' warning behavior',
          (nav?!/WEAPONS|SHIELDS/.test(d.mc):/WEAPONS/.test(d.mc)&&/SHIELDS/.test(d.mc))&&
          ['POWER','Q-DRIVE','FUEL','MISSILE WARNING'].every(t=>d.mc.includes(t))&&
          d.barCls===(nav?'muted nav-neutral':'crit')&&d.bar.includes('0%')&&d.hull==='crit'&&
          d.wp.length>0&&d.wp.every(x=>nav?x.cls.includes('nav-neutral')&&x.anim==='none':/major|minor/.test(x.cls))&&
          d.other.length>0&&d.other.every(x=>x.includes('minor'))&&
          d.weapons.length>0&&d.weapons.every(x=>nav?x.cls.includes('nav-neutral')&&x.text==='OFF IN NAV':x.cls.includes('warn')&&x.text==='OFF')&&
          d.rings.length>0&&d.rings.every(c=>nav?!c.includes('--crit'):c.includes('--crit'))&&d.same,
          JSON.stringify(d));
      }

      snap=navFixture();
      snap.vehicle.hull=1;snap.vehicle.annunciators=[{name:'WPN',state:'major'},{name:'SHLD',state:'major-flash'}];
      await open(layout,'expanded');await sleep(250);
      const onlyScm=await ev('({hidden:document.getElementById("masterCaution").hidden,pulse:document.getElementById("cautionPulse").className})');
      snap.vehicle.masterMode='NAVIGATION';await update441();
      const onlyNav=await ev('({hidden:document.getElementById("masterCaution").hidden,pulse:document.getElementById("cautionPulse").className})');
      snap.vehicle.annunciators.push({name:'HIT',state:'major'});await update441();
      const otherNav=await ev('({hidden:document.getElementById("masterCaution").hidden,pulse:document.getElementById("cautionPulse").className,text:document.getElementById("masterCaution").innerText})');
      check('v4.4.1 '+layout+' master caution disappears only when all warnings are suppressed',
        !onlyScm.hidden&&onlyNav.hidden&&onlyNav.pulse!=='crit'&&!otherNav.hidden&&otherNav.text.includes('HIT')&&(!onlyScm.pulse||otherNav.pulse==='crit'),
        JSON.stringify({onlyScm,onlyNav,otherNav}));
    }

    await b.viewport(1920,1080);
    for(const kind of ['turret','salvage','ground','mining']) {
      snap=navFixture();
      if(kind==='turret'){
        const t=fixture('turret');
        t.vehicle={...snap.vehicle,name:t.vehicle.name,className:t.vehicle.className,manufacturer:t.vehicle.manufacturer};
        t.weapons=snap.weapons;
        snap=t;
        snap.actor.crewRole='GUNNER';snap.actor.operatorMode='TURRET';
      }
      if(kind==='salvage')snap.actor.operatorMode='SALVAGE';
      if(kind==='mining')snap.actor.operatorMode='MINING';
      if(kind==='ground'){snap.vehicle.type='GROUND';snap.actor.operatorMode='';}
      snap.vehicle.masterMode='NAVIGATION';
      await open(kind==='mining'?'portrait':'landscape','expanded');
      await sleep(200);
      const inspect='(()=>{const cells=[...document.querySelectorAll("#grid .sh-sec b,#grid .bar-row")];const shields=cells.filter(e=>e.matches(".sh-sec b")||/^(Host Shields|Shield Array|Shields|Total Shields)/.test(e.querySelector(".bar-top span")?.textContent||""));return {n:shields.length,bad:shields.filter(e=>e.matches(".crit,.warn")||e.querySelector(".crit,.warn")).length,weapons:[...document.querySelectorAll("#grid .wpn-row .chip")].map(e=>e.className)};})()';
      const nav=await ev(inspect);
      snap.vehicle.masterMode='SCM';await update441();
      const scm=await ev(inspect);
      check('v4.4.1 '+kind+' Expanded shield and weapon panels neutralize only in NAV',
        nav.n>0&&nav.bad===0&&scm.bad>0&&(kind!=='turret'||(nav.weapons.every(c=>c.includes('nav-neutral'))&&scm.weapons.every(c=>c.includes('warn')))),
        JSON.stringify({nav,scm}));
    }
    await b.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    snap=fixture('anvil');await open('landscape','glance');await sleep(150);
    check('v4.4.1 reduced motion leaves altitude static',await ev('[...document.querySelectorAll("#glanceRoot .gl-altitude,#glanceRoot .gl-altitude *")].every(e=>{const s=getComputedStyle(e);return s.animationName==="none"&&(s.transitionDuration==="0s"||s.transitionDuration==="");})'));

    check('browser integration has no uncaught page errors',b.errors.length===0,b.errors.join(' | '));
  } catch(e) {
    check('browser integration completed',false,e.stack||String(e));
  } finally {
    clearInterval(timer);
    if(b) await b.close();
    for(const c of clients)c.destroy();
    server.closeAllConnections();
    await new Promise(r=>server.close(r));
  }
}

if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  let pass=0,fail=0;
  await runBrowserTests((name,cond,detail)=>{
    if(cond){pass++;console.log('  ok   '+name);}
    else{fail++;console.log('  FAIL '+name+(detail?' :: '+detail:''));}
  });
  console.log('\n'+pass+' passed, '+fail+' failed');
  process.exit(fail?1:0);
}
