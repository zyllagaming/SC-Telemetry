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
  const keys = ['id', 'data-state-kind', 'data-map-sys', 'data-map-tab'];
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
