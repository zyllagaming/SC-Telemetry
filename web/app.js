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
  const levelCls = x => x == null ? '' : (x < 0.25 ? 'crit' : x < 0.5 ? 'warn' : 'good');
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
    const a = s.actor;
    const v = s.vehicle;
    if (s.turret || (a && (a.crewRole === 'GUNNER' || a.operatorMode === 'TURRET'))) return 'TURRET';
    if (a && a.locomotion === 'EVA') return 'ON_FOOT';
    if (v && (v.name || v.className || v.type)) {
      const op = (a && a.operatorMode) || '';
      const cls = ((v.className || '') + ' ' + (v.name || '')).toUpperCase();
      if (op === 'MINING' || (!op && /(PROSPECTOR|MOLE|ROC|GOLEM)/.test(cls))) return 'MINING';
      if (op === 'SALVAGE' || (!op && /(VULTURE|RECLAIMER|FORTUNE)/.test(cls))) return 'SALVAGE';
      if (v.type === 'GROUND' || v.type === 'GRAVLEV' || v.type === 'BOAT' || GROUND_RE.test(cls) || (a && GROUND_RE.test(a.seat || ''))) return 'GROUND';
      return 'SPACESHIP';
    }
    if (a && a.locomotion === 'SEATED' && (GROUND_RE.test(a.seat || '') || ((seatIdentityFor(a) || {}).isGround))) return 'GROUND';
    return 'ON_FOOT';
  }

  // Atmospheric flight detector with clean hysteresis
  function isAtmospheric(v) {
    if (!v) { inAtmoState = false; return false; }
    const dens = v.atmoDensity != null ? v.atmoDensity : 0;
    const alt = v.altitude;
    if (!inAtmoState) {
      if (dens > 0.002 || (alt != null && alt < 82000)) inAtmoState = true;
    } else {
      if (dens <= 0.0005 && (alt == null || alt > 88000)) inAtmoState = false;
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

    const spd = v.speed != null ? v.speed : 0;
    const alt = v.altitude != null ? v.altitude : 0;
    const agl = v.radarAlt;
    const vsi = v.vsi != null ? v.vsi : 0;
    const sp = spdFmt(v.speed);

    // Airspeed vertical tape ticks (5 steps around current speed)
    const spdStep = spd > 400 ? 100 : (spd > 120 ? 50 : 20);
    const spdBase = Math.round(spd / spdStep) * spdStep;
    const spdTicks = [2, 1, 0, -1, -2].map(i => {
      const val = Math.max(0, spdBase + i * spdStep);
      return '<div class="pfd-tick-row ' + (i === 0 ? 'major' : '') + '"><span>' + num(val, 0) + '</span></div>';
    }).join('');

    // Altitude ASL vertical tape ticks (5 steps around current altitude)
    const altStep = alt > 15000 ? 1000 : (alt > 3000 ? 500 : 100);
    const altBase = Math.round(alt / altStep) * altStep;
    const altTicks = [2, 1, 0, -1, -2].map(i => {
      const val = Math.max(0, altBase + i * altStep);
      return '<div class="pfd-tick-row ' + (i === 0 ? 'major' : '') + '"><span>' + (val >= 10000 ? (val / 1000).toFixed(1) + 'k' : num(val, 0)) + '</span></div>';
    }).join('');

    // VSI bar math (+/- 40 m/s scale)
    const vsiClamped = Math.max(-40, Math.min(40, vsi));
    const vsiPct = Math.abs(vsiClamped) / 40 * 44; // up to 44% of height from center
    const vsiTop = vsiClamped >= 0 ? (50 - vsiPct) : 50;
    const vsiCls = vsi < -25 ? 'fast-down' : (vsi < -8 ? 'down' : '');

    // AGL warning class when airborne
    const aglCls = (!v.landed && agl != null) ? (agl < 60 ? 'crit' : agl < 250 ? 'warn' : '') : '';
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
      + '    <div class="pfd-tape-hdr">IAS · SPD</div>'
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
      +      (stallActive ? '<div class="pfd-stall">▲ STALL · STICK SHAKER ' + Math.round(ffb.stickShaker * 100) + '%</div>' : '')
      + '    <div class="pfd-atmo-grid">'
      + '      <div class="pfd-kv"><div class="k">Atmo Density</div><div class="v accent">' + (v.atmoDensity != null ? num(v.atmoDensity, 2) + ' kg/m³' : '—') + '</div></div>'
      + '      <div class="pfd-kv"><div class="k">Ext Pressure</div><div class="v">' + (vit.pressure != null ? num(vit.pressure, 2) + ' atm' : '—') + '</div></div>'
      + '      <div class="pfd-kv"><div class="k">Gravity</div><div class="v">' + (vit.gravity != null ? num(vit.gravity, 2) + ' G' : '—') + '</div></div>'
      + '      <div class="pfd-kv"><div class="k">Ext Temp</div><div class="v ' + (env.extTempC != null && (env.extTempC < -30 || env.extTempC > 55) ? 'warn' : '') + '">' + (env.extTempC != null ? num(env.extTempC, 1) + ' °C' : '—') + '</div></div>'
      + '    </div>'
      + '    <div class="pfd-cfg-grid">'
      +        tile(v.gear === 'DEPLOYED' ? 'GEAR DN' : 'GEAR UP', v.gear === 'DEPLOYED' ? 'on' : '')
      +        tile(v.vtol === 'DEPLOYED' ? 'VTOL ON' : 'VTOL OFF', v.vtol === 'DEPLOYED' ? 'on' : '')
      +        tile(v.landed ? 'LANDED' : 'AIRBORNE', v.landed ? 'on' : '')
      +        tile(v.transformation ? 'CFG ' + (v.transformation === 'STANDARD' ? 'STD' : v.transformation.slice(0, 4)) : 'CFG STD', v.transformation === 'DEPLOYED' ? 'on' : '')
      +        tile(ifcs.lightAmp ? 'NVG ON' : 'NVG OFF', ifcs.lightAmp ? 'on' : '')
      +        tile(ifcs.windComp && ifcs.windComp.act ? 'WIND CMP' : 'WIND OFF', ifcs.windComp && ifcs.windComp.act ? 'on' : '')
      + '    </div>'
      +      ifcsChips(v.ifcs, v.coupled)
      + '  </div>'
      // Right Column: Vertical Altitude Tape + VSI + AGL Radar Alt
      + '  <div class="pfd-tape-col">'
      + '    <div class="pfd-tape-hdr">ALT ASL · VSI</div>'
      + '    <div class="pfd-alt-wrap">'
      + '      <div class="pfd-tape alt">'
      +          altTicks
      + '        <div class="pfd-ptr"><div class="pfd-ptr-val">' + num(alt, 0) + '</div><div class="pfd-ptr-unit">M ASL</div></div>'
      + '      </div>'
      + '      <div class="pfd-vsi" title="Vertical Speed Indicator (m/s)">'
      + '        <span>+40</span>'
      + '        <div class="pfd-vsi-zero"></div>'
      + '        <div class="pfd-vsi-bar ' + vsiCls + '" style="top:' + vsiTop.toFixed(1) + '%;height:' + Math.max(2, vsiPct).toFixed(1) + '%"></div>'
      + '        <span>-40</span>'
      + '      </div>'
      + '    </div>'
      + '    <div class="pfd-subbox ' + aglCls + '">'
      + '      <div class="k">RADAR AGL · VSI ' + (vsi >= 0 ? '+' : '') + num(vsi, 1) + '</div>'
      + '      <div class="v">' + (agl != null ? num(agl, 0) + ' m' : '—') + '</div>'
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
    if (val == null || isNaN(val)) return 'rgba(148,163,184,.22)';
    if (val <= 0.01) return 'rgba(242,72,72,.35)';
    if (val < 0.25) return 'var(--crit)';
    if (val < 0.50) return 'var(--warn)';
    return 'var(--accent)';
  }

  function shieldSVG(faces, level, v) {
    const f = Array.isArray(faces) ? faces : [];
    const wire = shipWireframeSVG(v);
    let arcs = '';
    if (f.length >= 4) {
      arcs = ''
        + '<path d="M 42 30 A 64 64 0 0 1 118 30" stroke="' + shieldColor(f[0]) + '" stroke-width="8" stroke-linecap="round" fill="none"/>'
        + '<path d="M 118 130 A 64 64 0 0 1 42 130" stroke="' + shieldColor(f[1]) + '" stroke-width="8" stroke-linecap="round" fill="none"/>'
        + '<path d="M 30 118 A 64 64 0 0 1 30 42" stroke="' + shieldColor(f[2]) + '" stroke-width="8" stroke-linecap="round" fill="none"/>'
        + '<path d="M 130 42 A 64 64 0 0 1 130 118" stroke="' + shieldColor(f[3]) + '" stroke-width="8" stroke-linecap="round" fill="none"/>';
    } else if (f.length === 2) {
      arcs = ''
        + '<path d="M 24 72 A 58 58 0 0 1 136 72" stroke="' + shieldColor(f[0]) + '" stroke-width="8" stroke-linecap="round" fill="none"/>'
        + '<path d="M 136 88 A 58 58 0 0 1 24 88" stroke="' + shieldColor(f[1]) + '" stroke-width="8" stroke-linecap="round" fill="none"/>';
    } else {
      const val = f.length === 1 ? f[0] : level;
      arcs = '<circle cx="80" cy="80" r="64" stroke="' + shieldColor(val) + '" stroke-width="7" fill="none" stroke-dasharray="14 6"/>';
    }
    return '<div class="shield-svg-box"><svg viewBox="0 0 160 160">'
      + '<circle cx="80" cy="80" r="64" stroke="rgba(255,255,255,.07)" stroke-width="8" fill="none"/>'
      + arcs + wire + '</svg></div>';
  }

  function shieldSectorReadouts(faces, level) {
    const f = Array.isArray(faces) ? faces : [];
    const cell = (lbl, val) => {
      const cls = levelCls(val);
      return '<div class="sh-sec"><span>' + lbl + '</span><b class="' + cls + '">' + pct(val) + '</b></div>';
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
    return '<div class="shield-sectors">' + cell('BUBBLE', f.length === 1 ? f[0] : level) + cell('ARRAY', level) + '</div>';
  }

  // Ground vehicles: ship-only subsystems that are not fitted are shown greyed as N/A.
  // QTM never exists on ground vehicles; open-cab buggies (base Cyclone, ROC, PTV, STV, bikes)
  // also lack Gravity generators and Life Support; unarmed variants lack Weapons.
  const OPEN_CAB_RE = /(CYCLONE|ROC(?!K)|\bPTV\b|\bSTV\b|MULE|\bNOX\b|DRAGONFLY|HOVERQUAD|RANGER|X1)/i;
  const ARMED_GROUND_RE = /(CYCLONE[-_ ]?(TR|AA|MT)|BALLISTA|\bNOVA\b|STORM|SPARTAN|CENTURION|\bMTC\b)/i;
  function groundNA(v) {
    const na = new Set();
    if (!v) return na;
    const name = ((v.name || '') + ' ' + (v.className || '')).toUpperCase();
    const ground = ((v.type || '').toUpperCase() === 'GROUND') || GROUND_RE.test(name);
    if (!ground) return na;
    na.add('QDRV'); na.add('QUANTUM');
    if (OPEN_CAB_RE.test(name)) { na.add('GRAVITY'); na.add('LIFE SUPPORT'); }
    if (!ARMED_GROUND_RE.test(name)) { na.add('WPN'); na.add('MISL'); na.add('WEAPONS'); }
    return na;
  }
  function isOpenCabGround(v) {
    if (!v) return false;
    const name = ((v.name || '') + ' ' + (v.className || '')).toUpperCase();
    const ground = ((v.type || '').toUpperCase() === 'GROUND') || GROUND_RE.test(name);
    return ground && OPEN_CAB_RE.test(name);
  }

  function annGrid(anns, v) {
    const na = groundNA(v);
    const order = ['PWR','WPN','THR','SHLD','PROX','QDRV','RADR','MISL','COOL','HIT'];
    const map = {};
    (anns || []).forEach(a => { map[a.name] = a.state; });
    return '<div class="ann-grid">' + order.map(k => {
      const st = na.has(k) ? 'na' : (map[k] || 'off');
      const lbl = k === 'QDRV' ? 'QTM' : k;
      return '<div class="ann ' + esc(st) + '">' + lbl + '</div>';
    }).join('') + '</div>';
  }

  function powerGrid(pwr, v) {
    if (!pwr) return '<div class="ct-empty">No power bus telemetry</div>';
    const na = groundNA(v);
    return '<div class="pwr-grid">' + Object.entries(pwr).map(([k, on]) =>
      '<div class="pwr ' + (na.has(k.toUpperCase()) ? 'na' : (on ? 'on' : 'off')) + '"' + (na.has(k.toUpperCase()) ? ' title="Not fitted on this vehicle"' : '') + '><span>' + esc(k) + '</span>' + (na.has(k.toUpperCase()) ? '<span class="pna">N/A</span>' : '<span class="pdot"></span>') + '</div>'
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
    const prog = c.total > 0 ? (c.done + ' / ' + c.total) : 'ACTIVE';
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
      + (ratio != null ? bar('Contract Progress', ratio, Math.round(ratio * 100) + '%') : '')
      + '</div>';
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
    const cur = L.length ? L[L.length - 1] : 'Unknown Sector';
    const inOrbit = L.some(x => /orbit/i.test(x || ''));
    const LC = dedupLoc(L);
    const path = LC.length > 1 ? LC.slice(0, -1).join(' › ') : (LC.length ? LC[0] : 'Deep Space');
    return '<div class="kv-grid">'
      + kv('Current Location', cur, 'accent sm')
      + kv('Region / Hierarchy', path, 'sm')
      + kv('Jurisdiction', (a && a.jurisdiction) || 'Unmonitored', 'sm')
      + kv('Zone Status', a && a.armistice ? 'ARMISTICE SAFE' : 'WEAPONS FREE', a && a.armistice ? 'good sm' : 'warn sm')
      + kv('Ext Temp', env.extTempC != null ? num(env.extTempC, 1) + ' °C' : '—', 'sm')
      + kv('Atmosphere', env.breathable == null ? '—' : (env.breathable ? 'BREATHABLE' : (inOrbit ? 'VACUUM · UNBREATHABLE' : 'UNBREATHABLE')), env.breathable === false ? 'warn sm' : 'good sm')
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
            + kv('Flight Regime', 'DEEP SPACE', 'accent sm')
            + kv('Radar Alt (AGL)', v.radarAlt != null ? num(v.radarAlt, 0) + ' m' : '—')
            + kv('Climb (VSI)', v.vsi != null ? (v.vsi >= 0 ? '+' : '') + num(v.vsi, 1) + ' m/s' : '—')
            + '</div>'
            + bar('Afterburner Boost', v.boostReserve, (v.boostEngaged ? 'ENGAGED · ' : '') + pct(v.boostReserve))
            + ifcsChips(v.ifcs, v.coupled);
        }
      },
      {
        id: 'shields', title: 'Shields & Hull Integrity', sub: s => (s.vehicle && s.vehicle.shieldFaces && s.vehicle.shieldFaces.length === 4) ? '4-SECTOR ARRAY' : 'DEFENSE', span: 'c6',
        render: s => {
          const v = s.vehicle || {};
          return '<div class="shield-layout">'
            + shieldSVG(v.shieldFaces, v.shieldLevel, v)
            + '<div style="display:flex;flex-direction:column;gap:8px">'
            + shieldSectorReadouts(v.shieldFaces, v.shieldLevel)
            + bar('Total Shields', v.shieldLevel)
            + bar('Hull Integrity', v.hull)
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
            '<div class="wpn-row ' + (x.group ? 'grp' : '') + '"><span>' + esc(x.name) + '</span><span class="chip ' + (x.ready ? 'on' : 'warn') + '" style="padding:1px 6px;font-size:10px">' + (x.ready ? 'RDY' : (x.powered ? 'CHRG' : 'OFF')) + '</span></div>'
          ).join('');
          return annGrid(v.annunciators, v)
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
            + '<span class="chip ' + (v.gear === 'DEPLOYED' ? 'on' : '') + '">GEAR: ' + esc(v.gear || '—') + '</span>'
            + (v.vtol ? '<span class="chip ' + (v.vtol === 'DEPLOYED' ? 'on' : '') + '">VTOL: ' + esc(v.vtol) + '</span>' : '')
            + (v.transformation ? '<span class="chip ' + (v.transformation === 'DEPLOYED' ? 'on' : '') + '">CONFIG: ' + esc(v.transformation) + '</span>' : '')
            + '<span class="chip ' + (v.lights ? 'on' : '') + '">LIGHTS: ' + (v.lights ? 'ON' : 'OFF') + '</span>'
            + '<span class="chip ' + (v.doors && v.doors.open === 'OPENED' ? 'warn' : '') + '">DOORS: ' + esc(v.doors ? v.doors.open : '—') + '</span>'
            + '<span class="chip ' + (q.state && q.state !== 'IDLE' ? 'on' : '') + '">QT: ' + esc(q.state || 'IDLE') + '</span>'
            + '</div>'
            + powerGrid(v.power, v);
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
            '<div class="wpn-row ' + (x.group ? 'grp' : '') + '"><span>' + esc(x.name) + '</span><span class="chip ' + (x.ready ? 'on' : 'warn') + '" style="padding:1px 7px;font-size:10px">' + (x.ready ? 'RDY' : (x.powered ? 'CHRG' : 'OFF')) + '</span></div>'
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
            + shieldSectorReadouts(v.shieldFaces, v.shieldLevel)
            + bar('Host Shields', v.shieldLevel)
            + bar('Host Hull', v.hull)
            + '</div></div>'
            + annGrid(v.annunciators, v)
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
            + '<span class="chip ' + (v.lights ? 'on' : '') + '">HEADLIGHTS: ' + (v.lights ? 'ON' : 'OFF') + '</span>'
            + (isOpenCabGround(v)
            ? '<span class="chip ' + (v.doors && v.doors.open === 'OPENED' ? 'warn' : '') + '">TAILGATE: ' + esc(v.doors ? v.doors.open : '—') + '</span><span class="chip">CAB: OPEN</span>'
            : '<span class="chip ' + (v.doors && v.doors.open === 'OPENED' ? 'warn' : '') + '">HATCH: ' + esc(v.doors ? v.doors.open + ' / ' + v.doors.lock : '—') + '</span>')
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
            + shieldSectorReadouts(v.shieldFaces, v.shieldLevel)
            + bar('Shield Array', v.shieldLevel)
            + bar('Hull / Armor', v.hull)
            + '</div></div>'
            + annGrid(v.annunciators, v)
            + powerGrid(v.power, v);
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
            + kv('VSI', v.vsi != null ? (v.vsi >= 0 ? '+' : '') + num(v.vsi, 2) + ' m/s' : '—')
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
            + shieldSectorReadouts(v.shieldFaces, v.shieldLevel)
            + bar('Shields', v.shieldLevel)
            + bar('Hull', v.hull)
            + '</div></div>'
            + annGrid(v.annunciators, v);
        }
      },
      {
        id: 'contract', title: 'Tracked Contract & Objectives', sub: () => 'MOBIGLAS', span: 'c6',
        render: s => contractBody(s.actor)
      },
      {
        id: 'mining_power', title: 'Power Bus & Sector', sub: () => '9 SUBSYSTEMS', span: 'c6',
        render: s => powerGrid(s.vehicle && s.vehicle.power, s.vehicle) + locationBody(s.actor)
      }
    ],

    SALVAGE: [
      {
        id: 'salvage_flight', title: 'Wreck Approach & Heading', sub: () => 'SALVAGE MODE', span: 'c6',
        render: s => {
          const v = s.vehicle || {};
          const sp = spdFmt(v.speed);
          return headingTape(v.heading)
            + '<div class="kv-grid g3">'
            + kv('Approach', sp.v + ' ' + sp.u, 'accent')
            + kv('Clearance', v.radarAlt != null ? num(v.radarAlt, 1) + ' m' : '—')
            + kv('Cargo Doors', v.doors ? v.doors.open : '—', v.doors && v.doors.open === 'OPENED' ? 'warn sm' : 'sm')
            + '</div>'
            + bar('Hydrogen Fuel', v.h2)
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
            + shieldSectorReadouts(v.shieldFaces, v.shieldLevel)
            + bar('Shields', v.shieldLevel)
            + bar('Hull', v.hull)
            + '</div></div>'
            + annGrid(v.annunciators, v);
        }
      },
      {
        id: 'contract', title: 'Tracked Contract & Objectives', sub: () => 'MOBIGLAS', span: 'c6',
        render: s => contractBody(s.actor)
      },
      {
        id: 'salvage_power', title: 'Power Bus & Sector', sub: () => '9 SUBSYSTEMS', span: 'c6',
        render: s => powerGrid(s.vehicle && s.vehicle.power, s.vehicle) + locationBody(s.actor)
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
            cards.push('<div class="haz-card good"><div class="haz-icon">✓</div><div><div class="haz-t">ENVIRONMENT &amp; BIOMETRICS NOMINAL</div><div class="haz-s">Breathable air · Safe thermal range · BDL 0 (Sober)</div></div></div>');
          }
          return '<div class="hazard-strip">' + cards.join('') + '</div>';
        }
      },
      {
        id: 'vitals', title: 'Suit Biometrics & Vitals', sub: () => 'BIOMETRICS', span: 'c6',
        render: s => {
          const vit = (s.actor && s.actor.vitals) || {};
          return bar('Health', gPct(vit.health))
            + bar('Blood Oxygen (O₂)', gPct(vit.oxygen))
            + bar('Nutrition (Hunger)', gPct(vit.hunger))
            + bar('Hydration (Thirst)', gPct(vit.thirst))
            + '<div class="kv-grid g3">'
            + kv('Heart Rate', vit.heartRate ? num(vit.heartRate, 0) + ' BPM' : '—', 'accent')
            + kv('Body Temp', vit.tempC != null ? num(vit.tempC, 1) + ' °C' : '—')
            + kv('Gravity / Atm', num(vit.gravity, 2) + 'G · ' + num(vit.pressure, 2) + ' atm', 'sm')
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
    return String(p <= 5 ? Math.round(p * 1013.25) : Math.round(p)) + ' hPa';
  }
  function atmosphereLabel(a) {
    const env = (a && a.environment) || {};
    const vit = (a && a.vitals) || {};
    const L = (a && a.location) || [];
    if (env.breathable === true) return { t: 'SAFE', c: 'good' };
    if (env.breathable == null) return { t: '—', c: '' };
    const orbit = L.some(x => /orbit|space/i.test(x || ''));
    if (orbit || (vit.pressure != null && vit.pressure < 0.01)) return { t: 'VACUUM', c: 'warn' };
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
      + kv('Radiation', rad != null ? num(rad, 2) + ' R/s' : '—', (rad != null && rad > 0.15 ? 'warn ' : '') + 'sm')
      + kv('Gravity', vit.gravity != null ? num(vit.gravity, 2) + ' G' : '—', 'sm')
      + kv('Pressure', pressureHPa(vit.pressure), 'sm')
      + kv('Jurisdiction', a.jurisdiction || 'Unmonitored', 'sm')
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
      + kv('Blood Drug Level', vit.intoxication ? 'BDL ' + vit.intoxication : 'BDL 0', vit.intoxication ? 'warn sm' : 'good sm')
      + '</div>';
  }
  function seatSummaryBody(s) {
    const a = s.actor || {};
    const sid = seatIdentityFor(a);
    const role = seatLabel(a) || a.crewRole || '—';
    return '<div class="kv-grid">'
      + kv('Vehicle', sid ? sid.fullName : 'Ground Vehicle', 'accent sm')
      + kv('Manufacturer', sid ? sid.manufacturerFull : '—', 'sm')
      + kv('Seat', role, 'sm')
      + kv('Crew Role', a.crewRole ? zgRoleLabel(a.crewRole) : '—', 'sm')
      + kv('Operator Mode', a.operatorMode || '—', 'sm')
      + kv('Status', a.locomotion === 'SEATED' ? 'SEATED' : (a.locomotion || '—'), 'good sm')
      + '</div>'
      + '<div class="ct-empty" style="margin-top:8px">Star Citizen 5.0 telemetry reports seat-only data for this ground vehicle · Driver vitals &amp; environment shown live.</div>';
  }
  const GROUND_SEAT_PANELS = [
    { id: 'ground_seat', title: 'Vehicle Seat Active', sub: s => { const sid = seatIdentityFor(s.actor); return sid ? sid.manufacturer.toUpperCase() : 'GROUND'; }, span: 'c6', render: seatSummaryBody },
    { id: 'ground_env', title: 'Environment & Atmospheric Conditions', sub: () => 'SURFACE', span: 'c6', render: groundEnvBody },
    { id: 'ground_vitals', title: 'Driver Vitals', sub: () => 'BIOMETRICS', span: 'c6', render: driverVitalsBody },
    { id: 'location', title: 'Location, Jurisdiction & Law', sub: () => 'NAV', span: 'c6', render: s => locationBody(s.actor) },
    { id: 'contract', title: 'Tracked Contract & Objectives', sub: () => 'MOBIGLAS', span: 'c12', render: s => contractBody(s.actor) }
  ];
  function panelsFor(mode, snap) {
    if (mode === 'GROUND' && snap && groundSeatOnly(snap)) return GROUND_SEAT_PANELS;
    return MODE_PANELS[mode] || MODE_PANELS.ON_FOOT;
  }

  // ---------- Modular Layout Persistence ----------
  function layoutStorageKey(mode) { return 'zg_layout_v4_' + mode + (mode === 'GROUND' && lastSnap && groundSeatOnly(lastSnap) ? '_seat' : ''); }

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
      sec.className = 'panel ' + d.span + (animate ? ' entering' : '');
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
      if (subEl) subEl.textContent = d.sub ? d.sub(snap) : '';
      if (bodyEl) bodyEl.innerHTML = d.render(snap);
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
    const anns = (v && v.annunciators) || [];
    const stall = Boolean(ffb && ffb.stickShaker > 0.05);
    const majors = anns.filter(a => a.state === 'major' || a.state === 'major-flash');
    const flashMinors = anns.filter(a => a.state === 'minor-flash');

    if (!stall && !majors.length && !flashMinors.length) {
      el.hidden = true;
      return;
    }
    const labelMap = {
      MISL: 'MISSILE LOCK', HIT: 'HULL IMPACT', PROX: 'PROXIMITY',
      SHLD: 'SHIELD CRITICAL', COOL: 'OVERHEAT', PWR: 'POWER FAULT',
      THR: 'THRUSTER FAULT', WPN: 'WEAPON FAULT', QDRV: 'Q-DRIVE FAULT', RADR: 'RADAR FAULT'
    };
    const isCrit = stall || majors.length > 0;
    el.className = 'mc-banner' + (isCrit ? '' : ' warn-only');
    let html = '<span class="mc-lead">' + (isCrit ? 'MASTER WARNING' : 'MASTER CAUTION') + '</span>';
    if (stall) html += '<span class="mc-pill stall">STALL · FLIGHT ENVELOPE</span>';
    majors.forEach(a => { html += '<span class="mc-pill">' + esc(labelMap[a.name] || a.name) + '</span>'; });
    flashMinors.forEach(a => { html += '<span class="mc-pill">' + esc(labelMap[a.name] || a.name) + '</span>'; });
    el.innerHTML = html;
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
      qtPeek = false;
      qtPeakDistKm = 0;
      qtArrivalPulseUntil = Date.now() + 2600;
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
    const prog = (qtPeakDistKm > 0 && q.remainKm != null && qtPeakDistKm > q.remainKm)
      ? Math.max(12, Math.min(99, Math.round((1 - q.remainKm / qtPeakDistKm) * 100)))
      : (q.eta != null ? Math.max(20, Math.min(92, Math.round(100 - (q.eta / 65) * 100))) : 64);
    const sp = spdFmt(v.speed);
    $('qtShipName').textContent = v.name || '';
    $('qtDest').textContent = q.dest || 'QUANTUM DESTINATION';
    $('qtEta').textContent = etaFmt(q.eta);
    $('qtDist').textContent = distKmFmt(q.remainKm);
    $('qtFuel').textContent = pct(v.qtFuel);
    $('qtSpd').textContent = sp.v + ' ' + sp.u;
    $('qtBarFill').style.width = prog + '%';
    $('qtPctLbl').textContent = q.eta != null ? ('T-' + Math.round(q.eta) + 'S') : 'IN TRANSIT';
  }

  // ---------- Subtle Cockpit Caution Edge Pulse (Visual-Only, Zero Audio) ----------
  function updateCautionPulse(s) {
    const el = $('cautionPulse');
    if (!pulseOn) { el.className = ''; return; }
    const v = s.vehicle;
    const q = v && v.quantum;
    const ffb = s.forceFeedback;
    const anns = (v && v.annunciators) || [];
    const hasMajor = anns.some(a => a.state === 'major' || a.state === 'major-flash');
    const stall = Boolean(ffb && ffb.stickShaker > 0.05);
    const lowShield = v && v.shieldLevel != null && v.shieldLevel > 0 && v.shieldLevel < 0.25 && !(q && q.state === 'TRAVELING');
    const lowHull = v && v.hull != null && v.hull < 0.30;
    const qtReady = q && q.state !== 'TRAVELING' && q.spool >= 0.98 && q.calib >= 0.98;
    if (hasMajor || lowHull || stall) {
      el.className = 'crit';
    } else if (lowShield) {
      el.className = 'warn';
    } else if (qtReady || Date.now() < qtArrivalPulseUntil) {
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
      : (sid ? sid.fullName : (a ? 'EXO-SUIT TELEMETRY' : 'Waiting for Telemetry'));
    const L = (a && a.location) || [];
    const seatTxt = seatLabel(a);
    $('shipSub').textContent = (mode !== 'ON_FOOT' && (v || sid))
      ? [(v && v.manufacturer) || (sid && sid.manufacturer), seatTxt ? 'Seat: ' + seatTxt : '', a && a.operatorMode ? 'Op: ' + a.operatorMode : ''].filter(Boolean).join(' · ')
      : [a && a.jurisdiction ? a.jurisdiction : 'Local Star Citizen 5.0 Telemetry', L.length ? L[L.length - 1] : ''].filter(Boolean).join(' · ');

    const mm = $('mmBadge');
    if (mode !== 'ON_FOOT' && v && v.masterMode) {
      mm.style.display = 'inline-block';
      mm.textContent = v.masterMode === 'NAVIGATION' ? 'NAV' : v.masterMode;
      mm.className = 'badge ' + (v.masterMode === 'SCM' ? 'scm' : v.masterMode === 'STEALTH' ? 'stealth' : 'nav');
    } else {
      mm.style.display = 'none';
    }
    const modeNames = {
      SPACESHIP: 'PILOT',
      TURRET: 'TURRET',
      MINING: 'MINING',
      SALVAGE: 'SALVAGE',
      GROUND: 'GROUND',
      ON_FOOT: (a && a.locomotion === 'EVA') ? 'EVA' : 'SUIT'
    };
    $('modeBadge').textContent = modeNames[mode] || mode;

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

    const cs = (a && a.crimeStat) || 0;
    const csEl = $('topCS');
    csEl.className = 'persist-pill cs-pill ' + (cs === 0 ? 'cs-clean' : cs <= 2 ? 'cs-warn' : 'cs-crit');
    $('topCSVal').textContent = cs === 0 ? 'CS 0 · CLEAN' : 'CRIMESTAT ' + cs;

    // Status Chip & Demo Bar
    $('stDot').className = 'dot ' + (isDemo ? 'demo' : (s.status || 'offline'));
    $('stTxt').textContent = isDemo ? 'DEMO' : (s.status || 'OFFLINE').toUpperCase();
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
    $('ribVer').textContent = 'v' + (s.version || '4.0.4');

    // Modular Grid Build / Patch
    // v4.0.4: also rebuild when ground layout flips between seat-only and full vehicle
    const layoutSig = mode + (mode === 'GROUND' && groundSeatOnly(s) ? ':seat' : '');
    const modeChanged = layoutSig !== currentMode;
    if (modeChanged) {
      currentMode = layoutSig;
      rebuildGrid(mode, s, true);
      if (!$('addElPopover').hidden) renderAddPopover(mode);
    } else {
      patchGridBodies(mode, s);
    }

    updateMasterCaution(s);
    updateStandbyOverlay(s, isDemo, live);
    updateQuantumOverlay(s);
    updateCautionPulse(s);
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

  $('resetSessionBtn').addEventListener('click', async () => {
    try {
      await fetch('/api/session/reset', { method: 'POST' });
      const orig = $('resetSessionBtn').textContent;
      $('resetSessionBtn').textContent = 'Reset!';
      setTimeout(() => { $('resetSessionBtn').textContent = orig; }, 1200);
    } catch (_) {}
  });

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

  // Settings / About Modal
  const openModal = () => { $('aboutModal').hidden = false; };
  const closeModal = () => { $('aboutModal').hidden = true; };
  $('aboutBtn').addEventListener('click', openModal);
  $('alertSetupBtn').addEventListener('click', openModal);
  $('sbSettingsBtn').addEventListener('click', openModal);
  $('closeModal').addEventListener('click', closeModal);
  $('aboutModal').addEventListener('click', e => { if (e.target === $('aboutModal')) closeModal(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !$('aboutModal').hidden) { e.preventDefault(); closeModal(); }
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
  const stateUrl = activeScene ? ('/api/state?scene=' + encodeURIComponent(activeScene)) : '/api/state';
  fetch(stateUrl).then(r => r.json()).then(render).catch(() => {});
  function connect() {
    if (P.get('snap') === '1') return;
    if (es) es.close();
    const url = activeScene ? ('/events?scene=' + encodeURIComponent(activeScene)) : '/events';
    es = new EventSource(url);
    es.onmessage = ev => {
      try { render(JSON.parse(ev.data)); } catch (_) {}
    };
    es.onerror = () => {
      setTimeout(connect, 1800);
    };
  }
  if (P.get('demo') === '1' && !activeScene) {
    fetch('/api/demo?on=1', { method: 'POST' }).catch(() => {});
  }
  connect();
})();
