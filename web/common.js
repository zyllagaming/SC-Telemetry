function pct(x){if(x==null||isNaN(x))return '—';return Math.round(Math.max(0,Math.min(1,x))*100)+'%';}
function fmtNum(x){return Math.round(x).toLocaleString('en-US');}
function fmtSpeed(ms){if(ms>=10000){return {v:(ms/1000).toLocaleString('en-US',{maximumFractionDigits:0}),u:'km/s'};}return {v:fmtNum(ms),u:'m/s'};}
function setBar(id,x){const e=document.getElementById(id);if(!e)return;e.style.width=(x==null?0:Math.max(0,Math.min(1,x))*100)+'%';}
function connect(render){
  let es;
  const open=()=>{es=new EventSource('/events');es.onmessage=e=>{try{render(JSON.parse(e.data));}catch(err){console.error(err);}};
    es.onerror=()=>{es.close();render({status:'offline',source:'live',message:'Lost connection to the local ZG telemetry server. Is it still running?'});setTimeout(open,2000);};};
  open();
}

// ---------- v4.0.4: Universal SCItem seat identity parser ----------
// Star Citizen 5.0 often sends vehicle:null for ground vehicles and puts the
// vehicle identity in actor.seat, e.g. "TMBL_Cyclone_SCItem_Seat_Driver_1008097155150".
const ZG_MFG_CODES = {
  TMBL: { name: 'Tumbril', theme: 'tumbril' },
  GRIN: { name: 'Greycat', full: 'Greycat Industrial', theme: 'greycat' },
  DRAK: { name: 'Drake', full: 'Drake Interplanetary', theme: 'drake' },
  ORIG: { name: 'Origin', full: 'Origin Jumpworks', theme: 'origin' },
  RSI:  { name: 'RSI', full: 'Roberts Space Industries', theme: 'rsi' },
  ANVL: { name: 'Anvil', full: 'Anvil Aerospace', theme: 'anvil' },
  AEGS: { name: 'Aegis', full: 'Aegis Dynamics', theme: 'aegis' },
  CRUS: { name: 'Crusader', full: 'Crusader Industries', theme: 'crusader' },
  MISC: { name: 'MISC', theme: 'misc' },
  MRAI: { name: 'Mirai', theme: 'mirai' },
  ARGO: { name: 'Argo', full: 'Argo Astronautics', theme: 'argo' },
  CNOU: { name: 'Consolidated Outland', theme: 'cnou' },
  XNAA: { name: 'Aopoa', theme: 'aopoa' },
  AOPOA: { name: 'Aopoa', theme: 'aopoa' },
  ESPR: { name: 'Esperia', theme: 'esperia' },
  BANU: { name: 'Banu', theme: 'banu' },
  VNCL: { name: 'Vanduul', theme: 'generic' },
  KRIG: { name: 'Kruger', theme: 'generic' },
  GAMA: { name: 'Gatac', theme: 'gatac' }
};

// Ground vehicles & hoverbikes. Short/ambiguous tokens are underscore/space bounded
// so spaceships never false-match (e.g. RSI Constellation, MISC Razor).
const ZG_GROUND_RE = /(CYCLONE|TMBL|(^|[_\s])NOVA|STORM|URSA|NURSA|LYNX|(^|[_\s])PTV([_\s]|$)|(^|[_\s])STV([_\s]|$)|(^|[_\s])ROC(?!K)|(^|[_\s])MTC([_\s]|$)|MULE|DRAGONFLY|(^|[_\s])NOX([_\s]|$)|HOVERQUAD|(^|[_\s])X1([_\s]|$)|(^|[_\s])G12|PULSE|RANGER|BALLISTA|SPARTAN|CENTURION|(^|[_\s])ATLAS|(^|[_\s])GRIN|GROUND|BUGGY|ROVER|BIKE|(^|[_\s])CSV([_\s]|$)|TANK)/i;

