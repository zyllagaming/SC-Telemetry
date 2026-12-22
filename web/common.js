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
