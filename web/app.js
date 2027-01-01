(() => {
  const P = new URLSearchParams(location.search);
  const $ = id => document.getElementById(id);

  // Portrait layout detection (1080x1920 side monitor or ?layout=portrait or /portrait)
  function applyOrientation() {
    const forced = P.get('layout');
    const isPortrait = forced === 'portrait' || location.pathname === '/portrait'
      || (forced !== 'landscape' && window.innerHeight > window.innerWidth * 1.05);
    document.body.classList.toggle('portrait', isPortrait);
  }
  applyOrientation();
  window.addEventListener('resize', applyOrientation);

  // Startup Splash
  const splash = $('splash');
  const hideSplash = () => splash.classList.add('hide');
  if (P.get('nosplash') === '1') {
    hideSplash();
  } else {
    splash.addEventListener('click', hideSplash);
    setTimeout(hideSplash, 2200);
  }

  // Persistent Preferences
  let modeOverride = localStorage.getItem('zg_mode') || 'auto';
  let themeOverride = P.get('theme') || localStorage.getItem('zg_theme') || 'auto';
  let hcOn = P.get('hc') === '1' || localStorage.getItem('zg_hc') === '1';
  let pulseOn = localStorage.getItem('zg_pulse') !== '0';
  let viewMode = (P.get('view') === 'expanded' || P.get('view') === 'glance')
    ? P.get('view')
    : (localStorage.getItem('zg_view_v41') || 'glance');
  let bridgeConnected = true;
  let activeScene = P.get('scene') || '';
  let lastSnap = null;
  let currentMode = '';
  let es = null;
  let openMenuPanelId = null;
  let dragPanelId = null;

  // Atmospheric PFD hysteresis state
  let inAtmoState = false;

  // Quantum Travel overlay state
  let qtPeek = false;
  let wasQtTraveling = false;
  let qtArrivalPulseUntil = 0;
  let qtPeakDistKm = 0;

  // Standby rotating screenshot slideshow (5 Zylla Gaming Star Citizen captures)
  const STANDBY_SHOTS = [
    '/standby/01.jpg',
    '/standby/02.jpg',
    '/standby/03.jpg',
    '/standby/04.jpg',
    '/standby/05.jpg'
  ];
  let sbIdx = 0;
  let sbLayerA = true;
  let sbTimer = null;

  function advanceStandbySlide() {
    sbIdx = (sbIdx + 1) % STANDBY_SHOTS.length;
    const nextUrl = STANDBY_SHOTS[sbIdx];
    const elA = $('sbSlideA');
    const elB = $('sbSlideB');
    if (!elA || !elB) return;
    if (sbLayerA) {
      elB.style.backgroundImage = 'url("' + nextUrl + '")';
      elB.classList.add('active');
      elA.classList.remove('active');
    } else {
      elA.style.backgroundImage = 'url("' + nextUrl + '")';
      elA.classList.add('active');
      elB.classList.remove('active');
    }
    sbLayerA = !sbLayerA;
    const dots = $('sbDots');
    if (dots) {
      Array.from(dots.children).forEach((d, i) => d.classList.toggle('on', i === sbIdx));
    }
  }

  function setStandbyTimer(active) {
    if (active && !sbTimer) {
      sbTimer = setInterval(advanceStandbySlide, 10000);
    } else if (!active && sbTimer) {
      clearInterval(sbTimer);
      sbTimer = null;
    }
  }

  $('modeSel').value = modeOverride;
  $('themeSel').value = themeOverride;
  document.body.classList.toggle('hc', hcOn);
  $('hcBtn').classList.toggle('on', hcOn);
  $('pulseToggle').checked = pulseOn;
  let lastSnapReceivedAt = 0;
  let mapSelectedSystem = null;
  let mapSelectedTab = null;

  function prefersReducedMotion() {
    return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  // Remove completed entry animations so later visibility changes cannot replay them.
  document.addEventListener('animationend', e => {
    const el = e.target;
    if (!el || !el.classList) return;
    if (e.animationName === 'zgFadeSlideIn') el.classList.remove('zg-anim-enter');
    if (e.animationName === 'panelIn') el.classList.remove('entering');
  });

  function triggerEnterAnim(el) {
    if (!el || prefersReducedMotion()) return;
    el.classList.remove('zg-anim-enter');
    void el.offsetWidth;
    el.classList.add('zg-anim-enter');
  }

  function openModalEl(el) {
    if (!el) return;
    if (el._closeTimer) { clearTimeout(el._closeTimer); el._closeTimer = null; }
    el.classList.remove('closing');
    el.hidden = false;
  }

  function closeModalEl(el) {
    if (!el || el.hidden) return;
    if (prefersReducedMotion()) {
      el.classList.remove('closing');
      el.hidden = true;
      return;
    }
    el.classList.add('closing');
    if (el._closeTimer) clearTimeout(el._closeTimer);
    el._closeTimer = setTimeout(() => {
      el.classList.remove('closing');
      el.hidden = true;
      el._closeTimer = null;
    }, 150);
  }

  function renderDiagModal(s) {
    const body = $('diagModalBody');
    if (!body) return;
    const snap = s || lastSnap || {};
    const g = snap.game || {};
    const issue = telemetryIssue(snap);
    const statusTxt = !bridgeConnected ? 'DISCONNECTED' : issue ? (issue.indexOf('STALE') === 0 ? 'STALE' : (lastSnapReceivedAt ? (snap.status || 'offline').toUpperCase() : 'WAITING')) : (snap.source === 'demo' ? 'DEMO' : (snap.status || 'offline').toUpperCase());
    const bridgeTxt = bridgeConnected ? 'CONNECTED (SSE)' : 'RECONNECTING…';
    const ageMs = lastSnapReceivedAt ? Math.max(0, Date.now() - lastSnapReceivedAt) : null;
    const ageTxt = ageMs == null ? '—' : (ageMs < 1000 ? (ageMs / 1000).toFixed(1) + 's ago' : Math.round(ageMs / 1000) + 's ago');
    const pktLoss = zgPacketLossText(g.packetLoss);
    const srvTxt = g.serverFps != null ? num(g.serverFps, 1) + ' FPS' + (g.serverHitches ? ' (' + g.serverHitches + ' hitches)' : '') : '—';

    const rows = [
      ['Connection Status', statusTxt + ' · ' + bridgeTxt, (snap.status === 'live' || snap.source === 'demo') && bridgeConnected && !issue ? 'good' : 'warn'],
      ['Passphrase Source', snap.passFrom || 'auto-detecting…', ''],
      ['Client FPS', g.fps != null ? Math.round(g.fps) + ' FPS' : '—', 'accent'],
      ['Frame Time', g.frameMs != null ? num(g.frameMs, 1) + ' ms' : '—', ''],
      ['GPU Time', g.gpuMs != null ? num(g.gpuMs, 1) + ' ms' : '—', ''],
      ['Ping', g.pingMs != null ? Math.round(g.pingMs) + ' ms' : '—', ''],
      ['Packet Loss', pktLoss, ''],
      ['Server FPS', srvTxt, ''],
      ['Shard (Local Only)', g.shard || '—', ''],
      ['App Version', 'v' + (snap.version || '4.3.1'), ''],
      ['Last Update Age', ageTxt, '']
    ];
    zgPatchHTML(body,
      '<div class="diag-grid">' +
        rows.map(r => '<div class="diag-cell"><div class="diag-lbl">' + esc(r[0]) + '</div><div class="diag-val ' + r[2] + '">' + esc(r[1]) + '</div></div>').join('') +
      '</div>' +
      '<div class="diag-note">Passphrase value is never displayed or logged. Shard info is shown locally only and never exposed on /chyron.</div>');
  }

  function renderSessionModal(s) {
    const body = $('sessionModalBody');
    if (!body) return;
    const snap = s || lastSnap || {};
    const a = snap.actor || {};
    const sess = snap.session || {};
    const c = a.contract || null;
    const earn = window.ZG_GLANCE && window.ZG_GLANCE.computeSessionEarnings
      ? window.ZG_GLANCE.computeSessionEarnings(snap)
      : { deltaText: deltaFmt(sess.uecDelta || 0), tone: 'neutral', balanceText: '—', durationText: '—' };

    let contractHtml = '<div class="sess-c-empty">No contract currently tracked</div>';
    if (c && (c.title || c.objective)) {
      const hasProg = c.total != null && c.total > 0;
      const done = c.done || 0;
      const fillW = hasProg ? Math.round(Math.max(0, Math.min(1, done / c.total)) * 100) : 0;
      contractHtml =
        '<div class="sess-c-title">' + esc(c.title || c.objective) + '</div>' +
        (c.objective && c.title ? '<div class="sess-c-sub">' + esc(c.objective) + '</div>' : '') +
        (hasProg
          ? '<div class="sess-c-prog-row"><span>Progress</span><b>' + esc(done + ' / ' + c.total) + '</b></div>' +
            '<div class="gl-salv-prog-track"><div class="gl-salv-prog-fill" style="width:' + fillW + '%"></div></div>'
          : '');
    }

    zgPatchHTML(body,
      '<div class="sess-hero-grid">' +
        '<div class="sess-kpi"><div class="diag-lbl">SINCE APP START/RESET</div><div class="sess-kpi-val">' + esc(earn.durationText) + '</div></div>' +
        '<div class="sess-kpi"><div class="diag-lbl">NET aUEC CHANGE</div><div class="sess-kpi-val ' + earn.tone + '">' + esc(earn.deltaText) + '</div></div>' +
        '<div class="sess-kpi"><div class="diag-lbl">CURRENT BALANCE</div><div class="sess-kpi-val accent">' + esc(earn.balanceText) + '</div></div>' +
        '<div class="sess-kpi"><div class="diag-lbl">DEATHS / INCAPS</div><div class="sess-kpi-val">' + esc((sess.deaths || 0) + 'D · ' + (sess.incaps || 0) + 'I') + '</div></div>' +
      '</div>' +
      '<div class="m-sec">' +
        '<div class="m-sec-t">Tracked Contract Progress</div>' +
        contractHtml +
      '</div>');
  }

  let lastKnownMapActor = null;
  let lastMapKey = '';

  function telemetryIssue(snap) {
    const s = snap || lastSnap;
    if (!bridgeConnected) return 'Disconnected from the local telemetry app · reconnecting';
    if (!s || !lastSnapReceivedAt) return 'Waiting for telemetry';
    if (Date.now() - lastSnapReceivedAt >= 3000) return 'STALE · no new telemetry received';
    if (s.status === 'stale') return 'STALE · ' + (s.message || 'Star Citizen has stopped sending telemetry');
    if (s.source !== 'demo' && s.status !== 'live') return (s.status || 'offline').toUpperCase() + ' · telemetry unavailable';
    return '';
  }

  function renderMapModal(s, force) {
    const body = $('mapModalBody');
    if (!body || !window.ZG_STARMAP) return;
    const snap = s || lastSnap || {};
    let issue = telemetryIssue(snap);
    let actor = snap.actor || null;
    if (actor && Array.isArray(actor.location) && actor.location.length) {
      lastKnownMapActor = { location: actor.location.slice(), locationIds: Array.isArray(actor.locationIds) ? actor.locationIds.slice() : null };
    } else if (issue && lastKnownMapActor) {
      actor = lastKnownMapActor;
    }
    if (!issue && (!actor || !((Array.isArray(actor.location) && actor.location.length) || (Array.isArray(actor.locationIds) && actor.locationIds.some(Boolean))))) {
      issue = 'Location not reported by telemetry';
    }
    const key = JSON.stringify([actor && actor.location, actor && actor.locationIds, mapSelectedSystem, mapSelectedTab, issue]);
    if (!force && key === lastMapKey) return;
    lastMapKey = key;
    const html = window.ZG_STARMAP.renderMapModalBody({ actor: actor }, {
      selectedSystem: mapSelectedSystem,
      mapTab: mapSelectedTab,
      stale: issue ? issue + (actor && actor.location && actor.location.length ? ' · showing last known location' : '') : ''
    });
    const focused = document.activeElement;
    zgPatchHTML(body, html);
    if (focused && body.contains(focused) && document.activeElement !== focused) focused.focus({ preventScroll: true });
  }

  function openDiagModal() {
    renderDiagModal(lastSnap);
    openModalEl($('diagModal'));
  }

  function openSessionModal() {
    renderSessionModal(lastSnap);
    openModalEl($('sessionModal'));
  }

  function openMapModal() {
    mapSelectedSystem = null;
    mapSelectedTab = null;
    renderMapModal(lastSnap, true);
    openModalEl($('mapModal'));
  }

  function refreshOpenInfoModals() {
    if ($('diagModal') && !$('diagModal').hidden) renderDiagModal(lastSnap);
    if ($('mapModal') && !$('mapModal').hidden) renderMapModal(lastSnap);
  }

  function setViewMode(vm) {
    const next = vm === 'expanded' ? 'expanded' : 'glance';
    const changed = next !== viewMode;
    viewMode = next;
    localStorage.setItem('zg_view_v41', viewMode);
    // A direct link can override the initial view. After an explicit choice,
    // remove that override so reloading keeps the view the user selected.
    const current = new URLSearchParams(location.search);
    if (current.has('view')) {
      current.delete('view');
      P.delete('view');
      const qs = current.toString();
      try { history.replaceState(history.state, '', location.pathname + (qs ? '?' + qs : '') + location.hash); } catch (_) {}
    }
    document.documentElement.dataset.view = viewMode;
    document.body.classList.toggle('view-glance', viewMode === 'glance');
    document.body.classList.toggle('view-expanded', viewMode === 'expanded');
    const gb = $('viewGlanceBtn'), eb = $('viewExpandedBtn');
    if (gb) gb.classList.toggle('ctl-accent', viewMode === 'glance');
    if (eb) eb.classList.toggle('ctl-accent', viewMode === 'expanded');
    if (lastSnap) render(lastSnap);
    if (changed) {
      triggerEnterAnim(viewMode === 'glance' ? $('glanceRoot') : $('grid'));
    }
  }
  document.documentElement.dataset.view = viewMode;
  document.body.classList.toggle('view-glance', viewMode === 'glance');
  document.body.classList.toggle('view-expanded', viewMode === 'expanded');
  if ($('viewGlanceBtn')) $('viewGlanceBtn').addEventListener('click', () => setViewMode('glance'));
  ['backToGlanceBtn', 'backToGlanceFooterBtn', 'backToGlanceStandbyBtn', 'backToGlanceQuantumBtn'].forEach(id => {
    if ($(id)) $(id).addEventListener('click', () => setViewMode('glance'));
  });
  if ($('viewExpandedBtn')) $('viewExpandedBtn').addEventListener('click', () => setViewMode('expanded'));
  if ($('mapBtn')) $('mapBtn').addEventListener('click', openMapModal);
  if ($('glanceRoot')) {
    $('glanceRoot').addEventListener('click', e => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'alerts') {
        if (window.ZG_GLANCE && window.ZG_GLANCE.toggleAlertDrawer) window.ZG_GLANCE.toggleAlertDrawer();
        if (lastSnap) render(lastSnap);
        const again = $('glanceRoot').querySelector('[data-act="alerts"]');
        if (again) again.focus();
        return;
      }
      if (act === 'expanded') { setViewMode('expanded'); return; }
      if (act === 'diag') { openDiagModal(); return; }
      if (act === 'session') { openSessionModal(); return; }
      if (act === 'map') { openMapModal(); return; }
    });
  }

  // Populate dynamic OBS URLs based on current host/port
  const baseOrigin = location.origin;
  $('obsTopUrl').textContent = baseOrigin + '/chyron?pos=top';
  $('obsBotUrl').textContent = baseOrigin + '/chyron?pos=bottom';
  $('obsPrevUrl').textContent = baseOrigin + '/chyron?pos=top&autohide=0';

  // Formatting Helpers
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pct = x => (x == null || isNaN(x)) ? '—' : Math.round(Math.max(0, Math.min(1, x)) * 100) + '%';
  const gPct = g => (!g || !g.max) ? null : Math.max(0, Math.min(1, g.cur / g.max));
  const num = (x, d=0) => (x == null || isNaN(x)) ? '—' : Number(x).toLocaleString('en-US', {maximumFractionDigits: d, minimumFractionDigits: d});
  const spdFmt = ms => {
    if (ms == null || isNaN(ms)) return {v: '—', u: 'm/s'};
    if (ms >= 1000000) return {v: (ms / 1000000).toFixed(1), u: 'Mm/s'};
    if (ms >= 10000) return {v: num(ms / 1000, 0), u: 'km/s'};
    return {v: num(ms, ms < 20 ? 1 : 0), u: 'm/s'};
  };
  const distKmFmt = km => {
    if (km == null || isNaN(km)) return '—';
    if (km >= 1000000) return (km / 1000000).toFixed(2) + ' Gm';
    if (km >= 1000) return (km / 1000).toFixed(1) + ' Mm';
    return num(km, 0) + ' km';
  };
  const etaFmt = sec => {
    if (sec == null || isNaN(sec)) return '—';
    const s = Math.max(0, Math.round(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return String(h) + ':' + String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  };
  const deltaFmt = v => {
    if (v == null || isNaN(v)) return '+0 aUEC';
    const n = Math.round(v);
    return (n >= 0 ? '+' : '-') + Math.abs(n).toLocaleString('en-US') + ' aUEC';
  };
  const cardinal = deg => {
    if (deg == null || isNaN(deg)) return '';
    const dirs = ['N','NE','E','SE','S','SW','W','NW'];
    return dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
  };
  const levelCls = x => (x == null || isNaN(x) || x < 0) ? '' : (x < 0.25 ? 'crit' : x < 0.5 ? 'warn' : 'good');
  const hcSym = cls => hcOn ? (cls === 'crit' ? '▲ ' : cls === 'warn' ? '◆ ' : cls === 'good' ? '● ' : '') : '';

  // Manufacturer -> Theme mapping (all 17 palettes)
  function mfgToTheme(mfg, cls) {
    const s = ((mfg || '') + ' ' + (cls || '')).toLowerCase();
    if (s.includes('aegis') || s.includes('aegs')) return 'aegis';
    if (s.includes('anvil') || s.includes('anvl')) return 'anvil';
    if (s.includes('drake') || s.includes('drak')) return 'drake';
    if (s.includes('argo')) return 'argo';
    if (s.includes('roberts space') || s.includes('rsi')) return 'rsi';
    if (s.includes('crusader') || s.includes('crus')) return 'crusader';
    if (s.includes('origin') || s.includes('orig')) return 'origin';
    if (s.includes('mirai') || s.includes('mrai')) return 'mirai';
    if (s.includes('misc')) return 'misc';
    if (s.includes('consolidated outland') || s.includes('cnou')) return 'cnou';
    if (s.includes('tumbril') || s.includes('tmbl')) return 'tumbril';
    if (s.includes('greycat') || s.includes('grin')) return 'greycat';
    if (s.includes('esperia') || s.includes('espr')) return 'esperia';
    if (s.includes('banu')) return 'banu';
    if (s.includes('aopoa') || s.includes('xnaa')) return 'aopoa';
    if (s.includes('gatac') || s.includes('gama')) return 'gatac';
    return 'generic';
  }

  // Resilient Context-Aware Auto Mode Resolution (including TURRET & Ground)
  // v4.0.4: universal ground vehicle & hoverbike matcher (shared with chyron via common.js)
  const GROUND_RE = ZG_GROUND_RE;
  function resolveMode(s) {
    if (modeOverride !== 'auto') return modeOverride;
    const m = zgResolveContext(s).mode;
    if (m === 'EVA' || m === 'STANDBY') return 'ON_FOOT';
    return m;
  }

  // Atmospheric flight detector with clean hysteresis, driven ONLY by the
  // reported atmospheric density (kg/m³). Altitude is not atmospheric density:
  // there is no universal atmosphere ceiling, so altitude is never used here.
  let atmoKey = null;
  function isAtmospheric(v) {
    if (!v) { inAtmoState = false; atmoKey = null; return false; }
    const key = (v.className || '') + '|' + (v.name || '');
    if (key !== atmoKey) { inAtmoState = false; atmoKey = key; } // reset regime on context change
    const dens = v.atmoDensity;
    if (dens == null || isNaN(dens)) return inAtmoState; // density not reported: hold, never guess from altitude
    if (!inAtmoState) {
      if (dens > 0.002) inAtmoState = true;
    } else if (dens <= 0.0005) {
      inAtmoState = false;
    }
    return inAtmoState;
  }

  function applyTheme(mode, v, a) {
    let th = themeOverride;
    if (th === 'auto') {
      if (mode === 'ON_FOOT') {
        th = 'generic';
      } else if (v && (v.manufacturer || v.className || v.name)) {
        th = mfgToTheme(v.manufacturer, v.className || v.name);
      } else {
        // v4.0.4: fall back to the seat identity (e.g. TMBL_Cyclone_SCItem_Seat_Driver_...)
        const sid = seatIdentityFor(a);
        th = sid ? (sid.theme !== 'generic' ? sid.theme : mfgToTheme(sid.manufacturer, sid.manufacturerCode + ' ' + sid.model)) : 'generic';
      }
    }
    if (document.documentElement.getAttribute('data-theme') !== th) {
      document.documentElement.setAttribute('data-theme', th);
    }
  }

  // ---------- UI Component Helpers ----------
  const shieldBar = (label, v) => {
    if (!zgIsNav(v)) return bar(label, v.shieldLevel);
    const ratio = v.shieldLevel;
    const cls = levelCls(ratio);
    if (cls !== 'warn' && cls !== 'crit') return bar(label, ratio);
    const w = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
    return '<div class="bar-row nav-shield-bar" title="Off in NAV">'
      + '<div class="bar-top"><span>' + esc(label) + ' · Off in NAV</span><b class="muted nav-neutral">' + esc(pct(ratio)) + '</b></div>'
      + '<div class="bar-track"><div class="bar-fill muted nav-neutral-fill" style="width:' + w + '%"></div></div>'
      + '</div>';
  };

  const kv = (k, v, cls='') =>
    '<div class="kv"><div class="kv-k">' + esc(k) + '</div><div class="kv-v ' + cls + '">' + esc(v) + '</div></div>';

  const bar = (label, ratio, rightTxt) => {
    const cls = levelCls(ratio);
    const w = ratio == null ? 0 : Math.round(Math.max(0, Math.min(1, ratio)) * 100);
    return '<div class="bar-row">'
      + '<div class="bar-top"><span>' + esc(label) + '</span><b class="' + cls + '">' + hcSym(cls) + esc(rightTxt ?? pct(ratio)) + '</b></div>'
      + '<div class="bar-track"><div class="bar-fill ' + cls + '" style="width:' + w + '%"></div></div>'
      + '</div>';
  };

  // Regime label from reported density / altitude only (never a fixed ceiling).
  function flightRegime(v) {
    if (!v) return '—';
    if (v.atmoDensity != null && !isNaN(v.atmoDensity)) return v.atmoDensity > 0.002 ? 'ATMOSPHERIC' : (v.altitude != null ? 'NEAR BODY · LOW DENSITY' : 'LOW DENSITY / VACUUM');
    if (v.altitude != null) return 'NEAR BODY';
    return '—';
  }

  // Deployment state: keep all four reported states; absent = not reported.
  const deployLabel = (name, st) => {
    if (st == null || st === '' || st === 'UNSPECIFIED') return name + ' —';
    switch (st) {
      case 'DEPLOYED': return name + ' DN';
      case 'RETRACTED': return name + ' UP';
      case 'DEPLOYING': return name + ' DEPLOYING';
      case 'RETRACTING': return name + ' RETRACTING';
      default: return name + ' UNKNOWN';
    }
  };
  const doorInfo = v => window.ZG_GLANCE.stateIconInfo('doors', v || {});
  const expandedState = (kind, v) => window.ZG_GLANCE.stateIconInfo(kind, v || {}).status;

  // Compass Heading Tape — continuously scrolling scale; the fixed center caret/bug
  // always sits exactly on the live heading (v4.0.1 fix: no snapping to 15° ticks).
  function headingTape(hdg) {
    const valid = hdg != null && !isNaN(hdg);
    const norm = valid ? ((hdg % 360) + 360) % 360 : 0;
    const SPAN = 120; // degrees visible across the tape
    const lblFor = d => {
      d = ((d % 360) + 360) % 360;
      return ({0:'N',45:'NE',90:'E',135:'SE',180:'S',225:'SW',270:'W',315:'NW'})[d] || String(d).padStart(3, '0');
    };
    let marks = '';
    if (valid) {
      const first = Math.floor((norm - SPAN / 2) / 5) * 5;
      for (let d = first; d <= norm + SPAN / 2 + 5; d += 5) {
        let diff = d - norm;
        const left = 50 + (diff / SPAN) * 100;
        if (left < -4 || left > 104) continue;
        const dd = ((d % 360) + 360) % 360;
        const major = dd % 15 === 0;
        marks += '<i class="hdg-tick' + (major ? ' major' : '') + '" style="left:' + left.toFixed(3) + '%"></i>';
        if (major) marks += '<span class="hdg-lbl" style="left:' + left.toFixed(3) + '%">' + lblFor(dd) + '</span>';
      }
    }
    const htxt = valid ? String(Math.round(norm) % 360).padStart(3, '0') : '—';
    return '<div class="hdg-tape-box">'
      + '<div class="hdg-top"><span class="big-lbl">HSI COMPASS HEADING</span><div style="display:flex;align-items:baseline;gap:6px"><span class="hdg-deg">' + (valid ? htxt + '°' : '—') + '</span><span class="hdg-card">' + (valid ? cardinal(norm) : '') + '</span></div></div>'
      + '<div class="hdg-tape"><div class="hdg-scale">' + marks + '</div>'
      +   '<div class="hdg-caret"></div><div class="hdg-bug">' + htxt + '</div>'
      + '</div>'
      + '</div>';
  }

  // Real-World Aviation Glass-Cockpit Atmospheric PFD (100% Real SC 5.0 Telemetry, Zero Fake Pitch/Roll)
  function atmosphericPFD(s) {
    const v = s.vehicle || {};
    const a = s.actor || {};
    const env = a.environment || {};
    const vit = a.vitals || {};
    const ffb = s.forceFeedback || {};
    const ifcs = v.ifcs || {};

    const spd = (v.speed != null && !isNaN(v.speed)) ? v.speed : null;
    const alt = (v.altitude != null && !isNaN(v.altitude)) ? v.altitude : null;
    const agl = v.radarAlt;
    const vsi = (v.vsi != null && !isNaN(v.vsi)) ? v.vsi : null;
    const sp = spdFmt(v.speed);

    // Airspeed vertical tape ticks (numeric speed in matching unit: m/s or km/s)
    const spdInKm = spd != null && spd >= 10000;
    const spdNum = spd == null ? null : (spdInKm ? spd / 1000 : spd);
    const spdUnitLbl = spdInKm ? 'SPEED (km/s)' : 'SPEED (m/s)';
    const spdStep = spdNum == null ? 20 : (spdNum > 400 ? 100 : (spdNum > 120 ? 50 : 20));
    const spdBase = spdNum == null ? 0 : Math.round(spdNum / spdStep) * spdStep;
    const spdTicks = spdNum == null ? '' : [2, 1, 0, -1, -2].map(i => {
      const val = Math.max(0, spdBase + i * spdStep);
      return '<div class="pfd-tick-row ' + (i === 0 ? 'major' : '') + '"><span>' + num(val, 0) + '</span></div>';
    }).join('');

    // Altitude ASL vertical tape ticks (5 steps around current altitude)
    const altStep = alt > 15000 ? 1000 : (alt > 3000 ? 500 : 100);
    const altBase = Math.round(alt / altStep) * altStep;
    const altTicks = alt == null ? '' : [2, 1, 0, -1, -2].map(i => {
      const val = Math.max(0, altBase + i * altStep);
      return '<div class="pfd-tick-row ' + (i === 0 ? 'major' : '') + '"><span>' + (val >= 10000 ? (val / 1000).toFixed(1) + 'k' : num(val, 0)) + '</span></div>';
    }).join('');

    // VSI bar math (+/- 40 m/s scale)
    const vsiClamped = vsi == null ? 0 : Math.max(-40, Math.min(40, vsi));
    const vsiPct = Math.abs(vsiClamped) / 40 * 44; // up to 44% of height from center
    const vsiTop = vsiClamped >= 0 ? (50 - vsiPct) : 50;
    const vsiCls = vsi < -25 ? 'fast-down' : (vsi < -8 ? 'down' : '');

    // AGL warning class when airborne
    const aglCls = (v.landed !== true && agl != null) ? (agl < 60 ? 'crit' : agl < 250 ? 'warn' : '') : '';
    const stallActive = ffb.stickShaker != null && ffb.stickShaker > 0.05;

    const tile = (lbl, state) => '<div class="pfd-tile ' + state + '">' + esc(lbl) + '</div>';

    return '<div class="pfd-wrap">'
      + '<div class="pfd-top-row">'
      + '  <span class="pfd-mode-tag">ATMO FLIGHT PFD</span>'
      + '  <div class="pfd-gbox"><span>G-LOAD</span><b>' + num(v.g, 1) + 'G</b><span>PK ' + num(v.gPeak, 1) + 'G</span></div>'
      + '</div>'
      + headingTape(v.heading)
      + '<div class="pfd-core">'
      // Left Column: Vertical Airspeed Tape + Boost
      + '  <div class="pfd-tape-col">'
      + '    <div class="pfd-tape-hdr">' + spdUnitLbl + '</div>'
      + '    <div class="pfd-tape spd">'
      +        spdTicks
      + '      <div class="pfd-ptr"><div class="pfd-ptr-val">' + esc(sp.v) + '</div><div class="pfd-ptr-unit">' + esc(sp.u) + '</div></div>'
      + '    </div>'
      + '    <div class="pfd-subbox ' + (v.boostCritical ? 'crit' : v.boostEngaged ? 'warn' : '') + '">'
      + '      <div class="k">BOOST</div><div class="v">' + pct(v.boostReserve) + '</div>'
      + '    </div>'
      + '  </div>'
      // Center Column: Stall Alert + Real Atmo Strip + Aircraft Config Tiles
      + '  <div class="pfd-center">'
      +      (stallActive ? '<div class="pfd-stall">▲ STICK SHAKER ' + Math.round(ffb.stickShaker * 100) + '%</div>' : '')
      + '    <div class="pfd-atmo-grid">'
      + '      <div class="pfd-kv"><div class="k">Atmo Density</div><div class="v accent">' + (v.atmoDensity != null ? num(v.atmoDensity, 2) + ' kg/m³' : '—') + '</div></div>'
      + '      <div class="pfd-kv"><div class="k">Ext Pressure</div><div class="v">' + (vit.pressure != null ? num(vit.pressure, 2) + ' atm' : '—') + '</div></div>'
      + '      <div class="pfd-kv"><div class="k">Gravity</div><div class="v">' + (vit.gravity != null ? num(vit.gravity, 2) + ' G' : '—') + '</div></div>'
      + '      <div class="pfd-kv"><div class="k">Ext Temp</div><div class="v ' + (env.extTempC != null && (env.extTempC < -30 || env.extTempC > 55) ? 'warn' : '') + '">' + (env.extTempC != null ? num(env.extTempC, 1) + ' °C' : '—') + '</div></div>'
      + '    </div>'
      + '    <div class="pfd-cfg-grid">'
      +        tile(deployLabel('GEAR', v.gear), v.gear === 'DEPLOYED' ? 'on' : '')
      +        tile(deployLabel('VTOL', v.vtol), v.vtol === 'DEPLOYED' ? 'on' : '')
      +        tile(v.landed == null ? 'LANDED —' : (v.landed ? 'LANDED' : 'AIRBORNE'), v.landed === true ? 'on' : '')
      +        tile(v.transformation ? 'CFG ' + (expandedState('transformation', v) === 'Unknown' ? 'UNKNOWN' : v.transformation === 'STANDARD' ? 'STD' : String(v.transformation).slice(0, 4)) : 'CFG —', '')
      +        tile(!v.ifcs ? 'NVG —' : (ifcs.lightAmp ? 'NVG ON' : 'NVG OFF'), ifcs.lightAmp ? 'on' : '')
      +        tile(!(ifcs.windComp) ? 'WIND —' : (ifcs.windComp.act ? 'WIND CMP' : 'WIND OFF'), ifcs.windComp && ifcs.windComp.act ? 'on' : '')
      + '    </div>'
      +      ifcsChips(v.ifcs, v.coupled)
      + '  </div>'
      // Right Column: Vertical Altitude Tape + VSI + AGL Radar Alt
      + '  <div class="pfd-tape-col">'
      + '    <div class="pfd-tape-hdr pfd-alt-hdr">ALT ASL · VSI</div>'
      + '    <div class="pfd-alt-wrap">'
      + '      <div class="pfd-tape alt">'
      +          altTicks
      + '        <div class="pfd-ptr"><div class="pfd-ptr-val">' + (alt == null ? '—' : num(alt, 0)) + '</div><div class="pfd-ptr-unit">M ASL</div></div>'
      + '      </div>'
      + '      <div class="pfd-vsi" title="Vertical Speed Indicator (m/s)">'
      + '        <span>+40</span>'
      + '        <div class="pfd-vsi-zero"></div>'
      + '        <div class="pfd-vsi-bar ' + vsiCls + '" style="top:' + vsiTop.toFixed(1) + '%;height:' + Math.max(2, vsiPct).toFixed(1) + '%"></div>'
      + '        <span>-40</span>'
      + '      </div>'
      + '    </div>'
      + '    <div class="pfd-subbox pfd-radar-box ' + aglCls + '">'
      + '      <div class="pfd-radar-cell"><div class="k pfd-radar-label">RADAR AGL</div><div class="v">' + (agl != null ? num(agl, 0) + ' m' : '—') + '</div></div>'
      + '      <div class="pfd-radar-cell"><div class="k pfd-radar-label" title="Vertical speed in m/s">VSI</div><div class="v pfd-vsi-val">' + zgVsiText(vsi, 1) + '</div></div>'
      + '    </div>'
      + '  </div>'
      + '</div>'
      + '</div>';
  }

  // Original Geometric Top-Down SVG Ship Wireframes (Zero Ripped CIG Assets)
  function shipWireframeSVG(v) {
    const s = ((v && (v.className + ' ' + v.name + ' ' + v.type)) || '').toUpperCase();
    if ((v && v.type === 'GROUND') || GROUND_RE.test(s)) {
      return '<g stroke="var(--accent)" stroke-width="1.6" fill="var(--accent-dim)" opacity=".92">'
        + '<rect x="64" y="48" width="32" height="64" rx="5"/>'
        + '<rect x="57" y="53" width="6" height="14" rx="2"/><rect x="97" y="53" width="6" height="14" rx="2"/>'
        + '<rect x="57" y="73" width="6" height="14" rx="2"/><rect x="97" y="73" width="6" height="14" rx="2"/>'
        + '<rect x="57" y="93" width="6" height="14" rx="2"/><rect x="97" y="93" width="6" height="14" rx="2"/>'
        + '<polygon points="71,56 89,56 85,68 75,68"/>'
        + '<line x1="80" y1="68" x2="80" y2="104" stroke-dasharray="3 3" opacity=".6"/>'
        + '</g>';
    }
    if (/(LIBERATOR|CARRACK|HERCULES|C2|M2|A2|POLARIS|HAMMERHEAD|IDRIS|PERSEUS|CATERPILLAR)/.test(s)) {
      return '<g stroke="var(--accent)" stroke-width="1.6" fill="var(--accent-dim)" opacity=".92">'
        + '<polygon points="80,36 96,52 104,76 100,114 88,120 72,120 60,114 56,76 64,52"/>'
        + '<polygon points="69,56 91,56 93,98 67,98" fill="none" stroke-dasharray="3 2" opacity=".7"/>'
        + '<line x1="80" y1="42" x2="80" y2="116" opacity=".55"/>'
        + '<rect x="64" y="114" width="9" height="8"/><rect x="87" y="114" width="9" height="8"/>'
        + '</g>';
    }
    if (/(SABRE|HORNET|GLADIUS|ARROW|HAWK|F8|TALON|BUCCANEER|AVENGER|BLADE|FURY|SCORPIUS|SANTOK)/.test(s)) {
      return '<g stroke="var(--accent)" stroke-width="1.6" fill="var(--accent-dim)" opacity=".92">'
        + '<polygon points="80,34 86,58 116,92 112,102 88,92 86,118 80,112 74,118 72,92 48,102 44,92 74,58"/>'
        + '<ellipse cx="80" cy="64" rx="4" ry="9" fill="var(--accent-dim)"/>'
        + '<line x1="80" y1="40" x2="80" y2="110" opacity=".45"/>'
        + '</g>';
    }
    if (/(MOLE|PROSPECTOR|VULTURE|RECLAIMER|RAFT|SRV|FORTUNE|GOLEM)/.test(s)) {
      return '<g stroke="var(--accent)" stroke-width="1.6" fill="var(--accent-dim)" opacity=".92">'
        + '<polygon points="66,42 74,42 74,66 86,66 86,42 94,42 98,66 104,76 100,114 60,114 56,76 62,66"/>'
        + '<rect x="69" y="72" width="22" height="28" rx="2" fill="none" opacity=".7"/>'
        + '<line x1="60" y1="90" x2="100" y2="90" opacity=".5"/>'
        + '</g>';
    }
    if (/(REDEEMER|CUTLASS|CORSAIR|SPIRIT|ZEUS|FREELANCER|VANGUARD|VALKYRIE|C1|A1|E1|CONSTELLATION|400I|600I|MERCURY)/.test(s)) {
      return '<g stroke="var(--accent)" stroke-width="1.6" fill="var(--accent-dim)" opacity=".92">'
        + '<polygon points="80,36 90,56 114,84 114,96 92,92 94,116 85,118 80,106 75,118 66,116 68,92 46,96 46,84 70,56"/>'
        + '<polygon points="75,58 85,58 83,74 77,74" fill="var(--accent-dim)"/>'
        + '<line x1="80" y1="40" x2="80" y2="106" opacity=".5"/>'
        + '</g>';
    }
    return '<g stroke="var(--accent)" stroke-width="1.6" fill="var(--accent-dim)" opacity=".92">'
      + '<polygon points="80,36 92,64 110,94 90,94 88,116 72,116 70,94 50,94 68,64"/>'
      + '<line x1="80" y1="40" x2="80" y2="112" opacity=".5"/>'
      + '</g>';
  }

  function shieldColor(val) {
    if (val == null || isNaN(val) || val < 0) return 'rgba(148,163,184,.22)';
    if (val <= 0.01) return 'rgba(242,72,72,.35)';
    if (val < 0.25) return 'var(--crit)';
    if (val < 0.50) return 'var(--warn)';
    return 'var(--accent)';
  }

  function shieldSVG(faces, level, v) {
    if (window.ZG_VEHICLES && typeof window.ZG_VEHICLES.renderConditionSVG === 'function') {
      const res = window.ZG_VEHICLES.renderConditionSVG({
        vehicle: v,
        faces: faces,
        level: level,
        isGround: false,
        compact: false
      });
      const noteTxt = res.matched
        ? 'ILLUSTRATIVE OUTLINE · NOT COMPONENT DAMAGE'
        : 'GENERIC SCHEMATIC · NOT AN EXACT CLASS OUTLINE';
      return '<div class="shield-svg-box shield-svg-ring">' + res.html
        + '<div class="wf-note" style="font-size:9px;letter-spacing:.08em;opacity:.55;text-align:center">' + noteTxt + '</div></div>';
    }
    return '<div class="shield-svg-box"><svg viewBox="0 0 160 160">' + shipWireframeSVG(v) + '</svg></div>';
  }

  function shieldSectorReadouts(faces, level, v) {
    const f = Array.isArray(faces) ? faces : [];
    const cell = (lbl, val) => {
      const ok = val != null && !isNaN(val) && val >= 0;
      let cls = ok ? levelCls(val) : '';
      if (zgIsNav(v) && (cls === 'crit' || cls === 'warn')) cls = 'muted nav-neutral';
      return '<div class="sh-sec"><span>' + lbl + '</span><b class="' + cls + '">' + (ok ? pct(val) : '—') + '</b></div>';
    };
    if (f.length >= 4) {
      return '<div class="shield-sectors">'
        + cell('FRONT', f[0]) + cell('AFT', f[1])
        + cell('PORT', f[2]) + cell('STBD', f[3])
        + '</div>';
    }
    if (f.length === 2) {
      return '<div class="shield-sectors">' + cell('FRONT', f[0]) + cell('AFT', f[1]) + '</div>';
    }
    if (f.length === 1) return '<div class="shield-sectors">' + cell('BUBBLE', f[0]) + cell('TOTAL', level) + '</div>';
    if (level != null) return '<div class="shield-sectors">' + cell('TOTAL', level) + '</div>';
    return '<div class="shield-sectors">' + cell('SHIELDS', null) + '<div class="sh-sec"><span>STATUS</span><b>NOT REPORTED</b></div></div>';
  }

  // Ground vehicles: ship-only subsystems that are not fitted are shown greyed as N/A.
  // QTM never exists on ground vehicles; open-cab buggies (base Cyclone, ROC, PTV, STV, bikes)
  // also lack Gravity generators and Life Support; unarmed variants lack Weapons.
  const OPEN_CAB_RE = /(CYCLONE|ROC(?!K)|\bPTV\b|\bSTV\b|MULE|\bNOX\b|DRAGONFLY|HOVERQUAD|RANGER|X1)/i;
  // Only mark weapons N/A for explicitly unarmed utility buggies; armed hoverbikes (Pulse, Nox, Dragonfly, X1) stay NOT REPORTED when silent.
  const UNARMED_GROUND_RE = /(\bPTV\b|\bSTV\b|MULE|HOVERQUAD|RANGER|\bCSV\b)/i;
  // Model heuristics may only mark a subsystem N/A when the game reports nothing
  // genuine for it. Reported weapons / quantum / power states always win.
  function reportedAnn(v, k) {
    const a = ((v && v.annunciators) || []).find(x => x.name === k);
    return Boolean(a && a.state && a.state !== 'off' && a.state !== 'unknown');
  }
  function groundNA(v, snap) {
    const na = new Set();
    if (!v) return na;
    const name = ((v.name || '') + ' ' + (v.className || '')).toUpperCase();
    const t = (v.type || '').toUpperCase();
    const ground = t === 'GROUND' || t === 'GRAVLEV' || (!t && GROUND_RE.test(name));
    if (!ground) return na;
    const w = (snap && snap.weapons) || {};
    const weaponsReported = (Array.isArray(w.weapons) && w.weapons.length > 0) || reportedAnn(v, 'WPN')
      || Boolean(v.power && v.power['Weapons'] === true);
    if (!v.quantum && !reportedAnn(v, 'QDRV') && v.qtFuel == null) { na.add('QDRV'); na.add('QUANTUM'); }
    if (OPEN_CAB_RE.test(name)) {
      if (!(v.power && v.power['Gravity'] === true)) na.add('GRAVITY');
      if (!(v.power && v.power['Life Support'] === true)) na.add('LIFE SUPPORT');
    }
    if (UNARMED_GROUND_RE.test(name) && !weaponsReported) { na.add('WPN'); na.add('MISL'); na.add('WEAPONS'); }
    return na;
  }
  function isOpenCabGround(v) {
    if (!v) return false;
    const name = ((v.name || '') + ' ' + (v.className || '')).toUpperCase();
    const ground = ((v.type || '').toUpperCase() === 'GROUND') || GROUND_RE.test(name);
    return ground && OPEN_CAB_RE.test(name);
  }

  function annGrid(anns, v, snap) {
    const na = groundNA(v, snap);
    const order = ['PWR','WPN','THR','SHLD','PROX','QDRV','RADR','MISL','COOL','HIT'];
    const map = {};
    (anns || []).forEach(a => { map[a.name] = a.state; });
    return '<div class="ann-grid">' + order.map(k => {
      // Missing annunciator message or UNSPECIFIED state = not reported, never OFF.
      const reported = map[k] && map[k] !== 'unknown' ? map[k] : 'nr';
      const st = (na.has(k) && reported === 'nr') || (na.has(k) && reported === 'off') ? 'na' : reported;
      const lbl = k === 'QDRV' ? 'QTM' : k;
      if (zgNavSuppressedAnn(v, { name: k, state: st })) {
        return '<div class="ann nav-neutral" title="Off in NAV" aria-label="' + esc(lbl) + ': Off in NAV">' + lbl + '</div>';
      }
      return '<div class="ann ' + esc(st) + '">' + lbl + '</div>';
    }).join('') + '</div>';
  }

  function navWeaponOff(v, x) {
    return zgIsNav(v) && !x.ready && !x.powered;
  }
  function powerGrid(pwr, v, snap) {
    if (!pwr) return '<div class="ct-empty">Power bus not reported</div>';
    const na = groundNA(v, snap);
    return '<div class="pwr-grid">' + Object.entries(pwr).map(([k, on]) =>
      '<div class="pwr ' + (na.has(k.toUpperCase()) && on !== true ? 'na' : (on ? 'on' : 'off')) + '"' + (na.has(k.toUpperCase()) && on !== true ? ' title="Not fitted on this vehicle (inferred from model)"' : '') + '><span>' + esc(k) + '</span>' + (na.has(k.toUpperCase()) && on !== true ? '<span class="pna">N/A</span>' : '<span class="pdot"></span>') + '</div>'
    ).join('') + '</div>';
  }

  function ifcsChips(ifcs, coupled) {
    const items = [];
    const add = (lbl, av) => {
      if (!av) return;
      items.push('<span class="chip ' + (av.act ? 'on' : (av.en ? '' : 'warn')) + '">' + lbl + '</span>');
    };
    if (ifcs) {
      add('CPLD', ifcs.coupled);
      add('GSAF', ifcs.gSafe);
      add('ESP', ifcs.esp);
      add('CRUISE', ifcs.cruise);
      add('SPDLIM', ifcs.speedLimiter);
      add('PROX', ifcs.proxAssist);
      add('GRAV', ifcs.gravityComp);
      add('WIND', ifcs.windComp);
      add('CMD', ifcs.commandBehaviour);
      add('CORE', ifcs.core);
      if (ifcs.lightAmp) items.push('<span class="chip on">NVG</span>');
    } else if (coupled != null) {
      items.push('<span class="chip ' + (coupled ? 'on' : 'warn') + '">' + (coupled ? 'CPLD' : 'DECOUPLED') + '</span>');
    }
    return '<div class="chips">' + items.join('') + '</div>';
  }

  // Tracked Contract Body (with Live Countdown Timer when endsAtMs is set)
  function contractBody(a) {
    const c = a && a.contract;
    if (!c || !c.title) {
      return '<div class="ct-empty">No contract currently tracked in mobiGlas.</div>';
    }
    const prog = c.total > 0 ? (c.done + ' / ' + c.total + ' objectives') : 'TRACKED';
    const ratio = c.total > 0 ? (c.done / c.total) : null;
    let timerHtml = '';
    if (c.endsAtMs) {
      const remSec = Math.max(0, Math.floor((c.endsAtMs - Date.now()) / 1000));
      const tCls = remSec < 120 ? 'crit' : remSec < 300 ? 'warn' : '';
      timerHtml = '<span class="ct-timer ' + tCls + '">T-' + etaFmt(remSec) + '</span>';
    }
    return '<div class="contract-hero">'
      + '<div class="ct-top">'
      + '<div><div class="ct-title">' + esc(c.title) + '</div>'
      + (c.giver ? '<div class="ct-giver">' + esc(c.giver) + '</div>' : '')
      + '</div>'
      + '<div style="display:flex;align-items:center;gap:6px">' + timerHtml + '<span class="ct-prog">' + esc(prog) + '</span></div>'
      + '</div>'
      + (c.objective ? '<div class="ct-obj">' + esc(c.objective) + '</div>' : '')
      + (ratio != null ? bar('Visible Objectives', ratio, Math.round(ratio * 100) + '%') : '')
      + '</div>';
  }

  // Armistice is a zone flag only: outside an armistice zone says nothing about
  // whether weapons are legal there. Unknown when location was not reported.
  function armisticeLabel(a) {
    if (!a || a.armistice == null) return 'Unknown';
    return a.armistice ? 'Armistice zone' : 'Outside armistice';
  }

  // Drop consecutive duplicate breadcrumb segments (e.g. microTech › microTech)
  function dedupLoc(L) {
    const out = [];
    (L || []).forEach(x => {
      const t = String(x || '').trim();
      if (!t) return;
      if (out.length && out[out.length - 1].toLowerCase() === t.toLowerCase()) return;
      out.push(t);
    });
    return out;
  }

  function locationBody(a) {
    const L = (a && a.location) || [];
    const env = (a && a.environment) || {};
    const cur = L.length ? L[L.length - 1] : 'Unknown location';
    const LC = dedupLoc(L);
    const path = LC.length > 1 ? LC.slice(0, -1).join(' › ') : (LC.length ? LC[0] : '—');
    return '<div class="kv-grid">'
      + kv('Current Location', cur, 'accent sm')
      + kv('Region / Hierarchy', path, 'sm')
      + kv('Jurisdiction', (a && a.jurisdiction) || 'None reported', 'sm')
      + kv('Zone Status', armisticeLabel(a), a && a.armistice === true ? 'good sm' : 'sm')
      + kv('Ext Temp', env.extTempC != null ? num(env.extTempC, 1) + ' °C' : '—', 'sm')
      + kv('Atmosphere', env.breathable == null ? '—' : (env.breathable ? 'BREATHABLE' : 'UNBREATHABLE'), env.breathable === false ? 'warn sm' : (env.breathable === true ? 'good sm' : 'sm'))
      + '</div>';
  }

  // ---------- Modular Panel Registry Per Mode ----------
  const MODE_PANELS = {
    SPACESHIP: [
      {
        id: 'flight',
        title: 'Flight, Heading & Altitude',
        sub: s => isAtmospheric(s.vehicle) ? 'ATMO PFD' : ((s.vehicle && s.vehicle.masterMode) || 'ORBITAL'),
        span: 'c6',
        render: s => {
          const v = s.vehicle || {};
          if (isAtmospheric(v)) return atmosphericPFD(s);
          const sp = spdFmt(v.speed);
          return headingTape(v.heading)
            + '<div class="big-readout">'
            + '<div><div class="big-lbl">Velocity</div><div style="display:flex;align-items:baseline;gap:6px"><span class="big-num">' + esc(sp.v) + '</span><span class="big-unit">' + esc(sp.u) + '</span></div></div>'
            + '<div style="text-align:right"><div class="big-lbl">G-Load / Peak</div><div class="kv-v accent">' + num(v.g, 1) + 'G <span style="font-size:13px;color:var(--muted)">(' + num(v.gPeak, 1) + 'G)</span></div></div>'
            + '</div>'
            + '<div class="kv-grid g3">'
            + kv('Flight Regime', flightRegime(v), 'accent sm')
            + kv('Radar Alt (AGL)', v.radarAlt != null ? num(v.radarAlt, 0) + ' m' : '—')
            + kv('Climb (VSI)', v.vsi != null ? zgVsiText(v.vsi, 1) + ' m/s' : '—')
            + '</div>'
            + bar('Afterburner Boost', v.boostReserve, (v.boostEngaged ? 'ENGAGED · ' : '') + pct(v.boostReserve))
            + ifcsChips(v.ifcs, v.coupled);
        }
      },
      {
        id: 'shields', title: 'Shields & Hull Integrity', sub: s => {
          const f = s.vehicle && Array.isArray(s.vehicle.shieldFaces) ? s.vehicle.shieldFaces : [];
          if (f.length >= 4) return '4-SECTOR ARRAY';
          if (f.length === 2) return '2-SECTOR ARRAY';
          if (f.length === 1) return 'BUBBLE SHIELD';
          return 'DEFENSE';
        }, span: 'c6',
        render: s => {
          const v = s.vehicle || {};
          const f = Array.isArray(v.shieldFaces) ? v.shieldFaces : [];
          const layoutNote = (f.length === 0 && v.shieldLevel != null)
            ? '<div class="shield-layout-note">LAYOUT NOT REPORTED</div>'
            : (f.length === 0 && v.shieldLevel == null ? '<div class="shield-layout-note">SHIELDS NOT REPORTED</div>' : '');
          return '<div class="shield-layout shield-layout-ring">'
            + shieldSVG(v.shieldFaces, v.shieldLevel, v)
            + '<div class="shield-bars-col">'
            + '<div class="shield-bar-lg">' + shieldBar('Total Shields', v) + '</div>'
            + '<div class="shield-bar-lg">' + bar('Hull Integrity', v.hull) + '</div>'
            + layoutNote
            + '</div></div>';
        }
      },
      {
        id: 'contract', title: 'Tracked Contract & Objectives', sub: s => (s.actor && s.actor.contract && s.actor.contract.giver) || 'MOBIGLAS', span: 'c6',
        render: s => contractBody(s.actor)
      },
      {
        id: 'annunciators', title: 'Annunciators & Countermeasures', sub: () => '2×5 CAUTION MATRIX', span: 'c6',
        render: s => {
          const v = s.vehicle || {};
          const w = s.weapons || {};
          const cm = w.countermeasures || {};
          const wList = (w.weapons || []).slice(0, 4).map(x =>
            '<div class="wpn-row ' + (x.group ? 'grp' : '') + '"><span>' + esc(x.name) + '</span><span class="chip ' + (x.ready ? 'on' : navWeaponOff(v, x) ? 'nav-neutral' : 'warn') + '" style="padding:1px 6px;font-size:10px">' + (x.ready ? 'RDY' : (x.powered ? 'CHRG' : navWeaponOff(v, x) ? 'OFF IN NAV' : 'OFF')) + '</span></div>'
          ).join('');
          return annGrid(v.annunciators, v, s)
            + '<div class="kv-grid g3">'
            + kv('Weapon Preset', w.preset || '—', 'sm')
            + kv('Decoy Flares', cm.DECOY != null ? String(cm.DECOY) : '—', 'accent')
            + kv('Noise Field', cm.NOISE != null ? String(cm.NOISE) : '—', 'accent')
            + '</div>'
            + (wList ? '<div class="wpn-list">' + wList + '</div>' : '');
        }
      },
      {
        id: 'propulsion', title: 'Fuel, Gear & Power Bus', sub: () => '9 SUBSYSTEMS', span: 'c6',
        render: s => {
          const v = s.vehicle || {};
          const q = v.quantum || {};
          return '<div class="kv-grid">'
            + '<div>' + bar('Hydrogen Fuel (H2)', v.h2) + '</div>'
            + '<div>' + bar('Quantum Fuel (QT)', v.qtFuel) + '</div>'
            + '</div>'
            + '<div class="chips">'
            + '<span class="chip ' + (v.gear === 'DEPLOYED' ? 'on' : '') + '">GEAR: ' + esc(expandedState('gear', v)) + '</span>'
            + (v.vtol ? '<span class="chip ' + (v.vtol === 'DEPLOYED' ? 'on' : '') + '">VTOL: ' + esc(expandedState('vtol', v)) + '</span>' : '')
            + (v.transformation ? '<span class="chip ' + '' + '">CONFIG: ' + esc(expandedState('transformation', v)) + '</span>' : '')
            + '<span class="chip ' + (v.lights === true ? 'on' : '') + '">LIGHTS: ' + (v.lights == null ? '—' : (v.lights === true ? 'ON' : v.lights === false ? 'OFF' : 'UNKNOWN')) + '</span>'
            + '<span class="chip ' + (v.doors && v.doors.open === 'OPENED' ? 'warn' : '') + '">DOORS: ' + esc(doorInfo(v).doorStatus) + '</span><span class="chip">LOCK: ' + esc(doorInfo(v).lockStatus) + '</span>'
            + '<span class="chip ' + (q.state && q.state !== 'IDLE' && q.state !== 'OFF' ? 'on' : '') + '">QT: ' + esc(expandedState('quantum', v)) + '</span>'
            + '</div>'
            + powerGrid(v.power, v, s);
        }
      },
      {
        id: 'location', title: 'Navigation & Sector', sub: s => (s.actor && s.actor.jurisdiction) || 'STARMAP', span: 'c6',
        render: s => locationBody(s.actor)
      }
    ],

    TURRET: [
      {
        id: 'turret_fire', title: 'Turret Weapons & Fire Control', sub: s => (s.actor && s.actor.seat) || 'GUNNER STATION', span: 'c6',
        render: s => {
          const w = s.weapons || {};
          const ws = w.settings || {};
          const tr = s.turret || {};
          const gf = (s.forceFeedback && s.forceFeedback.gunfire) || 0;
          const gfPct = Math.round(Math.max(0, Math.min(1, gf)) * 100);
          const wList = (w.weapons || []).map(x =>
            '<div class="wpn-row ' + (x.group ? 'grp' : '') + '"><span>' + esc(x.name) + '</span><span class="chip ' + (x.ready ? 'on' : navWeaponOff(s.vehicle, x) ? 'nav-neutral' : 'warn') + '" style="padding:1px 7px;font-size:10px">' + (x.ready ? 'RDY' : (x.powered ? 'CHRG' : navWeaponOff(s.vehicle, x) ? 'OFF IN NAV' : 'OFF')) + '</span></div>'
          ).join('');
          return '<div class="turret-head-row">'
            + '<div><div class="big-lbl">ACTIVE TURRET PRESET</div><div class="turret-preset">' + esc(w.preset || 'MANNED TURRET') + '</div></div>'
            + '<span class="nvg-pill ' + (tr.lightAmp ? 'on' : '') + '">TURRET NVG: ' + (tr.lightAmp ? 'ON' : 'OFF') + '</span>'
            + '</div>'
            + '<div class="gunfire-box">'
            + '  <div class="gf-top"><span>GUNFIRE RECOIL ACTIVITY</span><b>' + (gfPct > 5 ? 'FIRING · ' + gfPct + '%' : 'STANDBY') + '</b></div>'
            + '  <div class="gf-track"><div class="gf-fill" style="width:' + gfPct + '%"></div></div>'
            + '</div>'
            + '<div class="chips" style="margin-bottom:8px">'
            + '<span class="chip ' + (ws.gimbalsLocked ? 'warn' : 'on') + '">' + (ws.gimbalsLocked ? 'GIMBALS LOCKED' : 'GIMBALS FREE') + '</span>'
            + '<span class="chip ' + (ws.staggeredFire ? 'on' : '') + '">' + (ws.staggeredFire ? 'STAGGERED FIRE' : 'SALVO FIRE') + '</span>'
            + '<span class="chip ' + (ws.useLagPips ? 'on' : '') + '">' + (ws.useLagPips ? 'LAG PIPS' : 'LEAD PIPS') + '</span>'
            + '<span class="chip ' + (ws.useSinglePips ? 'on' : '') + '">SINGLE PIP</span>'
            + '<span class="chip ' + (ws.precisionLines ? 'on' : '') + '">PRECISION LINES</span>'
            + '<span class="chip ' + (ws.magnifiedUi ? 'on' : '') + '">MAGNIFIED UI</span>'
            + '</div>'
            + (wList ? '<div class="wpn-list">' + wList + '</div>' : '<div class="ct-empty">No individual turret weapons reported</div>');
        }
      },
      {
        id: 'turret_defense', title: 'Host Ship Defense & Alerts', sub: s => (s.vehicle && s.vehicle.name) || 'HOST SHIP', span: 'c6',
        render: s => {
          const v = s.vehicle || {};
          const cm = (s.weapons && s.weapons.countermeasures) || {};
          return '<div class="shield-layout">'
            + shieldSVG(v.shieldFaces, v.shieldLevel, v)
            + '<div style="display:flex;flex-direction:column;gap:8px">'
            + shieldSectorReadouts(v.shieldFaces, v.shieldLevel, v)
            + shieldBar('Host Shields', v)
            + bar('Host Hull', v.hull)
            + '</div></div>'
            + annGrid(v.annunciators, v, s)
            + '<div class="kv-grid">'
            + kv('Host Decoys', cm.DECOY != null ? String(cm.DECOY) : '—', 'accent')
            + kv('Host Noise', cm.NOISE != null ? String(cm.NOISE) : '—', 'accent')
            + '</div>';
        }
      },
      {
        id: 'contract', title: 'Tracked Contract & Objectives', sub: s => (s.actor && s.actor.contract && s.actor.contract.giver) || 'MOBIGLAS', span: 'c6',
        render: s => contractBody(s.actor)
      },
      {
        id: 'location', title: 'Sector & Host Navigation', sub: s => (s.vehicle && s.vehicle.masterMode) || 'NAV', span: 'c6',
        render: s => {
          const v = s.vehicle || {};
          const sp = spdFmt(v.speed);
          return '<div class="kv-grid g3" style="margin-bottom:8px">'
            + kv('Host Speed', sp.v + ' ' + sp.u, 'accent')
            + kv('Heading', v.heading != null ? String(Math.round(v.heading)).padStart(3, '0') + '° ' + cardinal(v.heading) : '—')
            + kv('G-Load', v.g != null ? num(v.g, 1) + 'G' : '—')
            + '</div>'
            + locationBody(s.actor);
        }
      }
    ],

    GROUND: [
      {
        id: 'ground_drive', title: 'Power & Ground Drive', sub: s => (s.vehicle && s.vehicle.type) || 'GROUND', span: 'c6',
        render: s => {
          const v = s.vehicle || {};
          const kmh = v.speed != null ? v.speed * 3.6 : null;
          return headingTape(v.heading)
            + '<div class="big-readout">'
            + '<div><div class="big-lbl">Ground Speed</div><div style="display:flex;align-items:baseline;gap:6px"><span class="big-num">' + num(kmh, 0) + '</span><span class="big-unit">km/h</span></div></div>'
            + '<div style="text-align:right"><div class="big-lbl">Raw Velocity</div><div class="kv-v accent">' + num(v.speed, 1) + ' m/s</div></div>'
            + '</div>'
            + bar('Drive Fuel (H2)', v.h2)
            + bar('Boost Reserve', v.boostReserve)
            + '<div class="chips">'
            + '<span class="chip ' + (v.lights === true ? 'on' : '') + '">HEADLIGHTS: ' + (v.lights == null ? '—' : (v.lights ? 'ON' : 'OFF')) + '</span>'
            + (isOpenCabGround(v)
            ? '<span class="chip ' + (v.doors && v.doors.open === 'OPENED' ? 'warn' : '') + '">TAILGATE: ' + esc(doorInfo(v).doorStatus) + '</span><span class="chip">LOCK: ' + esc(doorInfo(v).lockStatus) + '</span><span class="chip">CAB: OPEN</span>'
            : '<span class="chip ' + (v.doors && v.doors.open === 'OPENED' ? 'warn' : '') + '">HATCH: ' + esc(doorInfo(v).doorStatus + ' / LOCK: ' + doorInfo(v).lockStatus) + '</span>')
            + '</div>';
        }
      },
      {
        id: 'ground_shields', title: 'Chassis Armor, Shields & Power', sub: () => 'SYSTEMS', span: 'c6',
        render: s => {
          const v = s.vehicle || {};
          return '<div class="shield-layout">'
            + shieldSVG(v.shieldFaces, v.shieldLevel, v)
            + '<div style="display:flex;flex-direction:column;gap:8px">'
            + shieldSectorReadouts(v.shieldFaces, v.shieldLevel, v)
            + shieldBar('Shield Array', v)
            + bar('Hull / Armor', v.hull)
            + '</div></div>'
            + annGrid(v.annunciators, v, s)
            + powerGrid(v.power, v, s);
        }
      },
      {
        id: 'ground_env', title: 'Environment & Atmospheric Conditions', sub: () => 'SURFACE', span: 'c6',
        render: s => groundEnvBody(s)
      },
      {
        id: 'ground_vitals', title: 'Driver Vitals', sub: () => 'BIOMETRICS', span: 'c6',
        render: s => driverVitalsBody(s)
      },
      {
        id: 'contract', title: 'Tracked Contract & Objectives', sub: () => 'MOBIGLAS', span: 'c6',
        render: s => contractBody(s.actor)
      },
      {
        id: 'location', title: 'Surface Sector & Law', sub: () => 'SURFACE', span: 'c6',
        render: s => locationBody(s.actor)
      }
    ],

    MINING: [
      {
        id: 'mining_flight', title: 'Hover Stability & Heading', sub: () => 'MINING MODE', span: 'c6',
        render: s => {
          const v = s.vehicle || {};
          const sp = spdFmt(v.speed);
          return headingTape(v.heading)
            + '<div class="kv-grid g3">'
            + kv('Speed', sp.v + ' ' + sp.u, 'accent')
            + kv('Radar Alt', v.radarAlt != null ? num(v.radarAlt, 1) + ' m' : '—')
            + kv('VSI', v.vsi != null ? zgVsiText(v.vsi, 2) + ' m/s' : '—')
            + '</div>'
            + bar('Hydrogen Fuel', v.h2)
            + ifcsChips(v.ifcs, v.coupled);
        }
      },
      {
        id: 'mining_shields', title: 'Shields, Hull & Caution', sub: () => 'PROTECTION', span: 'c6',
        render: s => {
          const v = s.vehicle || {};
          return '<div class="shield-layout">'
            + shieldSVG(v.shieldFaces, v.shieldLevel, v)
            + '<div style="display:flex;flex-direction:column;gap:8px">'
            + shieldSectorReadouts(v.shieldFaces, v.shieldLevel, v)
            + shieldBar('Shields', v)
            + bar('Hull', v.hull)
            + '</div></div>'
            + annGrid(v.annunciators, v, s);
        }
      },
      {
        id: 'contract', title: 'Tracked Contract & Objectives', sub: () => 'MOBIGLAS', span: 'c6',
        render: s => contractBody(s.actor)
      },
      {
        id: 'mining_power', title: 'Power Bus & Sector', sub: () => '9 SUBSYSTEMS', span: 'c6',
        render: s => powerGrid(s.vehicle && s.vehicle.power, s.vehicle, s) + locationBody(s.actor)
      }
    ],

    SALVAGE: [
      {
        id: 'salvage_flight', title: 'Station-Keeping & Ship Speed', sub: () => 'SALVAGE MODE', span: 'c6',
        render: s => {
          const v = s.vehicle || {};
          const sp = spdFmt(v.speed);
          const earn = window.ZG_GLANCE && window.ZG_GLANCE.computeSessionEarnings ? window.ZG_GLANCE.computeSessionEarnings(s) : { deltaText: '—', tone: '' };
          return headingTape(v.heading)
            + '<div class="kv-grid g3">'
            + kv('Ship Speed', sp.v + ' ' + sp.u, 'accent')
            + (zgShowWebDelta(s) ? kv('Net aUEC Change', earn.deltaText, earn.tone === 'good' ? 'good sm' : earn.tone === 'crit' ? 'crit sm' : 'sm') : '')
            + kv('Doors', doorInfo(v).doorStatus, v.doors && (v.doors.open === 'OPENED' || v.doors.open === 'OPEN') ? 'warn sm' : 'sm')
            + kv('Door Lock', doorInfo(v).lockStatus, 'sm')
            + kv('Since App Start/Reset', earn.durationText || '—', 'sm')
            + '</div>'
            + bar('Hydrogen Fuel', v.h2)
            + bar('Quantum Fuel', v.qtFuel)
            + ifcsChips(v.ifcs, v.coupled);
        }
      },
      {
        id: 'salvage_shields', title: 'Debris Shields & Hull', sub: () => 'PROTECTION', span: 'c6',
        render: s => {
          const v = s.vehicle || {};
          return '<div class="shield-layout">'
            + shieldSVG(v.shieldFaces, v.shieldLevel, v)
            + '<div style="display:flex;flex-direction:column;gap:8px">'
            + shieldSectorReadouts(v.shieldFaces, v.shieldLevel, v)
            + shieldBar('Shields', v)
            + bar('Hull', v.hull)
            + '</div></div>'
            + annGrid(v.annunciators, v, s);
        }
      },
      {
        id: 'contract', title: 'Tracked Contract & Objectives', sub: () => 'MOBIGLAS', span: 'c6',
        render: s => contractBody(s.actor)
      },
      {
        id: 'salvage_power', title: 'Power Bus & Sector', sub: () => '9 SUBSYSTEMS', span: 'c6',
        render: s => powerGrid(s.vehicle && s.vehicle.power, s.vehicle, s) + locationBody(s.actor)
      }
    ],

    ON_FOOT: [
      {
        id: 'hazards', title: 'Suit Hazard & Medical Callouts', sub: s => (s.actor && s.actor.locomotion === 'EVA') ? 'EVA' : 'EXO-SUIT', span: 'c12',
        render: s => {
          const a = s.actor || {};
          const env = a.environment || {};
          const vit = a.vitals || {};
          const cards = [];
          if (env.breathable === false) {
            cards.push('<div class="haz-card crit"><div class="haz-icon">O₂</div><div><div class="haz-t">UNBREATHABLE ATMOSPHERE</div><div class="haz-s">Keep helmet sealed · Monitor suit O₂ saturation</div></div></div>');
          }
          if (env.extTempC != null && (env.extTempC < -20 || env.extTempC > 50)) {
            const cold = env.extTempC < -20;
            cards.push('<div class="haz-card ' + (Math.abs(env.extTempC) > 80 ? 'crit' : '') + '"><div class="haz-icon">°C</div><div><div class="haz-t">' + (cold ? 'EXTREME COLD' : 'EXTREME HEAT') + ' · ' + num(env.extTempC, 1) + '°C</div><div class="haz-s">Thermal exposure hazard — check undersuit rating</div></div></div>');
          }
          if (env.radiation != null && env.radiation > 0.15) {
            cards.push('<div class="haz-card ' + (env.radiation > 0.6 ? 'crit' : '') + '"><div class="haz-icon">☢</div><div><div class="haz-t">ELEVATED RADIATION · ' + num(env.radiation, 2) + '</div><div class="haz-s">Ambient radiation detected in local sector</div></div></div>');
          }
          if (vit.intoxication && vit.intoxication > 0) {
            const lvls = ['', 'MILD INTOXICATION (BDL 1)', 'INTOXICATED (BDL 2)', 'OVERDOSE CRITICAL (BDL 3)'];
            cards.push('<div class="haz-card ' + (vit.intoxication >= 2 ? 'crit' : '') + '"><div class="haz-icon">+</div><div><div class="haz-t">' + (lvls[vit.intoxication] || 'BDL ' + vit.intoxication) + '</div><div class="haz-s">Medpen / drug blood level elevated — detox pen advised</div></div></div>');
          }
          if (!cards.length) {
            // Only claim nominal when ALL supporting hazard sensors (breathable, temp, rads, BDL) were reported.
            const haveBreath = Boolean(a.environment) && env.breathable != null;
            const haveTemp = Boolean(a.environment) && env.extTempC != null;
            const haveRad = Boolean(a.environment) && env.radiation != null;
            const haveVit = Boolean(a.vitals) && vit.intoxication != null;
            if (haveBreath && haveTemp && haveRad && haveVit && env.breathable === true) {
              cards.push('<div class="haz-card good"><div class="haz-icon">✓</div><div><div class="haz-t">NO HAZARDS REPORTED</div><div class="haz-s">Breathable · BDL 0 · Temp ' + num(env.extTempC, 1) + '°C · Rads ' + num(env.radiation, 2) + ' (app caution thresholds)</div></div></div>');
            } else {
              const missing = [];
              if (!haveBreath) missing.push('atmosphere');
              if (!haveTemp) missing.push('temperature');
              if (!haveRad) missing.push('radiation');
              if (!haveVit) missing.push('BDL');
              cards.push('<div class="haz-card"><div class="haz-icon">—</div><div><div class="haz-t">PARTIAL / UNREPORTED HAZARD SENSORS</div><div class="haz-s">Not reported: ' + missing.join(', ') + ' (app caution thresholds)</div></div></div>');
            }
          }
          return '<div class="hazard-strip">' + cards.join('') + '</div>';
        }
      },
      {
        id: 'vitals', title: 'Suit Biometrics & Vitals', sub: () => 'APP THRESHOLD · BIOMETRICS', span: 'c6',
        render: s => {
          const vit = (s.actor && s.actor.vitals) || {};
          const hp = gPct(vit.health);
          const sil = (window.ZG_VEHICLES && typeof window.ZG_VEHICLES.renderMobiAnatomySVG === 'function')
            ? window.ZG_VEHICLES.renderMobiAnatomySVG(hp, false)
            : '';
          const tiles = (typeof zgRenderVitalsTiles === 'function')
            ? zgRenderVitalsTiles(vit, { compact: true })
            : '';
          return '<div class="exp-bio-wrap">'
            + '<div class="exp-bio-sil">' + sil + '</div>'
            + '<div class="exp-bio-tiles">' + tiles + '</div>'
            + '</div>'
            + '<div class="exp-bio-sust">'
            + bar('Nutrition (Hunger)', gPct(vit.hunger))
            + bar('Hydration (Thirst)', gPct(vit.thirst))
            + '</div>'
            + '<div class="kv-grid g2" style="margin-top:6px">'
            + kv('Gravity', vit.gravity != null ? num(vit.gravity, 2) + ' G' : '—', 'sm')
            + kv('Pressure', vit.pressure != null ? num(vit.pressure, 2) + ' atm' : '—', 'sm')
            + '</div>';
        }
      },
      {
        id: 'contract', title: 'Tracked Contract & Objectives', sub: () => 'MOBIGLAS', span: 'c6',
        render: s => contractBody(s.actor)
      },
      {
        id: 'location', title: 'Location & Environment', sub: () => 'SUIT NAV', span: 'c12',
        render: s => locationBody(s.actor)
      }
    ]
  };


  // ---------- v4.0.4 Ground Vehicle: Environment, Driver Vitals & Seat-Only Summary ----------
  function groundSeatOnly(s) {
    const v = s && s.vehicle;
    return !(v && (v.name || v.className || v.type));
  }
  function pressureHPa(p) {
    if (p == null || isNaN(p)) return '—';
    // SC 5.0 sends pressure in atm (1.00 = 1013 hPa)
    return String(Math.round(p * 1013.25)) + ' hPa'; // API unit is always atmospheres
  }
  function atmosphereLabel(a) {
    const env = (a && a.environment) || {};
    const vit = (a && a.vitals) || {};
    const L = (a && a.location) || [];
    if (env.breathable === true) return { t: 'BREATHABLE', c: 'good' };
    if (env.breathable == null) return { t: '—', c: '' };
    // Vacuum only from an actual near-zero reported pressure, never from place names.
    if (vit.pressure != null && vit.pressure < 0.01) return { t: 'UNBREATHABLE · VACUUM (est.)', c: 'warn' };
    return { t: 'UNBREATHABLE', c: 'warn' };
  }
  function groundEnvBody(s) {
    const a = s.actor || {};
    const env = a.environment || {};
    const vit = a.vitals || {};
    const atmo = atmosphereLabel(a);
    const rad = env.radiation;
    return '<div class="kv-grid g3">'
      + kv('Atmosphere', atmo.t, (atmo.c ? atmo.c + ' ' : '') + 'sm')
      + kv('External Temp', env.extTempC != null ? num(env.extTempC, 1) + ' °C' : '—', (env.extTempC != null && (env.extTempC < -20 || env.extTempC > 50) ? 'warn ' : 'accent ') + 'sm')
      + kv('Radiation Rate', rad != null ? num(rad, 2) : '—', (rad != null && rad > 0.15 ? 'warn ' : '') + 'sm')
      + kv('Gravity', vit.gravity != null ? num(vit.gravity, 2) + ' G' : '—', 'sm')
      + kv('Pressure', pressureHPa(vit.pressure), 'sm')
      + kv('Jurisdiction', a.jurisdiction || 'None reported', 'sm')
      + '</div>';
  }
  function driverVitalsBody(s) {
    const vit = (s.actor && s.actor.vitals) || {};
    return bar('Health', gPct(vit.health))
      + bar('Blood Oxygen (O₂)', gPct(vit.oxygen))
      + bar('Nutrition (Hunger)', gPct(vit.hunger))
      + bar('Hydration (Thirst)', gPct(vit.thirst))
      + '<div class="kv-grid g3">'
      + kv('Body Temp', vit.tempC != null ? num(vit.tempC, 1) + ' °C' : '—')
      + kv('Heart Rate', vit.heartRate ? num(vit.heartRate, 0) + ' bpm' : '—', 'accent')
      + kv('Blood Drug Level', vit.intoxication == null ? '—' : 'BDL ' + vit.intoxication, vit.intoxication ? 'warn sm' : (vit.intoxication === 0 ? 'good sm' : 'sm'))
      + '</div>';
  }
  function seatSummaryBody(s) {
    const a = s.actor || {};
    const ctx = zgResolveContext(s);
    const sid = seatIdentityFor(a);
    const role = seatLabel(a) || (a.crewRole ? zgRoleLabel(a.crewRole) : '') || '—';
    const veh = sid ? sid.fullName : (ctx.mode === 'SEATED' ? 'Seated · vehicle not reported' : (ctx.ground ? 'Ground Vehicle' : 'Vehicle not reported'));
    return '<div class="kv-grid">'
      + kv('Vehicle', veh, 'accent sm')
      + kv('Manufacturer', sid ? sid.manufacturerFull : '—', 'sm')
      + kv('Seat', role, 'sm')
      + kv('Crew Role', a.crewRole ? zgRoleLabel(a.crewRole) : '—', 'sm')
      + kv('Operator Mode', a.operatorMode || '—', 'sm')
      + kv('Status', ctx.seated ? 'SEATED' : (a.locomotion || '—'), 'good sm')
      + '</div>'
      + '<div class="ct-empty" style="margin-top:8px">Star Citizen 5.0 sent no vehicle telemetry for this seat · vehicle instruments unavailable · vitals &amp; environment shown live.</div>';
  }
  const GROUND_SEAT_PANELS = [
    { id: 'ground_seat', title: 'Vehicle Seat Active', sub: s => { const sid = seatIdentityFor(s.actor); return sid ? sid.manufacturer.toUpperCase() : 'GROUND'; }, span: 'c6', render: seatSummaryBody },
    { id: 'ground_env', title: 'Environment & Atmospheric Conditions', sub: () => 'SURFACE', span: 'c6', render: groundEnvBody },
    { id: 'ground_vitals', title: 'Driver Vitals', sub: () => 'BIOMETRICS', span: 'c6', render: driverVitalsBody },
    { id: 'location', title: 'Location, Jurisdiction & Law', sub: () => 'NAV', span: 'c6', render: s => locationBody(s.actor) },
    { id: 'contract', title: 'Tracked Contract & Objectives', sub: () => 'MOBIGLAS', span: 'c12', render: s => contractBody(s.actor) }
  ];
  const SEATED_CREW_PANELS = [
    { id: 'crew_seat', title: 'Crew Seat Active', sub: s => { const sid = seatIdentityFor(s.actor); return sid ? sid.manufacturer.toUpperCase() : 'CREW'; }, span: 'c6', render: seatSummaryBody },
    { id: 'crew_env', title: 'Environment', sub: () => 'CABIN', span: 'c6', render: groundEnvBody },
    { id: 'crew_vitals', title: 'Crew Vitals', sub: () => 'BIOMETRICS', span: 'c6', render: driverVitalsBody },
    { id: 'location', title: 'Location, Jurisdiction & Law', sub: () => 'NAV', span: 'c6', render: s => locationBody(s.actor) },
    { id: 'contract', title: 'Tracked Contract & Objectives', sub: () => 'MOBIGLAS', span: 'c12', render: s => contractBody(s.actor) }
  ];
  function panelsFor(mode, snap) {
    if (mode === 'SEATED') return SEATED_CREW_PANELS;
    if ((mode === 'GROUND' || mode === 'MINING' || mode === 'SALVAGE') && snap && groundSeatOnly(snap)) return GROUND_SEAT_PANELS;
    return MODE_PANELS[mode] || MODE_PANELS.ON_FOOT;
  }

  // ---------- Modular Layout Persistence ----------
  function layoutStorageKey(mode) { return 'zg_layout_v4_' + mode + ((mode === 'GROUND' || mode === 'MINING' || mode === 'SALVAGE' || mode === 'SEATED') && lastSnap && groundSeatOnly(lastSnap) ? '_seat' : ''); }

  function getModeLayout(mode) {
    const defs = panelsFor(mode, (typeof snap !== 'undefined' && snap) || lastSnap);
    const allIds = defs.map(d => d.id);
    try {
      const saved = JSON.parse(localStorage.getItem(layoutStorageKey(mode)) || 'null');
      if (saved && Array.isArray(saved.order)) {
        const order = saved.order.filter(id => allIds.includes(id));
        allIds.forEach(id => { if (!order.includes(id)) order.push(id); });
        const hidden = Array.isArray(saved.hidden) ? saved.hidden.filter(id => allIds.includes(id)) : [];
        return { order, hidden };
      }
    } catch (_) {}
    return { order: allIds, hidden: [] };
  }

  function saveModeLayout(mode, layout) {
    localStorage.setItem(layoutStorageKey(mode), JSON.stringify(layout));
  }

  function hidePanel(mode, id) {
    const lay = getModeLayout(mode);
    if (!lay.hidden.includes(id)) lay.hidden.push(id);
    saveModeLayout(mode, lay);
    openMenuPanelId = null;
    rebuildGrid(mode, lastSnap, false);
    renderAddPopover(mode);
  }

  function togglePanelVisibility(mode, id) {
    const lay = getModeLayout(mode);
    const idx = lay.hidden.indexOf(id);
    if (idx >= 0) lay.hidden.splice(idx, 1);
    else lay.hidden.push(id);
    saveModeLayout(mode, lay);
    rebuildGrid(mode, lastSnap, false);
    renderAddPopover(mode);
  }

  function movePanel(mode, id, delta) {
    const lay = getModeLayout(mode);
    const visible = lay.order.filter(x => !lay.hidden.includes(x));
    const vi = visible.indexOf(id);
    const targetVi = vi + delta;
    if (vi < 0 || targetVi < 0 || targetVi >= visible.length) return;
    const otherId = visible[targetVi];
    const i1 = lay.order.indexOf(id);
    const i2 = lay.order.indexOf(otherId);
    [lay.order[i1], lay.order[i2]] = [lay.order[i2], lay.order[i1]];
    saveModeLayout(mode, lay);
    openMenuPanelId = null;
    rebuildGrid(mode, lastSnap, false);
  }

  function reorderPanelDrop(mode, srcId, dstId) {
    if (!srcId || !dstId || srcId === dstId) return;
    const lay = getModeLayout(mode);
    const si = lay.order.indexOf(srcId);
    const di = lay.order.indexOf(dstId);
    if (si < 0 || di < 0) return;
    lay.order.splice(si, 1);
    lay.order.splice(di, 0, srcId);
    saveModeLayout(mode, lay);
    rebuildGrid(mode, lastSnap, false);
  }

  function resetModeLayout(mode) {
    localStorage.removeItem(layoutStorageKey(mode));
    rebuildGrid(mode, lastSnap, true);
    renderAddPopover(mode);
  }

  function renderAddPopover(mode) {
    const defs = panelsFor(mode, (typeof snap !== 'undefined' && snap) || lastSnap);
    const lay = getModeLayout(mode);
    const popLabels = { SPACESHIP: 'SHIP', TURRET: 'TURRET', MINING: 'MINING', SALVAGE: 'SALVAGE', GROUND: 'GROUND', ON_FOOT: 'SUIT' };
    $('popModeName').textContent = popLabels[mode] || mode;
    $('addElList').innerHTML = defs.map(d => {
      const isHidden = lay.hidden.includes(d.id);
      return '<div class="pop-item ' + (isHidden ? 'hidden' : 'active') + '" data-pid="' + d.id + '">'
        + '<span class="pi-name">' + esc(d.title) + '</span>'
        + '<span class="pi-st">' + (isHidden ? '+ ADD' : 'ACTIVE') + '</span>'
        + '</div>';
    }).join('');
    $('addElList').querySelectorAll('.pop-item').forEach(el => {
      el.addEventListener('click', () => togglePanelVisibility(mode, el.dataset.pid));
    });
  }

  function rebuildGrid(mode, snap, animate) {
    const grid = $('grid');
    const defs = panelsFor(mode, (typeof snap !== 'undefined' && snap) || lastSnap);
    const defMap = Object.fromEntries(defs.map(d => [d.id, d]));
    const lay = getModeLayout(mode);
    const visibleIds = lay.order.filter(id => !lay.hidden.includes(id) && defMap[id]);

    grid.innerHTML = '';
    visibleIds.forEach(id => {
      const d = defMap[id];
      const sec = document.createElement('section');
      sec.className = 'panel ' + d.span + (animate && !prefersReducedMotion() ? ' entering' : '');
      sec.dataset.pid = id;
      sec.draggable = true;
      sec.innerHTML = ''
        + '<div class="p-head">'
        + '  <div class="p-head-l"><span class="drag-grip" title="Drag to reorder">⋮⋮</span><div class="p-title">' + esc(d.title) + '</div></div>'
        + '  <div class="p-head-r">'
        + '    <div class="p-sub" data-sub></div>'
        + '    <div class="p-menu-wrap">'
        + '      <button class="p-dots" title="Panel options">⋯</button>'
        + '      <div class="p-dropdown" hidden>'
        + '        <button class="p-dd-btn" data-act="up"><span>Move Earlier</span><span>↑</span></button>'
        + '        <button class="p-dd-btn" data-act="down"><span>Move Later</span><span>↓</span></button>'
        + '        <button class="p-dd-btn danger" data-act="remove"><span>Remove</span><span>×</span></button>'
        + '      </div>'
        + '    </div>'
        + '  </div>'
        + '</div>'
        + '<div class="p-body" data-body></div>';

      const dots = sec.querySelector('.p-dots');
      const dd = sec.querySelector('.p-dropdown');
      dots.addEventListener('click', e => {
        e.stopPropagation();
        const wasOpen = !dd.hidden;
        closeAllPanelMenus();
        if (!wasOpen) {
          dd.hidden = false;
          dots.classList.add('open');
          openMenuPanelId = id;
        }
      });
      dd.querySelector('[data-act="up"]').addEventListener('click', e => { e.stopPropagation(); movePanel(mode, id, -1); });
      dd.querySelector('[data-act="down"]').addEventListener('click', e => { e.stopPropagation(); movePanel(mode, id, 1); });
      dd.querySelector('[data-act="remove"]').addEventListener('click', e => { e.stopPropagation(); hidePanel(mode, id); });

      sec.addEventListener('dragstart', e => {
        dragPanelId = id;
        sec.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', id);
      });
      sec.addEventListener('dragend', () => {
        dragPanelId = null;
        sec.classList.remove('dragging');
        grid.querySelectorAll('.drag-over').forEach(x => x.classList.remove('drag-over'));
      });
      sec.addEventListener('dragover', e => {
        if (!dragPanelId || dragPanelId === id) return;
        e.preventDefault();
        sec.classList.add('drag-over');
      });
      sec.addEventListener('dragleave', () => sec.classList.remove('drag-over'));
      sec.addEventListener('drop', e => {
        e.preventDefault();
        sec.classList.remove('drag-over');
        if (dragPanelId && dragPanelId !== id) reorderPanelDrop(mode, dragPanelId, id);
      });

      grid.appendChild(sec);
    });

    if (snap) patchGridBodies(mode, snap);
  }

  function patchGridBodies(mode, snap) {
    const defs = panelsFor(mode, (typeof snap !== 'undefined' && snap) || lastSnap);
    const defMap = Object.fromEntries(defs.map(d => [d.id, d]));
    document.querySelectorAll('#grid > .panel').forEach(sec => {
      const d = defMap[sec.dataset.pid];
      if (!d) return;
      const subEl = sec.querySelector('[data-sub]');
      const bodyEl = sec.querySelector('[data-body]');
      if (subEl) { const subTxt = String((d.sub ? d.sub(snap) : '') ?? ''); if (subEl.textContent !== subTxt) subEl.textContent = subTxt; }
      if (bodyEl) zgPatchHTML(bodyEl, d.render(snap));
    });
  }

  function closeAllPanelMenus() {
    openMenuPanelId = null;
    document.querySelectorAll('.p-dropdown').forEach(d => { d.hidden = true; });
    document.querySelectorAll('.p-dots.open').forEach(b => b.classList.remove('open'));
  }

  // ---------- Visual-Only Master Caution & Warning Banner (Zero Audio) ----------
  function updateMasterCaution(s) {
    const el = $('masterCaution');
    const v = s.vehicle;
    const ffb = s.forceFeedback;
    const anns = ((v && v.annunciators) || []).filter(a => !zgNavSuppressedAnn(v, a));
    const stall = Boolean(ffb && ffb.stickShaker > 0.05);
    const majors = anns.filter(a => a.state === 'major' || a.state === 'major-flash');
    const minors = anns.filter(a => a.state === 'minor' || a.state === 'minor-flash');

    if (!stall && !majors.length && !minors.length) {
      el.hidden = true;
      return;
    }
    // Neutral labels: report the game's annunciator, not an inferred cause.
    const labelMap = {
      MISL: 'MISSILE WARNING', HIT: 'HIT', PROX: 'PROXIMITY',
      SHLD: 'SHIELDS', COOL: 'COOLING', PWR: 'POWER',
      THR: 'THRUSTERS', WPN: 'WEAPONS', QDRV: 'Q-DRIVE', RADR: 'RADAR'
    };
    const stateTag = st => (st === 'major' || st === 'major-flash') ? ' · MAJOR' : ' · MINOR';
    const isCrit = stall || majors.length > 0;
    el.className = 'mc-banner' + (isCrit ? '' : ' warn-only');
    let html = '<span class="mc-lead">' + (isCrit ? 'MASTER WARNING' : 'MASTER CAUTION') + '</span>';
    if (stall) html += '<span class="mc-pill stall">STICK SHAKER</span>';
    majors.forEach(a => { html += '<span class="mc-pill">' + esc((labelMap[a.name] || a.name) + stateTag(a.state) + (a.state === 'major-flash' ? ' · FLASHING' : '')) + '</span>'; });
    minors.forEach(a => { html += '<span class="mc-pill">' + esc((labelMap[a.name] || a.name) + ' · MINOR' + (a.state === 'minor-flash' ? ' · FLASHING' : '')) + '</span>'; });
    zgPatchHTML(el, html);
    el.hidden = false;
  }

  // ---------- Rotating Screenshot Standby / Loading Screen ----------
  function updateStandbyOverlay(s, isDemo, live) {
    const ov = $('standbyOverlay');
    const gState = (s.game && s.game.state) || '';
    const isStandby = gState === 'FRONT_END' || gState === 'LOADING'
      || s.demoScene === 'standby'
      || (!live && !isDemo);

    ov.classList.toggle('active', isStandby);
    ov.setAttribute('aria-hidden', String(!isStandby));
    setStandbyTimer(isStandby);
    if (!isStandby) return;

    const dot = $('sbPulseDot');
    const lbl = $('sbStatusLabel');
    if (gState === 'LOADING') {
      dot.className = 'sb-dot loading';
      lbl.textContent = 'LOADING VERSE · STANDBY';
    } else if (s.status === 'auth') {
      dot.className = 'sb-dot';
      lbl.textContent = 'TELEMETRY PASSPHRASE REQUIRED';
    } else {
      dot.className = 'sb-dot';
      lbl.textContent = 'STANDBY · WAITING FOR TELEMETRY';
    }
    const sbPass = $('sbPassFrom');
    sbPass.textContent = s.passFrom || 'auto-detecting…';
    sbPass.classList.toggle('missing', /not found|missing|none|unavailable/i.test(sbPass.textContent));
  }

  // ---------- Full-Screen Animated Quantum Travel Takeover ----------
  function updateQuantumOverlay(s) {
    const v = s.vehicle;
    const q = v && v.quantum;
    const traveling = Boolean(q && q.state === 'TRAVELING');

    if (wasQtTraveling && !traveling) {
      // Leaving TRAVELING is not a confirmed arrival (travel can abort or
      // telemetry can drop), so no arrival styling is triggered.
      qtPeek = false;
      qtPeakDistKm = 0;
      qtArrivalPulseUntil = 0;
    }
    wasQtTraveling = traveling;

    const ov = $('qtOverlay');
    const pill = $('qtReturnPill');
    const showFull = traveling && !qtPeek;
    ov.classList.toggle('active', showFull);
    ov.setAttribute('aria-hidden', String(!showFull));
    pill.hidden = !(traveling && qtPeek);

    if (!traveling) return;
    if (q.remainKm != null && q.remainKm > qtPeakDistKm) qtPeakDistKm = q.remainKm;
    // Progress only from the first observed remaining distance; otherwise indeterminate.
    const prog = zgQuantumProgress(qtPeakDistKm, q.remainKm);
    const sp = spdFmt(v.speed);
    $('qtShipName').textContent = v.name || '';
    $('qtDest').textContent = q.dest || 'QUANTUM DESTINATION';
    $('qtEta').textContent = etaFmt(q.eta);
    $('qtDist').textContent = distKmFmt(q.remainKm);
    $('qtFuel').textContent = pct(v.qtFuel);
    $('qtSpd').textContent = sp.v + ' ' + sp.u;
    $('qtBarFill').style.width = (prog == null ? 100 : prog) + '%';
    $('qtBarFill').style.opacity = prog == null ? '0.35' : '';
    $('qtPctLbl').textContent = (prog == null ? 'PROGRESS NOT REPORTED' : prog + '% · SINCE FIRST READING')
      + (q.eta != null ? ' · T-' + Math.round(q.eta) + 'S' : '');
  }

  // ---------- Subtle Cockpit Caution Edge Pulse (Visual-Only, Zero Audio) ----------
  function updateCautionPulse(s) {
    const el = $('cautionPulse');
    if (!pulseOn) { el.className = ''; return; }
    const v = s.vehicle;
    const q = v && v.quantum;
    const ffb = s.forceFeedback;
    const anns = ((v && v.annunciators) || []).filter(a => !zgNavSuppressedAnn(v, a));
    const hasMajor = anns.some(a => a.state === 'major' || a.state === 'major-flash');
    const stall = Boolean(ffb && ffb.stickShaker > 0.05);
    const lowShield = v && !zgIsNav(v) && v.shieldLevel != null && v.shieldLevel > 0 && v.shieldLevel < 0.25 && !(q && q.state === 'TRAVELING');
    const lowHull = v && v.hull != null && v.hull < 0.30;
    const qtReady = q && q.state !== 'TRAVELING' && q.spool >= 0.98 && q.calib >= 0.98;
    if (hasMajor || lowHull || stall) {
      el.className = 'crit';
    } else if (lowShield) {
      el.className = 'warn';
    } else if (qtReady) {
      el.className = 'qt';
    } else {
      el.className = '';
    }
  }

  // ---------- Main Render Loop ----------
  function render(s) {
    lastSnap = s;
    const isDemo = s.source === 'demo';
    const live = s.status === 'live' || isDemo;
    const mode = resolveMode(s);
    const v = s.vehicle;
    const a = s.actor;
    const g = s.game || {};
    const sess = s.session || {};

    applyTheme(mode, v, a);

    // Top Bar Identity (ZERO player name, ZERO "ON-FOOT" labels)
    // v4.0.4: when SC 5.0 sends vehicle:null, identify the vehicle from actor.seat.
    const sid = (mode !== 'ON_FOOT' && !(v && v.name)) ? seatIdentityFor(a) : null;
    $('shipTitle').textContent = (mode !== 'ON_FOOT' && v && v.name)
      ? v.name
      : (sid ? sid.fullName : (mode === 'SEATED' ? 'SEATED · VEHICLE NOT REPORTED' : (mode !== 'ON_FOOT' && a ? 'SEATED · VEHICLE NOT REPORTED' : (a ? 'EXO-SUIT TELEMETRY' : 'Waiting for Telemetry'))));
    const L = (a && a.location) || [];
    const seatTxt = seatLabel(a);
    $('shipSub').textContent = (mode !== 'ON_FOOT' && (v || sid))
      ? [(v && v.manufacturer) || (sid && sid.manufacturer), seatTxt ? 'Seat: ' + seatTxt : '', a && a.operatorMode ? 'Op: ' + a.operatorMode : ''].filter(Boolean).join(' · ')
      : [a && a.jurisdiction ? a.jurisdiction : 'Local Star Citizen 5.0 Telemetry', L.length ? L[L.length - 1] : ''].filter(Boolean).join(' · ');

    const mm = $('mmBadge');
    const mmInfo = zgMasterModeBadgeInfo(s, mode);
    if (mmInfo.visible) {
      mm.style.display = 'inline-flex';
      mm.textContent = mmInfo.text;
      mm.className = 'badge ' + mmInfo.cls;
      mm.title = mmInfo.title;
    } else {
      mm.style.display = 'none';
      mm.title = '';
    }
    const modeNames = {
      SPACESHIP: 'PILOT',
      TURRET: 'TURRET',
      MINING: 'MINING',
      SALVAGE: 'SALVAGE',
      GROUND: 'GROUND',
      SEATED: 'SEATED',
      ON_FOOT: (a && a.locomotion === 'EVA') ? 'EVA' : 'SUIT'
    };
    // Use the actual crew role instead of always calling a ship context PILOT.
    let modeTxt = modeNames[mode] || mode;
    if (mode === 'SPACESHIP' && a && a.crewRole && a.crewRole !== 'PILOT') modeTxt = zgRoleLabel(a.crewRole).toUpperCase();
    $('modeBadge').textContent = modeTxt;

    // Persistent Top Bar: Credits, Session Delta, Session Deaths/Incap, CrimeStat
    $('topCredits').textContent = (a && a.uecBalance != null) ? num(a.uecBalance, 0) + ' aUEC' : '— aUEC';

    const showWebDelta = Boolean(sess.webDelta);
    $('topDeltaPill').hidden = !showWebDelta;
    if (showWebDelta) {
      const d = sess.uecDelta != null ? sess.uecDelta : 0;
      const el = $('topDeltaVal');
      el.textContent = deltaFmt(d);
      el.className = 'pp-val ' + (d < 0 ? 'neg' : 'pos');
    }

    const showWebDeaths = Boolean(sess.webDeaths);
    $('topDeathsPill').hidden = !showWebDeaths;
    if (showWebDeaths) {
      const d = sess.deaths || 0;
      const i = sess.incaps || 0;
      const el = $('topDeathsVal');
      el.textContent = d + 'D · ' + i + 'I';
      el.className = 'pp-val ' + (d > 0 ? 'crit' : i > 0 ? 'warn' : '');
    }

    // Sync checkboxes if modal not currently mid-click
    if (s.session) {
      $('chkWebDelta').checked = Boolean(sess.webDelta);
      $('chkWebDeaths').checked = Boolean(sess.webDeaths);
      $('chkObsDelta').checked = Boolean(sess.obsDelta);
      $('chkObsDeaths').checked = Boolean(sess.obsDeaths);
    }

    const cs = a ? (a.crimeStat || 0) : null;
    const csEl = $('topCS');
    csEl.className = 'persist-pill cs-pill ' + (cs == null ? '' : cs === 0 ? 'cs-clean' : cs <= 2 ? 'cs-warn' : 'cs-crit');
    $('topCSVal').textContent = cs == null ? 'CS —' : (cs === 0 ? 'CS 0 · CLEAN' : 'CRIMESTAT ' + cs);

    // Status Chip & Demo Bar
    $('stDot').className = 'dot ' + (isDemo ? 'demo' : (s.status || 'offline'));
    $('stTxt').textContent = isDemo ? 'DEMO' : (s.status === 'stale' ? 'STALE' : (s.status || 'OFFLINE').toUpperCase());
    $('demoBtn').classList.toggle('on', isDemo);
    $('demoBar').classList.toggle('show', isDemo);
    if (isDemo && s.demoScene) {
      document.querySelectorAll('.sc-btn').forEach(b => b.classList.toggle('on', b.dataset.sc === s.demoScene));
    }

    // Reconnect / Auth Banner (hidden when Standby Overlay is covering)
    const showAlert = !live && !isDemo;
    $('alertBanner').classList.toggle('show', showAlert);
    if (showAlert) $('alertMsg').textContent = s.message || 'Waiting for Star Citizen on 127.0.0.1:2942...';
    $('passFromTxt').textContent = s.passFrom || 'auto-detecting…';

    // Compact Bottom Ribbon (Local Dashboard ONLY — NO player name!)
    $('ribFps').textContent = g.fps != null ? Math.round(g.fps) : '—';
    $('ribMs').textContent = g.frameMs != null ? num(g.frameMs, 1) + ' ms' : '—';
    $('ribPing').textContent = g.pingMs != null ? Math.round(g.pingMs) + ' ms' : '—';
    $('ribSrv').textContent = g.serverFps != null
      ? num(g.serverFps, 1) + (g.serverHitches ? ' (' + g.serverHitches + 'h)' : '')
      : '—';
    $('ribShard').textContent = g.shard || '—';
    $('ribVer').textContent = 'v' + (s.version || '4.4.1');

    // Populate Settings modal session & diagnostics summary
    if ($('modalCredits')) $('modalCredits').textContent = (a && a.uecBalance != null) ? num(a.uecBalance, 0) + ' aUEC' : '— aUEC';
    if ($('modalDelta')) {
      $('modalDelta').textContent = sess.uecDelta != null ? deltaFmt(sess.uecDelta) : '—';
      $('modalDelta').parentElement.hidden = !zgShowWebDelta(s);
    }
    if ($('modalDeaths')) $('modalDeaths').textContent = (sess.deaths || 0) + 'D · ' + (sess.incaps || 0) + 'I';
    if ($('modalDiag')) $('modalDiag').textContent = (g.fps != null ? Math.round(g.fps) + ' FPS' : '—') + ' · ' + (g.pingMs != null ? Math.round(g.pingMs) + ' ms' : '—');

    // Glance mode header refinement: concise "ROLE / SCM · Location" subtitle
    if (viewMode === 'glance') {
      const ctxGl = zgResolveContext(s);
      const locLast = L.length ? L[L.length - 1] : '';
      const rolePart = mode === 'GROUND' ? (seatTxt ? seatTxt.toUpperCase() : 'DRIVER')
        : mode === 'SEATED' ? (seatTxt ? seatTxt.toUpperCase() : 'CREW')
        : mode === 'ON_FOOT' ? (a && a.locomotion === 'EVA' ? 'EVA' : 'ON FOOT')
        : (modeTxt + (v && v.masterMode ? ' / ' + expandedState('masterMode', v) : ''));
      $('shipSub').textContent = [rolePart, locLast].filter(Boolean).join(' · ') || 'Local Star Citizen 5.0 Telemetry';
      if (window.ZG_GLANCE) {
        window.ZG_GLANCE.render($('glanceRoot'), s, ctxGl, { bridgeConnected });
      }
    }

    // Modular Grid Build / Patch
    // v4.0.4: also rebuild when ground layout flips between seat-only and full vehicle
    const layoutSig = mode + ((mode === 'GROUND' || mode === 'MINING' || mode === 'SALVAGE') && groundSeatOnly(s) ? ':seat' : '');
    const modeChanged = layoutSig !== currentMode;
    if (modeChanged) {
      const hadPrev = Boolean(currentMode);
      currentMode = layoutSig;
      rebuildGrid(mode, s, true);
      if (hadPrev && viewMode === 'expanded') triggerEnterAnim($('grid'));
      if (!$('addElPopover').hidden) renderAddPopover(mode);
    } else {
      patchGridBodies(mode, s);
    }

    refreshOpenInfoModals();
    if ($('sessionModal') && !$('sessionModal').hidden) renderSessionModal(s);

    updateMasterCaution(s);
    updateStandbyOverlay(s, isDemo, live);
    updateQuantumOverlay(s);
    updateCautionPulse(s);
    updatePowerOverlay(s, zgResolveContext(s));
  }

  // ---------- v4.4.0: Vehicle Power-State Overlay ----------
  const powerCtrl = (typeof zgCreatePowerController === 'function') ? zgCreatePowerController() : null;
  let demoPowerOverride = null; // null = follow scene, true/false = demo toggle override
  let powerRaf = null;
  let lastPowerSnap = null;
  let lastPowerCtx = null;

  function isReducedMotion() {
    return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function applyDemoPowerOverride(s) {
    if (!s || s.source !== 'demo' || demoPowerOverride === null) return s;
    if (!s.vehicle || !s.vehicle.power) return s;
    return Object.assign({}, s, {
      vehicle: Object.assign({}, s.vehicle, {
        power: Object.assign({}, s.vehicle.power, { Powerplant: demoPowerOverride })
      })
    });
  }

  function updateDemoPowerButton(s, ctx) {
    const btn = $('demoPowerBtn');
    if (!btn) return;
    const isDemo = Boolean(s && s.source === 'demo');
    const inVeh = Boolean(ctx && ctx.mode !== 'ON_FOOT' && ctx.mode !== 'EVA' && ctx.mode !== 'STANDBY');
    const hasPower = Boolean(s && s.vehicle && s.vehicle.power && typeof s.vehicle.power.Powerplant === 'boolean');
    btn.hidden = !(isDemo && inVeh && hasPower);
    if (!btn.hidden) {
      const effective = demoPowerOverride !== null ? demoPowerOverride : s.vehicle.power.Powerplant;
      btn.textContent = effective ? 'Power: ON' : 'Power: OFF';
      btn.classList.toggle('off', !effective);
    }
  }

  function paintPowerOverlay(state) {
    const el = $('powerOverlay');
    if (!el) return;
    const phase = state ? state.phase : 'on';
    el.dataset.phase = phase;
    if (phase === 'on') {
      el.hidden = true;
      el.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('pwr-dimmed', 'pwr-flicker');
      return;
    }
    el.hidden = false;
    el.setAttribute('aria-hidden', 'false');
    document.body.classList.toggle('pwr-dimmed', phase === 'offline' || phase === 'booting');
    document.body.classList.toggle('pwr-flicker', phase === 'flicker_off');
    if (phase === 'booting') {
      const fill = $('pwrBootFill');
      if (fill) fill.style.width = Math.round((state.progress || 0) * 100) + '%';
      const linesEl = $('pwrBootLines');
      if (linesEl) {
        const html = (state.lines || []).map((name, idx) => {
          const ready = idx < (state.stepIndex || 0);
          const active = idx === (state.stepIndex || 0);
          return '<div class="pwr-boot-line ' + (ready ? 'ready' : active ? 'active' : '') + '">'
            + '<span>' + esc(name) + '</span><b>' + (ready ? 'READY' : active ? 'INIT…' : 'WAIT') + '</b></div>';
        }).join('');
        zgPatchHTML(linesEl, html);
      }
    }
  }

  function tickPowerAnim() {
    powerRaf = null;
    if (!powerCtrl || !lastPowerSnap) return;
    const effSnap = applyDemoPowerOverride(lastPowerSnap);
    const st = powerCtrl.update(effSnap, lastPowerCtx, Date.now(), isReducedMotion());
    paintPowerOverlay(st);
    if (st.phase === 'booting' || st.phase === 'flicker_off') {
      powerRaf = requestAnimationFrame(tickPowerAnim);
    }
  }

  function updatePowerOverlay(s, ctx) {
    lastPowerSnap = s;
    lastPowerCtx = ctx;
    updateDemoPowerButton(s, ctx);
    if (!powerCtrl) return;
    const effSnap = applyDemoPowerOverride(s);
    const st = powerCtrl.update(effSnap, ctx, Date.now(), isReducedMotion());
    paintPowerOverlay(st);
    if ((st.phase === 'booting' || st.phase === 'flicker_off') && !powerRaf) {
      powerRaf = requestAnimationFrame(tickPowerAnim);
    } else if (st.phase !== 'booting' && st.phase !== 'flicker_off' && powerRaf) {
      cancelAnimationFrame(powerRaf);
      powerRaf = null;
    }
  }

  if ($('demoPowerBtn')) {
    $('demoPowerBtn').addEventListener('click', () => {
      if (!lastPowerSnap || lastPowerSnap.source !== 'demo') return;
      const cur = demoPowerOverride !== null
        ? demoPowerOverride
        : Boolean(lastPowerSnap.vehicle && lastPowerSnap.vehicle.power && lastPowerSnap.vehicle.power.Powerplant);
      demoPowerOverride = !cur;
      updatePowerOverlay(lastPowerSnap, lastPowerCtx || zgResolveContext(lastPowerSnap));
    });
  }

  // ---------- Clean Shutdown Action ----------
  async function quitApp() {
    try {
      await fetch('/api/shutdown', { method: 'POST' });
    } catch (_) {}
    if (es) { try { es.close(); } catch (_) {} }
    $('shutdownOverlay').hidden = false;
    setTimeout(() => { try { window.close(); } catch (_) {} }, 350);
  }

  // ---------- Session Config Sync ----------
  async function pushSessionConfig() {
    const payload = {
      web_show_session_delta: $('chkWebDelta').checked,
      web_show_session_deaths: $('chkWebDeaths').checked,
      obs_show_session_delta: $('chkObsDelta').checked,
      obs_show_session_deaths: $('chkObsDeaths').checked
    };
    try {
      await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    } catch (_) {}
  }

  ['chkWebDelta', 'chkWebDeaths', 'chkObsDelta', 'chkObsDeaths'].forEach(id => {
    $(id).addEventListener('change', pushSessionConfig);
  });

  let sessionResetPending = false;
  async function resetSessionCounters(btn) {
    if (sessionResetPending || !btn) return;
    sessionResetPending = true;
    const buttons = ['resetSessionBtn', 'sessionModalResetBtn'].map($).filter(Boolean);
    const statuses = ['resetSessionStatus', 'sessionModalResetStatus'].map($).filter(Boolean);
    if (btn._zgResetTimer) clearTimeout(btn._zgResetTimer);
    const label = btn._zgResetLabel || btn.textContent;
    btn._zgResetLabel = label;
    buttons.forEach(b => { b.disabled = true; b.setAttribute('aria-busy', 'true'); });
    statuses.forEach(st => { st.textContent = ''; st.classList.remove('error'); });
    btn.textContent = 'Resetting…';
    const statusEl = $(btn.id === 'resetSessionBtn' ? 'resetSessionStatus' : 'sessionModalResetStatus');
    try {
      const res = await fetch('/api/session/reset', { method: 'POST' });
      if (!res.ok) {
        if (res.status === 403) throw new Error('Reset denied. Session counters can only be reset on the PC running ZG Telemetry Deck.');
        throw new Error('Could not reset session (HTTP ' + res.status + ').');
      }
      let data;
      try { data = await res.json(); } catch (_) { throw new Error('Could not confirm session reset: invalid response.'); }
      if (!data || data.ok !== true) throw new Error('Could not confirm session reset.');
      btn.textContent = 'Session Reset!';
      if (statusEl) statusEl.textContent = 'Session counters reset.';
    } catch (err) {
      btn.textContent = 'Reset failed';
      const message = err instanceof TypeError ? 'Could not reset session. The local telemetry app is unreachable.' : (err && err.message) || 'Could not reset session.';
      if (statusEl) {
        statusEl.textContent = message;
        statusEl.classList.add('error');
      }
    } finally {
      sessionResetPending = false;
      buttons.forEach(b => { b.disabled = false; b.removeAttribute('aria-busy'); });
      btn._zgResetTimer = setTimeout(() => { btn.textContent = label; btn._zgResetTimer = null; }, 1500);
    }
  }
  $('resetSessionBtn').addEventListener('click', () => resetSessionCounters($('resetSessionBtn')));

  // ---------- Controls & Events ----------
  $('modeSel').addEventListener('change', e => {
    modeOverride = e.target.value;
    localStorage.setItem('zg_mode', modeOverride);
    if (lastSnap) render(lastSnap);
  });
  $('themeSel').addEventListener('change', e => {
    themeOverride = e.target.value;
    localStorage.setItem('zg_theme', themeOverride);
    if (lastSnap) render(lastSnap);
  });
  $('hcBtn').addEventListener('click', () => {
    hcOn = !hcOn;
    localStorage.setItem('zg_hc', hcOn ? '1' : '0');
    document.body.classList.toggle('hc', hcOn);
    $('hcBtn').classList.toggle('on', hcOn);
    if (lastSnap) render(lastSnap);
  });
  $('pulseToggle').addEventListener('change', e => {
    pulseOn = e.target.checked;
    localStorage.setItem('zg_pulse', pulseOn ? '1' : '0');
    if (lastSnap) updateCautionPulse(lastSnap);
  });

  $('quitBtn').addEventListener('click', quitApp);
  $('modalQuitBtn').addEventListener('click', quitApp);
  $('sbQuitBtn').addEventListener('click', quitApp);

  // + Add Element Popover
  $('addElBtn').addEventListener('click', e => {
    e.stopPropagation();
    const pop = $('addElPopover');
    const willOpen = pop.hidden;
    closeAllPanelMenus();
    if (willOpen) {
      renderAddPopover(currentMode || 'SPACESHIP');
      pop.hidden = false;
    } else {
      pop.hidden = true;
    }
  });
  $('resetLayoutBtn').addEventListener('click', e => {
    e.stopPropagation();
    resetModeLayout(currentMode || 'SPACESHIP');
  });
  document.addEventListener('click', () => {
    closeAllPanelMenus();
    $('addElPopover').hidden = true;
  });
  $('addElPopover').addEventListener('click', e => e.stopPropagation());

  // Quantum Travel Peek / Return
  $('qtPeekBtn').addEventListener('click', () => {
    qtPeek = true;
    if (lastSnap) updateQuantumOverlay(lastSnap);
  });
  $('qtReturnPill').addEventListener('click', () => {
    qtPeek = false;
    if (lastSnap) updateQuantumOverlay(lastSnap);
  });

  // Settings / About, Diagnostics, Session & Map Modals
  const openModal = () => openModalEl($('aboutModal'));
  const closeModal = () => closeModalEl($('aboutModal'));
  $('aboutBtn').addEventListener('click', openModal);
  $('alertSetupBtn').addEventListener('click', openModal);
  $('sbSettingsBtn').addEventListener('click', openModal);
  $('closeModal').addEventListener('click', closeModal);
  $('aboutModal').addEventListener('click', e => { if (e.target === $('aboutModal')) closeModal(); });

  if ($('closeDiagModal')) $('closeDiagModal').addEventListener('click', () => closeModalEl($('diagModal')));
  if ($('diagModal')) $('diagModal').addEventListener('click', e => { if (e.target === $('diagModal')) closeModalEl($('diagModal')); });

  if ($('closeSessionModal')) $('closeSessionModal').addEventListener('click', () => closeModalEl($('sessionModal')));
  if ($('sessionModal')) $('sessionModal').addEventListener('click', e => { if (e.target === $('sessionModal')) closeModalEl($('sessionModal')); });
  if ($('sessionModalResetBtn')) {
    $('sessionModalResetBtn').addEventListener('click', () => resetSessionCounters($('sessionModalResetBtn')));
  }

  if ($('closeMapModal')) $('closeMapModal').addEventListener('click', () => closeModalEl($('mapModal')));
  if ($('mapModal')) {
    $('mapModal').addEventListener('click', e => {
      if (e.target === $('mapModal')) { closeModalEl($('mapModal')); return; }
      const sysBtn = e.target.closest('[data-map-sys]');
      if (sysBtn) {
        mapSelectedSystem = sysBtn.dataset.mapSys;
        mapSelectedTab = 'star';
        renderMapModal(lastSnap);
        return;
      }
      const tabBtn = e.target.closest('[data-map-tab]');
      if (tabBtn) {
        mapSelectedTab = tabBtn.dataset.mapTab;
        renderMapModal(lastSnap);
      }
    });
  }

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    for (const id of ['mapModal', 'sessionModal', 'diagModal', 'aboutModal']) {
      const m = $(id);
      if (m && !m.hidden) { e.preventDefault(); closeModalEl(m); return; }
    }
  });
  if (P.get('settings') === '1') openModal();

  document.querySelectorAll('.copy-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const target = $(btn.dataset.copy);
      if (!target) return;
      try {
        await navigator.clipboard.writeText(target.textContent);
        const orig = btn.textContent;
        btn.textContent = 'Copied!';
        setTimeout(() => { btn.textContent = orig; }, 1400);
      } catch (_) {}
    });
  });

  $('savePassBtn').addEventListener('click', async () => {
    const val = $('passInput').value.trim();
    const res = await fetch('/api/passphrase', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passphrase: val })
    });
    if (res.ok) {
      $('passInput').value = '';
      $('savePassBtn').textContent = 'Saved';
      setTimeout(() => { $('savePassBtn').textContent = 'Apply'; }, 1400);
    }
  });

  // Demo Mode Controls
  async function setDemo(on, scene) {
    demoPowerOverride = null;
    let url = '/api/demo?on=' + (on ? '1' : '0');
    if (scene) url += '&scene=' + encodeURIComponent(scene);
    await fetch(url, { method: 'POST' });
  }
  $('demoBtn').addEventListener('click', () => setDemo(!(lastSnap && lastSnap.source === 'demo')));
  $('alertDemoBtn').addEventListener('click', () => setDemo(true, 'anvil'));
  $('sbDemoBtn').addEventListener('click', () => {
    activeScene = 'anvil';
    setDemo(true, 'anvil');
  });
  document.querySelectorAll('.sc-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      activeScene = btn.dataset.sc;
      setDemo(true, activeScene);
    });
  });
  fetch('/api/scenes').then(r => r.json()).then(list => {
    const sel = $('demoMoreSel');
    list.forEach(item => {
      const opt = document.createElement('option');
      opt.value = item.id;
      opt.textContent = item.label;
      sel.appendChild(opt);
    });
    sel.addEventListener('change', e => {
      if (!e.target.value) return;
      activeScene = e.target.value;
      setDemo(true, activeScene);
      e.target.value = '';
    });
  }).catch(() => {});

  // Initial fast paint + SSE Connection
  function receiveSnapshot(s) {
    if (!s || typeof s !== 'object' || Array.isArray(s)) throw new Error('Invalid telemetry snapshot');
    lastSnapReceivedAt = Date.now();
    render(s);
  }
  const stateUrl = activeScene ? ('/api/state?scene=' + encodeURIComponent(activeScene)) : '/api/state';
  fetch(stateUrl).then(r => {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }).then(s => {
    if (!lastSnapReceivedAt) receiveSnapshot(s);
  }).catch(() => {});
  function connect() {
    if (P.get('snap') === '1') return;
    if (es) es.close();
    const url = activeScene ? ('/events?scene=' + encodeURIComponent(activeScene)) : '/events';
    const stream = new EventSource(url);
    es = stream;
    stream.onopen = () => {
      if (es !== stream) return;
      bridgeConnected = true;
      document.body.classList.remove('bridge-lost');
      refreshOpenInfoModals();
    };
    stream.onmessage = ev => {
      if (es !== stream) return;
      try {
        const s = JSON.parse(ev.data);
        if (!s || typeof s !== 'object' || Array.isArray(s)) return;
        bridgeConnected = true;
        document.body.classList.remove('bridge-lost');
        receiveSnapshot(s);
      } catch (_) {}
    };
    stream.onerror = () => {
      if (es !== stream) return;
      bridgeConnected = false;
      document.body.classList.add('bridge-lost');
      try { stream.close(); } catch (_) {}
      $('stDot').className = 'dot offline';
      $('stTxt').textContent = 'OFFLINE';
      $('alertBanner').classList.add('show');
      $('alertMsg').textContent = 'CONNECTION LOST — Local telemetry bridge disconnected. Displaying last known data. Reconnecting…';
      refreshOpenInfoModals();
      if (viewMode === 'glance' && lastSnap && window.ZG_GLANCE) {
        window.ZG_GLANCE.render($('glanceRoot'), lastSnap, zgResolveContext(lastSnap), { bridgeConnected: false });
      }
      setTimeout(connect, 1800);
    };
  }
  setInterval(refreshOpenInfoModals, 500);
  if (P.get('demo') === '1' && !activeScene) {
    fetch('/api/demo?on=1', { method: 'POST' }).catch(() => {});
  }
  connect();
})();