function zgPrettyToken(t) {
  if (!t) return '';
  // Keep short codes / designations upper-case (STV, PTV, X1, AA, TR, XL, G12)
  if (/\d/.test(t) || /^(STV|PTV|ROC|MTC|CSV|TR|AA|MT|RC|RN|XL|LX)$/i.test(t)) return t.toUpperCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function zgRoleLabel(r) {
  if (!r) return '';
  const s = String(r).replace(/_+/g, ' ').trim();
  if (!s) return '';
  return s.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
}

// Returns { manufacturer, manufacturerCode, model, fullName, role, theme, isGround } or null.
function parseSeatIdentity(seat) {
  if (!seat || typeof seat !== 'string') return null;
  const raw = seat.trim();
  const m = raw.match(/^([A-Za-z0-9]+)_(.+)$/);
  if (!m) return null;
  const code = m[1].toUpperCase();
  const mfg = ZG_MFG_CODES[code];
  let rest = m[2];
  // Find the seat marker: SCItem_Seat, Cockpit_Seat, plain _Seat, or trailing _Seat
  const sm = rest.match(/^(.*?)_(?:SCItem_|Cockpit_)?Seat(?:_(.*))?$/i) || rest.match(/^(.*?)_Cockpit(?:_(.*))?$/i);
  if (!sm && !mfg) return null;
  let modelPart = sm ? sm[1] : rest;
  let tail = sm && sm[2] ? sm[2] : '';
  // Strip SCItem / Cockpit leftovers from the model
  modelPart = modelPart.replace(/_(SCItem|Cockpit)$/i, '');
  // Role: leading alpha words of the tail, dropping trailing numeric entity IDs
  const roleTokens = [];
  tail.split('_').forEach(t => { if (t && !/^\d+$/.test(t) && !/\d{4,}/.test(t)) roleTokens.push(t); });
  const modelTokens = modelPart.split('_').filter(t => t && !/^\d{4,}$/.test(t));
  if (!modelTokens.length) return null;
  const model = modelTokens.map(zgPrettyToken).join(' ');
  const manufacturer = mfg ? mfg.name : zgPrettyToken(code);
  const idStr = (code + '_' + modelPart).toUpperCase();
  return {
    manufacturer,
    manufacturerFull: mfg && mfg.full ? mfg.full : manufacturer,
    manufacturerCode: code,
    model,
    fullName: manufacturer + ' ' + model,
    role: zgRoleLabel(roleTokens.join(' ')),
    theme: mfg ? mfg.theme : 'generic',
    isGround: ZG_GROUND_RE.test(idStr) || code === 'TMBL',
    raw
  };
}

// Seat identity only when the player is actually seated and the seat names a vehicle.
function seatIdentityFor(a) {
  if (!a || !a.seat) return null;
  if (a.locomotion && a.locomotion !== 'SEATED') return null;
  return parseSeatIdentity(a.seat);
}

// Human readable seat label: parsed role, or a plain seat name, never the raw SCItem string.
function seatLabel(a) {
  if (!a || !a.seat) return '';
  const id = parseSeatIdentity(a.seat);
  if (id) return id.role || '';
  if (/SCItem|_Seat_/i.test(a.seat)) return '';
  return a.seat;
}

// ---------- v4.0.5 shared context resolver (dashboard + chyron) ----------
// A missing vehicle frame does not mean the player is on foot. Seated crew,
// passengers and ground-vehicle drivers (SC 5.0 often sends vehicle:null) are
// SEATED. Keeps locomotion, seat role, vehicle identity, vehicle telemetry
// availability and operator mode separate. Mirrors resolveContext in context.go.
function zgResolveContext(s) {
  s = s || {};
  const a = s.actor || null;
  const v = s.vehicle || null;
  const hasVehicle = Boolean(v && (v.name || v.className || v.type));
  const loco = (a && a.locomotion) || '';
  const seated = Boolean(a && (loco === 'SEATED' || (!loco && a.seat)));
  const op = (a && a.operatorMode) || '';
  const sid = seated ? seatIdentityFor(a) : null;
  const ctx = {
    locomotion: loco,
    seated,
    operatorMode: op,
    crewRole: (a && a.crewRole) || '',
    seatRole: seated ? (seatLabel(a) || (a.crewRole ? zgRoleLabel(a.crewRole) : '')) : '',
    hasVehicleTelemetry: hasVehicle,
    vehicleName: hasVehicle ? (v.name || v.className || '') : (sid ? sid.fullName : ''),
    vehicleFromSeat: !hasVehicle && Boolean(sid),
    seatIdentity: sid,
    ground: false,
    mode: 'ON_FOOT'
  };
  const g = s.game || {};
  if (g.state === 'FRONT_END' || g.state === 'LOADING') { ctx.mode = 'STANDBY'; return ctx; }
  if (s.turret || (a && (a.crewRole === 'GUNNER' || op === 'TURRET'))) { ctx.mode = 'TURRET'; return ctx; }
  if (loco === 'EVA') { ctx.mode = 'EVA'; return ctx; }
  if (hasVehicle) {
    const cls = ((v.className || '') + ' ' + (v.name || '')).toUpperCase();
    let ground = v.type === 'GROUND' || v.type === 'GRAVLEV' || v.type === 'BOAT';
    if (!v.type) ground = ZG_GROUND_RE.test(cls) || Boolean(a && ZG_GROUND_RE.test(a.seat || ''));
    ctx.ground = ground;
    // Mining / salvage only when the game reports that operator mode; a
    // mining-capable ship being flown is not necessarily mining.
    ctx.mode = op === 'MINING' ? 'MINING' : op === 'SALVAGE' ? 'SALVAGE' : (ground ? 'GROUND' : 'SPACESHIP');
    return ctx;
  }
  if (seated) {
    if (op === 'MINING') { ctx.mode = 'MINING'; ctx.ground = Boolean(sid && sid.isGround); return ctx; }
    if (op === 'SALVAGE') { ctx.mode = 'SALVAGE'; return ctx; }
    if ((sid && sid.isGround) || ZG_GROUND_RE.test(a.seat || '')) { ctx.mode = 'GROUND'; ctx.ground = true; return ctx; }
    ctx.mode = 'SEATED';
    return ctx;
  }
  ctx.mode = 'ON_FOOT';
  return ctx;
}

// Quantum travel progress: only from an observed starting distance. Returns
// null when progress cannot be known (render an indeterminate bar).
function zgQuantumProgress(peakKm, remainKm) {
  if (peakKm == null || remainKm == null || isNaN(peakKm) || isNaN(remainKm) || peakKm <= 0) return null;
  if (remainKm >= peakKm) return 0;
  return Math.max(0, Math.min(100, Math.round((1 - remainKm / peakKm) * 100)));
}

// ---------- v4.1.1 shared accurate display helpers (Expanded + Glance + On-Foot) ----------
// Missing values stay distinct; no invented units, zones or states.
function zgAtmosphereText(breathable) {
  if (breathable === true) return 'BREATHABLE';
  if (breathable === false) return 'UNBREATHABLE';
  return '—';
}
// The SDK does not specify a radiation unit, so none is appended.
function zgRadiationText(rad) {
  if (rad == null || typeof rad !== 'number' || !isFinite(rad)) return '—';
  return Number(rad).toFixed(2);
}
// Blood Drug Level is an ordinal level (0..3), never a percentage.
function zgBdlText(level) {
  if (level == null || typeof level !== 'number' || !isFinite(level)) return '—';
  return 'BDL ' + Math.round(level);
}
// Armistice is a zone flag only: outside an armistice zone says nothing about space.
function zgArmisticeText(arm) {
  if (arm === true) return 'Armistice zone';
  if (arm === false) return 'Outside armistice';
  return 'Unknown';
}
function zgJurisdictionText(j) {
  return j ? String(j) : 'None reported';
}
// Stick shaker is a stall warning cue, not a confirmed stall.
function zgStickShakerText() {
  return 'STICK SHAKER';
}

// ---------- v4.3.1: shared telemetry formatting and in-place DOM updates ----------
// Vertical speed: round first so values such as -0.01 never display as -0.0.
function zgVsiText(v, digits=1) {
  if (v == null || v === '' || !Number.isFinite(Number(v))) return '—';
  const n = Number(v);
  const text = n.toLocaleString('en-US', {maximumFractionDigits: digits, minimumFractionDigits: digits});
  if (Number(text.replace(/,/g, '')) === 0) return (0).toFixed(digits);
  return n > 0 ? '+' + text : text;
}

// CIG reports packet loss already in percent.
function zgPacketLossText(v) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
  return v.toFixed(1) + '%';
}

// Reconcile existing nodes instead of replacing the whole subtree on every SSE
// tick. This preserves running animations, focus, scroll and pointer targets.
function zgPatchHTML(el, html) {
  if (!el) return;
  html = String(html == null ? '' : html);
  const doc = el.ownerDocument;
  if (!doc || typeof doc.createElement !== 'function') {
    if (el.innerHTML !== html) el.innerHTML = html;
    return;
  }
  if (el._zgHTML === html) return;
  el._zgHTML = html;
  const tpl = doc.createElement('template');
  tpl.innerHTML = html;

  const sameKind = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName && a.namespaceURI === b.namespaceURI;
  const attr = (n, k) => n.nodeType === 1 ? n.getAttribute(k) : null;
  const keys = ['id', 'data-state-kind', 'data-map-sys', 'data-map-tab', 'data-vital-kind', 'data-shield-face'];
  function identity(n) {
    if (n.nodeType !== 1) return '';
    for (const k of keys) {
      const v = n.getAttribute(k);
      if (v != null) return k + '=' + v;
    }
    return '';
  }
  function compatible(a, b) {
    if (!a || !b || !sameKind(a, b)) return false;
    const ia = identity(a), ib = identity(b);
    return ia === ib;
  }
  function score(a, b) {
    if (!compatible(a, b)) return 0;
    if (a.nodeType !== 1) return a.nodeValue === b.nodeValue ? 3 : 1;
    if (identity(a)) return 6;
    const ca = attr(a, 'class') || '', cb = attr(b, 'class') || '';
    if (ca === cb) return 4;
    const fa = ca.split(/\s+/)[0], fb = cb.split(/\s+/)[0];
    if (fa && fa === fb) return 3;
    return 1;
  }
  function sync(a, b) {
    if (a.nodeType === 3 || a.nodeType === 8) {
      if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue;
      return;
    }
    if (a.nodeType !== 1) return;
    for (const p of Array.from(a.attributes)) {
      if (!b.hasAttributeNS(p.namespaceURI, p.localName || p.name)) {
        if (p.namespaceURI) a.removeAttributeNS(p.namespaceURI, p.localName);
        else a.removeAttribute(p.name);
      }
    }
    for (const p of Array.from(b.attributes)) {
      if (a.getAttributeNS(p.namespaceURI, p.localName || p.name) !== p.value) {
        if (p.namespaceURI) a.setAttributeNS(p.namespaceURI, p.name, p.value);
        else a.setAttribute(p.name, p.value);
      }
    }
    children(a, b);
  }
  function children(parent, next) {
    let cur = parent.firstChild;
    const desired = Array.from(next.childNodes);
    for (let i = 0; i < desired.length; i++) {
      const want = desired[i];
      if (!cur) {
        parent.appendChild(want);
        continue;
      }
      let sc = score(cur, want);
      if (sc < 4) {
        // Look ahead a little when a conditional alert/banner appears or disappears.
        let inserted = false;
        for (let j = i + 1, look = 0; j < desired.length && look < 4; j++, look++) {
          if (score(cur, desired[j]) >= 4 && score(cur, desired[j]) > sc) {
            parent.insertBefore(want, cur);
            inserted = true;
            break;
          }
        }
        if (inserted) continue;
        let candidate = cur.nextSibling, found = null;
        for (let look = 0; candidate && look < 4; look++, candidate = candidate.nextSibling) {
          const s = score(candidate, want);
          if (s >= 4 && s > sc) { found = candidate; break; }
        }
        if (found) {
          while (cur && cur !== found) {
            const gone = cur;
            cur = cur.nextSibling;
            parent.removeChild(gone);
          }
          sc = score(cur, want);
        }
      }
      if (cur && compatible(cur, want)) {
        sync(cur, want);
        cur = cur.nextSibling;
      } else {
        const gone = cur;
        if (gone) cur = gone.nextSibling;
        parent.insertBefore(want, gone);
        if (gone) parent.removeChild(gone);
      }
    }
    while (cur) {
      const gone = cur;
      cur = cur.nextSibling;
      parent.removeChild(gone);
    }
  }
  children(el, tpl.content);
}

// Web visibility applies to all dashboard balance-change readouts.
// The dedicated Session modal remains available on demand.
function zgShowWebDelta(s) {
  return !(s && s.session && s.session.webDelta === false);
}

// ---------- v4.4.0: Master Mode Badge (Glance + Expanded) ----------
function zgMasterModeBadgeInfo(s, mode) {
  const m = String(mode || '').toUpperCase();
  if (!m || m === 'ON_FOOT' || m === 'EVA' || m === 'STANDBY') {
    return { visible: false, text: '—', cls: 'mm-unknown', title: '' };
  }
  const v = s && s.vehicle;
  const raw = v && v.masterMode ? String(v.masterMode).toUpperCase().trim() : '';
  if (raw === 'SCM') {
    return { visible: true, text: 'SCM', cls: 'mm-scm', title: 'Master Mode: SCM (Standard Combat Mode)' };
  }
  if (raw === 'NAVIGATION' || raw === 'NAV') {
    return { visible: true, text: 'NAV', cls: 'mm-nav', title: 'Master Mode: NAV (Navigation Mode)' };
  }
  if (raw === 'STEALTH') {
    return { visible: true, text: 'STEALTH', cls: 'mm-stealth', title: 'Master Mode: STEALTH' };
  }
  return { visible: true, text: '—', cls: 'mm-unknown', title: 'Master Mode: Not reported / Unknown' };
}

// ---------- v4.4.1: Intentional weapon/shield shutdown in NAV ----------
function zgIsNav(v) {
  if (!v) return false;
  const badge = zgMasterModeBadgeInfo({ vehicle: v }, 'SPACESHIP');
  return badge.visible && badge.text === 'NAV';
}
function zgNavSuppressedAnn(v, a) {
  return Boolean(a && (a.name === 'WPN' || a.name === 'SHLD') && zgIsNav(v) &&
    (a.state === 'major' || a.state === 'major-flash' || a.state === 'minor' || a.state === 'minor-flash'));
}

// ---------- v4.4.0: On-Foot Vitals Thresholds & Original Animated Tiles ----------
// All color cutoffs below are APP THRESHOLDS (not game-reported severity states).
const ZG_VITALS_THRESHOLDS = {
  health:       { warn: 0.50, crit: 0.25 }, // <=25% crit (includes <=5% LOW HEALTH), <=50% warn
  oxygen:       { warn: 0.50, crit: 0.25 }, // <=25% crit, <=50% warn
  tempC:        { lowCrit: 33.0, lowWarn: 35.0, highWarn: 39.0, highCrit: 41.0 },
  heartRate:    { lowCrit: 40, lowWarn: 50, highWarn: 120, highCrit: 150 },
  intoxication: { warn: 1, crit: 2 } // BDL 0 normal, 1 warn, >=2 crit
};

function zgClassifyVital(kind, value) {
  if (value == null || typeof value !== 'number' || !Number.isFinite(value)) return 'unrep';
  const t = ZG_VITALS_THRESHOLDS;
  switch (kind) {
    case 'health':
      if (value <= t.health.crit) return 'crit';
      if (value <= t.health.warn) return 'warn';
      return 'normal';
    case 'oxygen':
      if (value <= t.oxygen.crit) return 'crit';
      if (value <= t.oxygen.warn) return 'warn';
      return 'normal';
    case 'tempC':
      if (value < t.tempC.lowCrit || value > t.tempC.highCrit) return 'crit';
      if (value < t.tempC.lowWarn || value > t.tempC.highWarn) return 'warn';
      return 'normal';
    case 'heartRate':
      if (value < t.heartRate.lowCrit || value > t.heartRate.highCrit) return 'crit';
      if (value < t.heartRate.lowWarn || value > t.heartRate.highWarn) return 'warn';
      return 'normal';
    case 'intoxication':
      if (value >= t.intoxication.crit) return 'crit';
      if (value >= t.intoxication.warn) return 'warn';
      return 'normal';
    default:
      return 'unrep';
  }
}

function zgEcgDurationSec(bpm) {
  if (bpm == null || typeof bpm !== 'number' || !Number.isFinite(bpm) || bpm <= 0) return null;
  const clamped = Math.max(30, Math.min(220, bpm));
  return Number((60 / clamped).toFixed(3));
}

function zgRenderVitalsTiles(vit, opts) {
  vit = vit || {};
  opts = opts || {};
  const compact = Boolean(opts.compact);
  const gRatio = g => {
    if (!g || g.cur == null || g.max == null || g.max <= 0) return null;
    const r = Number(g.cur) / Number(g.max);
    return Number.isFinite(r) ? Math.max(0, Math.min(1, r)) : null;
  };
  const validNum = x => typeof x === 'number' && Number.isFinite(x);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const hp = gRatio(vit.health);
  const o2 = gRatio(vit.oxygen);
  const temp = validNum(vit.tempC) ? vit.tempC : null;
  const hr = validNum(vit.heartRate) && vit.heartRate > 0 ? vit.heartRate : null;
  const intox = validNum(vit.intoxication) ? Math.max(0, Math.min(3, Math.round(vit.intoxication))) : null;

  const hpTone = zgClassifyVital('health', hp);
  const tempTone = zgClassifyVital('tempC', temp);
  const hrTone = zgClassifyVital('heartRate', hr);
  const o2Tone = zgClassifyVital('oxygen', o2);
  const intoxTone = zgClassifyVital('intoxication', intox);

  const C = 125.66; // 2 * pi * 20
  const ringOffset = r => r == null ? C : Number((C * (1 - Math.max(0, Math.min(1, r)))).toFixed(2));

  // 1. Health: ring gauge + original rounded medical cross
  const healthSvg =
    '<svg class="mg-vt-svg" viewBox="0 0 52 52" aria-hidden="true">' +
      '<circle class="vt-ring-bg" cx="26" cy="26" r="20" fill="none" stroke-width="4.2"/>' +
      '<circle class="vt-ring-fg" cx="26" cy="26" r="20" fill="none" stroke-width="4.2" stroke-linecap="round" ' +
        'stroke-dasharray="' + C + '" stroke-dashoffset="' + ringOffset(hp) + '" transform="rotate(-90 26 26)"/>' +
      '<g class="vt-ic-breathe">' +
        '<rect x="23.2" y="16.5" width="5.6" height="19" rx="1.6" fill="currentColor"/>' +
        '<rect x="16.5" y="23.2" width="19" height="5.6" rx="1.6" fill="currentColor"/>' +
      '</g>' +
    '</svg>';

  // 2. Body Temp: stylized small figure + graduated thermometer
  const tempNorm = temp == null ? 0 : Math.max(0, Math.min(1, (temp - 30) / 14));
  const mercH = Number((4 + tempNorm * 22).toFixed(1));
  const mercY = Number((35 - mercH).toFixed(1));
  const tempSvg =
    '<svg class="mg-vt-svg" viewBox="0 0 52 52" aria-hidden="true">' +
      // Small stylized human figure on left
      '<g fill="currentColor" opacity="0.86">' +
        '<circle cx="15.5" cy="14.5" r="3.4"/>' +
        '<path d="M11 21.5 C11 19.5 13 18.8 15.5 18.8 C18 18.8 20 19.5 20 21.5 L20.8 31.5 L18.5 31.8 L18.2 42 L15.9 42 L15.5 33.2 L15.1 42 L12.8 42 L12.5 31.8 L10.2 31.5 Z"/>' +
      '</g>' +
      // Graduated thermometer on right
      '<g stroke="currentColor" stroke-width="1.5" stroke-linecap="round" fill="none">' +
        '<line x1="25" y1="15" x2="28.5" y2="15" opacity="0.5"/>' +
        '<line x1="25" y1="21" x2="28.5" y2="21" opacity="0.5"/>' +
        '<line x1="25" y1="27" x2="28.5" y2="27" opacity="0.5"/>' +
        '<path d="M33.5 11 A3 3 0 0 1 39.5 11 V33.2 A5.8 5.8 0 1 1 33.5 33.2 Z" fill="rgba(255,255,255,0.04)"/>' +
      '</g>' +
      '<rect class="vt-ic-temp-col" x="35.1" y="' + mercY + '" width="2.8" height="' + mercH + '" rx="1.4" fill="currentColor"/>' +
      '<circle class="vt-ic-temp-bulb" cx="36.5" cy="38.2" r="3.6" fill="currentColor"/>' +
    '</svg>';

  // 3. Heart Rate: bracketed ECG monitor sweeping at actual BPM
  const ecgDur = zgEcgDurationSec(hr);
  const ecgStyle = ecgDur ? ' style="--ecg-dur:' + ecgDur + 's"' : '';
  const hrSvg =
    '<svg class="mg-vt-svg' + (ecgDur ? ' vt-ecg-live' : '') + '" viewBox="0 0 52 52" aria-hidden="true">' +
      '<path d="M10 13 H6 V39 H10 M42 13 H46 V39 H42" stroke="currentColor" stroke-width="1.8" fill="none" opacity="0.5" stroke-linecap="round"/>' +
      '<path class="vt-ecg-base" d="M10 27 H17 L20 22 L23 35 L27 15 L31 31 L34 27 H42" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.24" stroke-linejoin="round" stroke-linecap="round"/>' +
      '<path class="vt-ecg-trace" d="M10 27 H17 L20 22 L23 35 L27 15 L31 31 L34 27 H42" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>' +
    '</svg>';

  // 4. Blood O2: ring gauge + O2 monogram
  const o2Svg =
    '<svg class="mg-vt-svg" viewBox="0 0 52 52" aria-hidden="true">' +
      '<circle class="vt-ring-bg" cx="26" cy="26" r="20" fill="none" stroke-width="4.2"/>' +
      '<circle class="vt-ring-fg" cx="26" cy="26" r="20" fill="none" stroke-width="4.2" stroke-linecap="round" ' +
        'stroke-dasharray="' + C + '" stroke-dashoffset="' + ringOffset(o2) + '" transform="rotate(-90 26 26)"/>' +
      '<g class="vt-ic-o2">' +
        '<text x="23" y="30.5" text-anchor="middle" fill="currentColor" font-size="14" font-weight="800" font-family="var(--font-head)">O</text>' +
        '<text x="32.5" y="34" text-anchor="middle" fill="currentColor" font-size="9.5" font-weight="800" font-family="var(--font-head)">2</text>' +
      '</g>' +
    '</svg>';

  // 5. Intoxication: 0-3 level ring + angled capsule pill
  const intoxFrac = intox == null ? 0 : intox / 3;
  const intoxSvg =
    '<svg class="mg-vt-svg" viewBox="0 0 52 52" aria-hidden="true">' +
      '<circle class="vt-ring-bg" cx="26" cy="26" r="20" fill="none" stroke-width="4.2"/>' +
      '<circle class="vt-ring-fg" cx="26" cy="26" r="20" fill="none" stroke-width="4.2" stroke-linecap="round" ' +
        'stroke-dasharray="' + C + '" stroke-dashoffset="' + ringOffset(intoxFrac) + '" transform="rotate(-90 26 26)"/>' +
      '<g class="vt-ic-pill" transform="rotate(-38 26 26)">' +
        '<rect x="16" y="21.5" width="20" height="9" rx="4.5" fill="none" stroke="currentColor" stroke-width="2"/>' +
        '<path d="M26 21.5 H31.5 A4.5 4.5 0 0 1 31.5 30.5 H26 Z" fill="currentColor" opacity="0.82"/>' +
        '<line x1="26" y1="21.5" x2="26" y2="30.5" stroke="currentColor" stroke-width="1.6"/>' +
      '</g>' +
    '</svg>';

  function tile(kind, lbl, valTxt, unitTxt, tone, svgHtml, tip, extraStyle) {
    return (
      '<div class="mg-vt-tile vt-' + tone + '" data-vital-kind="' + kind + '" data-tone="' + tone + '" title="' + esc(tip) + '"' + (extraStyle || '') + '>' +
        '<div class="mg-vt-icon">' + svgHtml + '</div>' +
        '<div class="mg-vt-meta">' +
          '<div class="mg-vt-lbl">' + esc(lbl) + '</div>' +
          '<div class="mg-vt-val">' + esc(valTxt) + (unitTxt ? '<span class="mg-vt-u">' + esc(unitTxt) + '</span>' : '') + '</div>' +
        '</div>' +
      '</div>'
    );
  }

  const hpVal = hp != null ? Math.round(hp * 100) + '%' : 'Not reported';
  const tempVal = temp != null ? temp.toFixed(1) : 'Not reported';
  const hrVal = hr != null ? String(Math.round(hr)) : 'Not reported';
  const o2Val = o2 != null ? Math.round(o2 * 100) + '%' : 'Not reported';
  const intoxVal = intox != null ? 'BDL ' + intox + '/3' : 'Not reported';

  return (
    '<div class="mg-vitals-stack' + (compact ? ' compact' : '') + '">' +
      tile('health', 'HEALTH', hpVal, '', hpTone, healthSvg, 'Health · APP THRESHOLD: <=50% low, <=25% critical') +
      tile('tempC', 'BODY TEMP', tempVal, temp != null ? '°C' : '', tempTone, tempSvg, 'Body Temp · APP THRESHOLD: <35 or >39°C low, <33 or >41°C critical') +
      tile('heartRate', 'HEART RATE', hrVal, hr != null ? 'BPM' : '', hrTone, hrSvg, 'Heart Rate · APP THRESHOLD: <50 or >120 BPM warn, <40 or >150 BPM critical', ecgStyle) +
      tile('oxygen', 'BLOOD O₂', o2Val, '', o2Tone, o2Svg, 'Blood O₂ · APP THRESHOLD: <=50% low, <=25% critical') +
      tile('intoxication', 'INTOXICATION', intoxVal, '', intoxTone, intoxSvg, 'Intoxication (BDL 0–3) · APP THRESHOLD: BDL 1 warn, BDL 2–3 critical') +
      '<div class="mg-vt-tile mg-vt-unrep-row vt-unrep" data-vital-kind="stamina" data-tone="unrep" title="Stamina is not reported by the Star Citizen 5.0 Telemetry API">' +
        '<span class="mg-vt-lbl">STAMINA</span>' +
        '<span class="mg-vt-val">Not reported</span>' +
      '</div>' +
    '</div>'
  );
}

// ---------- v4.4.0: Seated Vehicle Power-State Display Controller ----------
// Driven strictly by VehiclePowerState.powerplants (s.vehicle.power.Powerplant).
// Never triggers when power is unreported or when not seated, so the display can never get stuck dark.
const ZG_POWER_BOOT_LINES = [
  'POWERPLANT BUS',
  'SHIELD ARRAY',
  'FLIGHT CONTROL',
  'QUANTUM DRIVE'
];

function zgCreatePowerController(opts) {
  opts = opts || {};
  const bootDurationMs = opts.bootDurationMs != null ? opts.bootDurationMs : 2000;
  const flickerDurationMs = opts.flickerDurationMs != null ? opts.flickerDurationMs : 750;
  let initialized = false;
  let lastReported = null;
  let phase = 'on'; // 'on' | 'offline' | 'booting' | 'flicker_off'
  let phaseStartMs = 0;

  function reset() {
    initialized = false;
    lastReported = null;
    phase = 'on';
    phaseStartMs = 0;
  }

  function update(snap, ctx, nowMs, reducedMotion) {
    nowMs = nowMs != null ? nowMs : Date.now();
    const reduced = Boolean(reducedMotion);
    const live = Boolean(snap && (snap.status === 'live' || snap.source === 'demo'));
    const mode = ctx && ctx.mode ? String(ctx.mode).toUpperCase() : 'ON_FOOT';
    const inVehicle = mode !== 'ON_FOOT' && mode !== 'EVA' && mode !== 'STANDBY';
    const v = snap && snap.vehicle;
    const hasPower = Boolean(v && v.power && typeof v.power.Powerplant === 'boolean');

    if (!live || !inVehicle || !hasPower) {
      reset();
      return { phase: 'on', progress: 1, stepIndex: ZG_POWER_BOOT_LINES.length, lines: ZG_POWER_BOOT_LINES };
    }

    const isOn = v.power.Powerplant === true;
    if (!initialized) {
      initialized = true;
      lastReported = isOn;
      phase = isOn ? 'on' : 'offline';
      phaseStartMs = nowMs;
    } else if (isOn !== lastReported) {
      lastReported = isOn;
      if (isOn) {
        phase = reduced ? 'on' : 'booting';
        phaseStartMs = nowMs;
      } else {
        phase = reduced ? 'offline' : 'flicker_off';
        phaseStartMs = nowMs;
      }
    }

    if (phase === 'booting') {
      const elapsed = Math.max(0, nowMs - phaseStartMs);
      if (reduced || elapsed >= bootDurationMs) {
        phase = 'on';
        return { phase: 'on', progress: 1, stepIndex: ZG_POWER_BOOT_LINES.length, lines: ZG_POWER_BOOT_LINES };
      }
      const progress = Math.max(0, Math.min(1, elapsed / bootDurationMs));
      const stepIndex = Math.min(ZG_POWER_BOOT_LINES.length, Math.floor(progress * ZG_POWER_BOOT_LINES.length));
      return { phase: 'booting', progress, stepIndex, lines: ZG_POWER_BOOT_LINES };
    }

    if (phase === 'flicker_off') {
      const elapsed = Math.max(0, nowMs - phaseStartMs);
      if (reduced || elapsed >= flickerDurationMs) {
        phase = 'offline';
        return { phase: 'offline', progress: 0, stepIndex: 0, lines: ZG_POWER_BOOT_LINES };
      }
      const progress = Math.max(0, Math.min(1, elapsed / flickerDurationMs));
      return { phase: 'flicker_off', progress, stepIndex: 0, lines: ZG_POWER_BOOT_LINES };
    }

    return {
      phase,
      progress: phase === 'on' ? 1 : 0,
      stepIndex: phase === 'on' ? ZG_POWER_BOOT_LINES.length : 0,
      lines: ZG_POWER_BOOT_LINES
    };
  }

  return { update, reset, getPhase: () => phase };
}
