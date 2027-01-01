// ---------- ZG Telemetry Deck v4.3.0: Player-First Glance View & On-Foot mobiGlas ----------
// Clean 3-zone Cockpit Glance, Salvage Station-Keeping Glance, Ground/Seat-Only Glance,
// Crew Seated Glance, and smoked-glass On-Foot mobiGlas screen.
// Zero faked telemetry; missing fields stay distinct.
(function (global) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function validNum(x) {
    return x != null && typeof x === 'number' && !isNaN(x) && isFinite(x);
  }

  function num(x, d) {
    if (!validNum(x)) return '—';
    return Number(x).toFixed(d == null ? 0 : d);
  }

  function gRatio(g) {
    if (!g || !validNum(g.cur) || !validNum(g.max) || g.max <= 0) return null;
    return Math.max(0, Math.min(1, g.cur / g.max));
  }

  function pctText(r) {
    if (!validNum(r) || r < 0) return '—';
    return Math.round(Math.max(0, Math.min(1, r)) * 100) + '%';
  }

  function levelTone(r) {
    if (!validNum(r) || r < 0) return 'muted';
    if (r <= 0.25) return 'crit';
    if (r <= 0.40) return 'warn';
    return 'good';
  }

  function cardinal(deg) {
    if (!validNum(deg)) return '';
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const norm = ((deg % 360) + 360) % 360;
    return dirs[Math.round(norm / 45) % 8];
  }

  function fmtDistM(m) {
    if (!validNum(m)) return { v: '—', u: '' };
    if (Math.abs(m) >= 10000) return { v: (m / 1000).toFixed(1), u: 'km' };
    return { v: Math.round(m).toLocaleString('en-US'), u: 'm' };
  }

  function fmtSpeed(ms) {
    if (!validNum(ms)) return { v: '—', u: '' };
    if (Math.abs(ms) >= 10000) return { v: (ms / 1000).toFixed(1), u: 'km/s' };
    return { v: Math.round(ms).toLocaleString('en-US'), u: 'm/s' };
  }

  function fmtDriftSpeed(ms) {
    if (!validNum(ms)) return { v: '—', u: '' };
    if (Math.abs(ms) >= 10000) return { v: (ms / 1000).toFixed(1), u: 'km/s' };
    if (Math.abs(ms) < 20) return { v: Number(ms).toFixed(1), u: 'm/s' };
    return { v: Math.round(ms).toLocaleString('en-US'), u: 'm/s' };
  }

  function fmtETA(sec) {
    if (!validNum(sec) || sec < 0) return '—';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return m > 0 ? (m + 'm ' + (s < 10 ? '0' : '') + s + 's') : (s + 's');
  }

  function fmtDuration(ms) {
    if (!validNum(ms) || ms < 0) return '—';
    const totalSec = Math.floor(ms / 1000);
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (h > 0) return h + 'h ' + String(m).padStart(2, '0') + 'm';
    if (m > 0) return m + 'm ' + String(s).padStart(2, '0') + 's';
    return s + 's';
  }

  function fmtPressureHPa(atm) {
    if (!validNum(atm)) return '—';
    return Math.round(atm * 1013.25) + ' HPA';
  }

  function fmtUecDelta(v) {
    if (!validNum(v)) return '—';
    const n = Math.round(v);
    return (n >= 0 ? '+' : '-') + Math.abs(n).toLocaleString('en-US') + ' aUEC';
  }

  function computeSessionEarnings(s, nowMs) {
    const sess = (s && s.session) || null;
    const actor = (s && s.actor) || null;
    const delta = (sess && validNum(sess.uecDelta)) ? Math.round(sess.uecDelta) : null;
    const balance = (actor && validNum(actor.uecBalance)) ? Math.round(actor.uecBalance) : null;
    const refNow = validNum(nowMs) ? nowMs : Date.now();
    const durationMs = (sess && validNum(sess.startedAtMs) && sess.startedAtMs > 0)
      ? Math.max(0, refNow - sess.startedAtMs)
      : null;
    return {
      delta: delta,
      deltaText: delta != null ? fmtUecDelta(delta) : 'Not reported',
      tone: delta == null ? 'muted' : (delta > 0 ? 'good' : delta < 0 ? 'crit' : 'neutral'),
      balance: balance,
      balanceText: balance != null ? balance.toLocaleString('en-US') + ' aUEC' : '—',
      durationMs: durationMs,
      durationText: durationMs != null ? fmtDuration(durationMs) : '—'
    };
  }

  function glBar(label, ratio, toneOverride) {
    const has = validNum(ratio) && ratio >= 0;
    const w = has ? Math.round(Math.max(0, Math.min(1, ratio)) * 100) : 0;
    const tone = toneOverride || levelTone(ratio);
    return (
      '<div class="gl-bar-row">' +
        '<div class="gl-bar-head">' +
          '<span class="gl-bar-lbl">' + esc(label) + '</span>' +
          '<span class="gl-bar-val ' + tone + '">' + pctText(ratio) + '</span>' +
        '</div>' +
        '<div class="gl-bar-track"><div class="gl-bar-fill ' + tone + '" style="width:' + w + '%"></div></div>' +
      '</div>'
    );
  }

  // ---------- Original Inline SVG State Pictograms (theme-aware, zero hardcoded hex) ----------
  function svgWrap(inner) {
    return '<svg class="gl-st-svg" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
  }

  function knownStateIconInfo(kind, v) {
    const veh = v || null;
    switch (kind) {
      case 'gear': {
        const g = veh && veh.gear ? String(veh.gear).toUpperCase() : '';
        if (!g || g === 'UNSPECIFIED') {
          return {
            kind: 'gear', label: 'GEAR', status: 'Not reported', tone: 'unrep', reported: false,
            svg: svgWrap('<path d="M4 11h16" stroke-dasharray="2 2"/><circle cx="8" cy="17" r="2.2" stroke-opacity="0.6"/><circle cx="16" cy="17" r="2.2" stroke-opacity="0.6"/>')
          };
        }
        if (g === 'DEPLOYED') {
          return {
            kind: 'gear', label: 'GEAR', status: 'Down', tone: 'active', reported: true,
            svg: svgWrap('<path d="M3 9h18l-2 3H5z" fill="currentColor" fill-opacity="0.16"/><path d="M8 12v4M16 12v4"/><circle cx="8" cy="18" r="2.2"/><circle cx="16" cy="18" r="2.2"/>')
          };
        }
        if (g === 'RETRACTED') {
          return {
            kind: 'gear', label: 'GEAR', status: 'Up', tone: 'off', reported: true,
            svg: svgWrap('<path d="M3 11h18l-2 3H5z" fill="currentColor" fill-opacity="0.10"/><path d="M8 14h8" stroke-opacity="0.5"/>')
          };
        }
        if (g === 'DEPLOYING' || g === 'RETRACTING') {
          const arrow = g === 'DEPLOYING' ? '<path d="M12 13v6m-2-2 2 2 2-2"/>' : '<path d="M12 19v-6m-2 2 2-2 2 2"/>';
          return {
            kind: 'gear', label: 'GEAR', status: g === 'DEPLOYING' ? 'Lowering' : 'Raising', tone: 'trans', reported: true,
            svg: svgWrap('<path d="M4 9h16l-2 3H6z" fill="currentColor" fill-opacity="0.14"/>' + arrow)
          };
        }
        return {
          kind: 'gear', label: 'GEAR', status: g.toLowerCase(), tone: 'off', reported: true,
          svg: svgWrap('<path d="M4 10h16"/><circle cx="8" cy="17" r="2"/><circle cx="16" cy="17" r="2"/>')
        };
      }

      case 'vtol': {
        const vt = veh && veh.vtol ? String(veh.vtol).toUpperCase() : '';
        if (!vt || vt === 'UNSPECIFIED') {
          return {
            kind: 'vtol', label: 'VTOL', status: 'Not reported', tone: 'unrep', reported: false,
            svg: svgWrap('<rect x="5" y="7" width="4" height="7" rx="1" stroke-dasharray="2 2"/><rect x="15" y="7" width="4" height="7" rx="1" stroke-dasharray="2 2"/><path d="M9 10h6"/>')
          };
        }
        if (vt === 'DEPLOYED' || vt === 'ON' || vt === 'ACTIVE') {
          return {
            kind: 'vtol', label: 'VTOL', status: 'Active', tone: 'active', reported: true,
            svg: svgWrap('<rect x="4" y="5" width="4.5" height="8" rx="1.2" fill="currentColor" fill-opacity="0.18"/><rect x="15.5" y="5" width="4.5" height="8" rx="1.2" fill="currentColor" fill-opacity="0.18"/><path d="M8.5 9h7"/><path d="M6.2 15.5v3.5M17.8 15.5v3.5M4.5 17.5l1.7 1.8 1.8-1.8M16 17.5l1.8 1.8 1.7-1.8"/>')
          };
        }
        if (vt === 'RETRACTED' || vt === 'OFF' || vt === 'INACTIVE') {
          return {
            kind: 'vtol', label: 'VTOL', status: 'Off', tone: 'off', reported: true,
            svg: svgWrap('<rect x="4" y="9" width="6" height="4.5" rx="1.2" fill="currentColor" fill-opacity="0.10"/><rect x="14" y="9" width="6" height="4.5" rx="1.2" fill="currentColor" fill-opacity="0.10"/><path d="M10 11.2h4"/>')
          };
        }
        if (vt === 'DEPLOYING' || vt === 'RETRACTING' || vt === 'TRANSITIONING') {
          return {
            kind: 'vtol', label: 'VTOL', status: 'Transition', tone: 'trans', reported: true,
            svg: svgWrap('<path d="M5 7l4 4M19 7l-4 4"/><path d="M8 12h8"/><path d="M12 15v5m-2-2 2 2 2-2"/>')
          };
        }
        return {
          kind: 'vtol', label: 'VTOL', status: vt.toLowerCase(), tone: 'off', reported: true,
          svg: svgWrap('<rect x="5" y="8" width="4" height="6" rx="1"/><rect x="15" y="8" width="4" height="6" rx="1"/><path d="M9 11h6"/>')
        };
      }

      case 'doors': {
        const d = veh && veh.doors ? veh.doors : null;
        const o = d && d.open ? String(d.open).toUpperCase() : '';
        const l = d && d.lock && d.lock !== 'UNSPECIFIED' ? String(d.lock).toUpperCase() : '';
        if (!o || o === 'UNSPECIFIED') {
          return {
            kind: 'doors', label: 'DOORS', status: 'Not reported', tone: 'unrep', reported: false,
            svg: svgWrap('<rect x="5" y="4" width="14" height="16" rx="1.5" stroke-dasharray="2 2"/><path d="M12 4v16" stroke-opacity="0.5"/>')
          };
        }
        if (o === 'OPEN' || o === 'OPENED') {
          return {
            kind: 'doors', label: 'DOORS', status: l === 'LOCKED' ? 'Open · Lock' : 'Open', tone: 'warn', reported: true,
            svg: svgWrap('<path d="M4 5h4v14H4zM16 5h4v14h-4z" fill="currentColor" fill-opacity="0.18"/><path d="M10 12h4M10 9l-2 3 2 3M14 9l2 3-2 3"/>')
          };
        }
        if (o === 'OPENING' || o === 'CLOSING') {
          return {
            kind: 'doors', label: 'DOORS', status: o === 'OPENING' ? 'Opening' : 'Closing', tone: 'trans', reported: true,
            svg: svgWrap('<path d="M5 5h5v14H5zM14 5h5v14h-5z" fill="currentColor" fill-opacity="0.12"/><path d="M10 12h4"/>')
          };
        }
        // CLOSED
        if (l === 'LOCKED') {
          return {
            kind: 'doors', label: 'DOORS', status: 'Locked', tone: 'active', reported: true,
            svg: svgWrap('<rect x="5" y="4" width="14" height="16" rx="1.5" fill="currentColor" fill-opacity="0.12"/><rect x="9" y="11" width="6" height="5" rx="1" fill="currentColor" fill-opacity="0.25"/><path d="M10.2 11V9.5a1.8 1.8 0 0 1 3.6 0V11"/>')
          };
        }
        return {
          kind: 'doors', label: 'DOORS', status: l === 'UNLOCKED' ? 'Closed' : 'Closed', tone: 'off', reported: true,
          svg: svgWrap('<rect x="5" y="4" width="14" height="16" rx="1.5" fill="currentColor" fill-opacity="0.10"/><path d="M12 4v16"/>')
        };
      }

      case 'lights': {
        if (!veh || typeof veh.lights !== 'boolean') {
          return {
            kind: 'lights', label: 'LIGHTS', status: 'Not reported', tone: 'unrep', reported: false,
            svg: svgWrap('<path d="M13 7a5 5 0 0 0 0 10h2V7h-2z" stroke-dasharray="2 2"/>')
          };
        }
        if (veh.lights) {
          return {
            kind: 'lights', label: 'LIGHTS', status: 'On', tone: 'active', reported: true,
            svg: svgWrap('<path d="M12 7a5 5 0 0 0 0 10h2V7h-2z" fill="currentColor" fill-opacity="0.22"/><path d="M17 8l3-1.5M17 12h4M17 16l3 1.5"/>')
          };
        }
        return {
          kind: 'lights', label: 'LIGHTS', status: 'Off', tone: 'off', reported: true,
          svg: svgWrap('<path d="M12 7a5 5 0 0 0 0 10h2V7h-2z" fill="currentColor" fill-opacity="0.08"/><path d="M17 9l3 6M20 9l-3 6" stroke-opacity="0.5"/>')
        };
      }

      case 'quantum': {
        const q = veh && veh.quantum ? veh.quantum : null;
        const st = q && q.state ? String(q.state).toUpperCase() : '';
        if (!st || st === 'UNSPECIFIED') {
          return {
            kind: 'quantum', label: 'QUANTUM', status: 'Not reported', tone: 'unrep', reported: false,
            svg: svgWrap('<circle cx="12" cy="12" r="7" stroke-dasharray="2 3"/><circle cx="12" cy="12" r="2" stroke-opacity="0.5"/>')
          };
        }
        if (st === 'TRAVELING') {
          return {
            kind: 'quantum', label: 'QUANTUM', status: 'Quantum transit', tone: 'active', reported: true,
            svg: svgWrap('<circle cx="12" cy="12" r="7.5" fill="currentColor" fill-opacity="0.18"/><circle cx="12" cy="12" r="2.8" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>')
          };
        }
        if (st === 'ALIGNING' || st === 'CALIBRATING' || st === 'SPOOLING') {
          const lbl = st === 'SPOOLING' ? 'Spooling' : st === 'CALIBRATING' ? 'Calibrating' : 'Aligning';
          return {
            kind: 'quantum', label: 'QUANTUM', status: lbl, tone: 'trans', reported: true,
            svg: svgWrap('<circle cx="12" cy="12" r="7" stroke-dasharray="5 3"/><circle cx="12" cy="12" r="2.5"/><path d="M12 3v3M12 18v3"/>')
          };
        }
        if (st === 'READY') {
          return {
            kind: 'quantum', label: 'QUANTUM', status: 'Ready', tone: 'active', reported: true,
            svg: svgWrap('<circle cx="12" cy="12" r="7" fill="currentColor" fill-opacity="0.14"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M12 4v2M12 18v2M4 12h2M18 12h2"/>')
          };
        }
        if (st === 'COOLDOWN') {
          return {
            kind: 'quantum', label: 'QUANTUM', status: 'Cooldown', tone: 'warn', reported: true,
            svg: svgWrap('<path d="M12 5a7 7 0 1 1-6.2 10.2"/><path d="M12 9v3l2 2"/>')
          };
        }
        // OFF or IDLE
        return {
          kind: 'quantum', label: 'QUANTUM', status: st === 'OFF' ? 'Off' : 'Idle', tone: 'off', reported: true,
          svg: svgWrap('<circle cx="12" cy="12" r="6.5" stroke-opacity="0.65"/><circle cx="12" cy="12" r="1.8" fill="currentColor" fill-opacity="0.5"/>')
        };
      }

      case 'transformation': {
        const tr = veh && veh.transformation ? String(veh.transformation).toUpperCase() : '';
        if (!tr || tr === 'UNSPECIFIED') {
          return {
            kind: 'transformation', label: 'CONFIG', status: 'Not reported', tone: 'unrep', reported: false,
            svg: svgWrap('<path d="M12 4v16M12 9l-6 4M12 9l6 4" stroke-dasharray="2 2"/>')
          };
        }
        if (tr === 'DEPLOYED') {
          return {
            kind: 'transformation', label: 'CONFIG', status: 'Deployed', tone: 'active', reported: true,
            svg: svgWrap('<path d="M12 4l2 5 7 4-7 1-2 6-2-6-7-1 7-4z" fill="currentColor" fill-opacity="0.18"/>')
          };
        }
        if (tr === 'RETRACTED' || tr === 'STANDARD' || tr === 'DEFAULT') {
          return {
            kind: 'transformation', label: 'CONFIG', status: tr === 'RETRACTED' ? 'Retracted' : 'Standard', tone: 'off', reported: true,
            svg: svgWrap('<path d="M12 4l2.5 5 2 8-4.5-2-4.5 2 2-8z" fill="currentColor" fill-opacity="0.12"/>')
          };
        }
        return {
          kind: 'transformation', label: 'CONFIG', status: tr === 'DEPLOYING' ? 'Deploying' : tr === 'RETRACTING' ? 'Retracting' : tr.toLowerCase(), tone: 'trans', reported: true,
          svg: svgWrap('<path d="M12 5v14M7 10l-3 2 3 2M17 10l3 2-3 2"/>')
        };
      }

      case 'coupled': {
        if (!veh || typeof veh.coupled !== 'boolean') {
          return {
            kind: 'coupled', label: 'IFCS', status: 'Not reported', tone: 'unrep', reported: false,
            svg: svgWrap('<circle cx="12" cy="12" r="6" stroke-dasharray="2 2"/><path d="M12 8v4"/>')
          };
        }
        if (veh.coupled) {
          return {
            kind: 'coupled', label: 'IFCS', status: 'Coupled', tone: 'active', reported: true,
            svg: svgWrap('<path d="M12 4v14M8 8l4-4 4 4"/><circle cx="12" cy="16" r="3" fill="currentColor" fill-opacity="0.22"/>')
          };
        }
        return {
          kind: 'coupled', label: 'IFCS', status: 'Decoupled', tone: 'warn', reported: true,
          svg: svgWrap('<path d="M6 17L17 6M12 6h5v5"/><path d="M6 9l3 3" stroke-dasharray="2 2"/>')
        };
      }

      case 'masterMode': {
        const mm = veh && veh.masterMode ? String(veh.masterMode).toUpperCase() : '';
        if (!mm || mm === 'UNSPECIFIED') {
          return {
            kind: 'masterMode', label: 'MODE', status: 'Not reported', tone: 'unrep', reported: false,
            svg: svgWrap('<rect x="5" y="6" width="14" height="12" rx="2" stroke-dasharray="2 2"/>')
          };
        }
        if (mm === 'SCM') {
          return {
            kind: 'masterMode', label: 'MODE', status: 'SCM', tone: 'active', reported: true,
            svg: svgWrap('<circle cx="12" cy="12" r="6.5" fill="currentColor" fill-opacity="0.14"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/>')
          };
        }
        if (mm === 'NAV' || mm === 'NAVIGATION') {
          return {
            kind: 'masterMode', label: 'MODE', status: 'NAV', tone: 'active', reported: true,
            svg: svgWrap('<polygon points="12,3 17,19 12,15.5 7,19" fill="currentColor" fill-opacity="0.20"/>')
          };
        }
        return {
          kind: 'masterMode', label: 'MODE', status: mm, tone: 'active', reported: true,
          svg: svgWrap('<rect x="5" y="6" width="14" height="12" rx="2"/>')
        };
      }

      case 'landed': {
        if (!veh || typeof veh.landed !== 'boolean') {
          return {
            kind: 'landed', label: 'SURFACE', status: 'Not reported', tone: 'unrep', reported: false,
            svg: svgWrap('<path d="M4 18h16" stroke-dasharray="2 2"/><path d="M9 12l3-4 3 4" stroke-opacity="0.5"/>')
          };
        }
        if (veh.landed) {
          return {
            kind: 'landed', label: 'SURFACE', status: 'Landed', tone: 'active', reported: true,
            svg: svgWrap('<path d="M4 18h16"/><path d="M7 14l5-6 5 6z" fill="currentColor" fill-opacity="0.22"/><path d="M9 14v4M15 14v4"/>')
          };
        }
        return {
          kind: 'landed', label: 'SURFACE', status: 'In flight', tone: 'off', reported: true,
          svg: svgWrap('<path d="M4 19h16" stroke-opacity="0.35"/><path d="M8 12l4-6 4 6-4-1.5z" fill="currentColor" fill-opacity="0.16"/>')
        };
      }

      default:
        return { kind: String(kind), label: String(kind).toUpperCase(), status: 'Not reported', tone: 'unrep', reported: false, svg: svgWrap('') };
    }
  }

  const knownEnums = {
    gear: ['DEPLOYED', 'RETRACTED', 'DEPLOYING', 'RETRACTING'],
    vtol: ['DEPLOYED', 'ON', 'ACTIVE', 'RETRACTED', 'OFF', 'INACTIVE', 'DEPLOYING', 'RETRACTING', 'TRANSITIONING'],
    doors: ['OPEN', 'OPENED', 'CLOSED', 'OPENING', 'CLOSING'],
    quantum: ['OFF', 'IDLE', 'ALIGNING', 'SPOOLING', 'CALIBRATING', 'READY', 'TRAVELING', 'COOLDOWN'],
    transformation: ['DEPLOYED', 'RETRACTED', 'STANDARD', 'DEFAULT', 'DEPLOYING', 'RETRACTING'],
    masterMode: ['SCM', 'NAV', 'NAVIGATION', 'STEALTH']
  };
  function enumValue(v) {
    if (v == null || v === '') return '';
    const value = String(v).toUpperCase();
    return value === 'UNSPECIFIED' ? '' : value;
  }
  function stateIconInfo(kind, v) {
    const veh = v || {};
    const neutral = svgWrap('<circle cx="12" cy="12" r="9" stroke-dasharray="2 2"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.8.4-1 .9-1 1.7M12 16.5v.1"/>');
    if (kind === 'doors') {
      const d = veh.doors || {};
      const o = enumValue(d.open), l = enumValue(d.lock);
      let doorStatus, tone, svg = neutral;
      switch (o) {
        case '': doorStatus = 'Not reported'; tone = 'unrep'; break;
        case 'OPEN':
        case 'OPENED':
        case 'OPENING':
        case 'CLOSING':
        case 'CLOSED': {
          const base = knownStateIconInfo('doors', { doors: { open: o, lock: o === 'CLOSED' && l === 'LOCKED' ? 'LOCKED' : '' } });
          doorStatus = ({ OPEN: 'Open', OPENED: 'Open', OPENING: 'Opening', CLOSING: 'Closing', CLOSED: 'Closed' })[o];
          tone = base.tone;
          svg = base.svg;
          break;
        }
        default: doorStatus = 'Unknown'; tone = 'unrep';
      }
      let lockStatus;
      switch (l) {
        case '': lockStatus = 'Not reported'; break;
        case 'LOCKED': lockStatus = 'Locked'; break;
        case 'UNLOCKED': lockStatus = 'Unlocked'; break;
        default: lockStatus = 'Unknown';
      }
      return {
        kind: 'doors', label: 'DOORS', status: doorStatus, tone: tone,
        reported: Boolean(o || l), svg: svg,
        doorStatus: doorStatus, lockStatus: lockStatus,
        detail: (o || l) ? 'Lock: ' + lockStatus : ''
      };
    }
    const labels = { gear: 'GEAR', vtol: 'VTOL', quantum: 'QUANTUM', transformation: 'CONFIG', masterMode: 'MODE' };
    if (Object.prototype.hasOwnProperty.call(knownEnums, kind)) {
      const raw = kind === 'quantum' ? (veh.quantum && veh.quantum.state) : veh[kind];
      const value = enumValue(raw);
      if (!value || !knownEnums[kind].includes(value)) {
        return { kind: kind, label: labels[kind], status: value ? 'Unknown' : 'Not reported', tone: 'unrep', reported: Boolean(value), svg: neutral };
      }
      const copy = Object.assign({}, veh);
      if (kind === 'quantum') copy.quantum = Object.assign({}, veh.quantum, { state: value });
      else copy[kind] = value;
      if (kind === 'masterMode' && value === 'STEALTH') {
        return { kind: kind, label: 'MODE', status: 'STEALTH', tone: 'active', reported: true, svg: knownStateIconInfo('masterMode', { masterMode: 'SCM' }).svg };
      }
      const info = knownStateIconInfo(kind, copy);
      // Live interpretation per ship has not been verified; keep configuration neutral.
      if (kind === 'transformation' && info.tone !== 'trans') info.tone = 'off';
      return info;
    }
    return knownStateIconInfo(kind, v);
  }

  function buildStateIcons(v, kinds) {
    const list = kinds || ['gear', 'vtol', 'doors', 'lights', 'quantum', 'transformation', 'coupled', 'masterMode', 'landed'];
    return (
      '<div class="gl-state-grid">' +
        list.map(function (k) {
          const info = stateIconInfo(k, v);
          return (
            '<div class="gl-st-chip st-' + info.tone + '" data-state-kind="' + esc(info.kind) + '" title="' + esc(info.label + ': ' + info.status + (info.detail ? ' · ' + info.detail : '')) + '">' +
              info.svg +
              '<div class="gl-st-lbl">' + esc(info.label) + '</div>' +
              '<div class="gl-st-val">' + esc(info.status) + '</div>' +
              (info.detail ? '<div class="gl-st-detail">' + esc(info.detail) + '</div>' : '') +
            '</div>'
          );
        }).join('') +
      '</div>'
    );
  }

  // Exception-first alert computation (includes steady minor warnings!)
  let alertDrawerOpen = false;

  function collectAlerts(s, ctx) {
    const v = s.vehicle || null;
    const a = s.actor || null;
    const vit = (a && a.vitals) || {};
    const env = (a && a.environment) || {};
    const ffb = s.forceFeedback || {};
    const crits = [];
    const warns = [];
    const GAME = 'game';
    const APP = 'app';

    if (ffb.stickShaker != null && ffb.stickShaker > 0.05) {
      crits.push({ text: zgStickShakerText(), src: GAME });
    }

    const labelMap = {
      PWR: 'POWER', WPN: 'WEAPONS', THR: 'THRUSTERS', SHLD: 'SHIELDS',
      PROX: 'PROXIMITY', QDRV: 'QUANTUM DRIVE', RADR: 'RADAR',
      MISL: 'MISSILE LOCK', COOL: 'COOLING', HIT: 'HULL HIT',
      TEMP: 'OVERHEAT', FUEL: 'FUEL', HULL: 'HULL'
    };
    const anns = (v && Array.isArray(v.annunciators)) ? v.annunciators : [];
    for (let i = 0; i < anns.length; i++) {
      const an = anns[i];
      if (!an || !an.state || zgNavSuppressedAnn(v, an)) continue;
      const nice = labelMap[an.name] || an.name;
      if (an.state === 'major' || an.state === 'major-flash') {
        crits.push({ text: nice + ' WARNING', src: GAME });
      } else if (an.state === 'minor' || an.state === 'minor-flash') {
        warns.push({ text: nice + ' CAUTION', src: GAME });
      }
    }

    if (v) {
      if (validNum(v.hull) && v.hull <= 0.25) crits.push({ text: 'HULL CRITICAL ' + pctText(v.hull), src: APP });
      else if (validNum(v.hull) && v.hull <= 0.50) warns.push({ text: 'HULL DAMAGED ' + pctText(v.hull), src: APP });
      if (!zgIsNav(v) && validNum(v.shieldLevel) && v.shieldLevel <= 0.20) warns.push({ text: 'SHIELDS LOW ' + pctText(v.shieldLevel), src: APP });
      if (validNum(v.h2) && v.h2 <= 0.15) warns.push({ text: 'HYDROGEN LOW ' + pctText(v.h2), src: APP });
      if (validNum(v.qtFuel) && v.qtFuel <= 0.15) warns.push({ text: 'QUANTUM FUEL LOW ' + pctText(v.qtFuel), src: APP });
    }

    const hp = gRatio(vit.health);
    const o2 = gRatio(vit.oxygen);
    if (hp != null && hp <= 0.25) crits.push({ text: 'LOW HEALTH ' + pctText(hp), src: APP });
    else if (hp != null && hp <= 0.50) warns.push({ text: 'HEALTH ' + pctText(hp), src: APP });
    if (o2 != null && o2 <= 0.25) crits.push({ text: 'OXYGEN CRITICAL ' + pctText(o2), src: APP });
    else if (o2 != null && o2 <= 0.40) warns.push({ text: 'OXYGEN LOW ' + pctText(o2), src: APP });
    if (ctx.mode === 'ON_FOOT' || ctx.mode === 'EVA') {
      if (env.breathable === false) warns.push({ text: 'UNBREATHABLE ATMOSPHERE', src: GAME });
      if (validNum(env.extTempC) && (env.extTempC < -20 || env.extTempC > 50)) {
        warns.push({ text: (env.extTempC < -20 ? 'EXTREME COLD ' : 'EXTREME HEAT ') + num(env.extTempC, 0) + '°C', src: APP });
      }
      if (validNum(env.radiation) && env.radiation > 0.15) {
        warns.push({ text: 'RADIATION ' + num(env.radiation, 2), src: APP });
      }
      if (validNum(vit.intoxication) && vit.intoxication >= 1) {
        warns.push({ text: 'INTOXICATION ' + zgBdlText(vit.intoxication), src: GAME });
      }
    }

    return { crits: crits, warns: warns };
  }

  function alertShell(tone, mainHtml, metaHtml, list) {
    const expandable = Array.isArray(list) && list.length > 1;
    let head = '';
    if (expandable) {
      head =
        '<button type="button" class="gl-alert-bar gl-alert-toggle ' + tone + '" data-act="alerts" aria-expanded="' + (alertDrawerOpen ? 'true' : 'false') + '">' +
          '<span class="gl-alert-main">' + mainHtml + '</span>' +
          metaHtml +
          '<span class="gl-alert-chev">' + (alertDrawerOpen ? '▴' : '▾') + '</span>' +
        '</button>';
    } else {
      head =
        '<div class="gl-alert-bar ' + tone + '">' +
          '<span class="gl-alert-main">' + mainHtml + '</span>' +
          metaHtml +
        '</div>';
    }
    let drawer = '';
    if (expandable) {
      drawer =
        '<div id="glAlertDrawer"' + (alertDrawerOpen ? '' : ' hidden') + ' class="gl-alert-drawer">' +
          list.map(function (it) {
            const srcTxt = it.src === 'game' ? 'GAME REPORTED' : 'APP THRESHOLD';
            const lvl = it.lvl || tone;
            return '<div class="gl-alert-item ' + lvl + '"><span class="gl-ai-txt">' + esc(it.text) + '</span><span class="gl-ai-src">' + srcTxt + '</span></div>';
          }).join('') +
        '</div>';
    }
    return '<div class="gl-alert-wrap">' + head + drawer + '</div>';
  }

  function buildAlertBanner(s, ctx, opts) {
    if (opts && opts.bridgeConnected === false) {
      return alertShell('crit', '! BRIDGE CONNECTION LOST', '<span class="gl-alert-meta">Reconnecting to local telemetry bridge…</span>', null);
    }
    if (s.status === 'stale') {
      return alertShell('warn', '! TELEMETRY STALE', '<span class="gl-alert-meta">No new game frames received</span>', null);
    }
    const al = collectAlerts(s, ctx);
    const list = al.crits.map(function (x) { return { text: x.text, src: x.src, lvl: 'crit' }; })
      .concat(al.warns.map(function (x) { return { text: x.text, src: x.src, lvl: 'warn' }; }));
    if (!list.length) {
      return alertShell('ok', '✓ ALL REPORTED SYSTEMS NOMINAL', '', null);
    }
    const tone = al.crits.length ? 'crit' : 'warn';
    const noun = al.crits.length ? 'warning' : 'caution';
    let meta = '';
    if (list.length > 1) {
      meta = '<span class="gl-alert-meta">' + list.length + ' active · ' + (alertDrawerOpen ? 'hide list' : 'show all') + '</span>';
    } else {
      meta = '<span class="gl-alert-meta">1 active ' + noun + ' · ' + (list[0].src === 'game' ? 'game reported' : 'app threshold') + '</span>';
    }
    return alertShell(tone, '! ' + esc(list[0].text), meta, list);
  }

  function toggleAlertDrawer() {
    alertDrawerOpen = !alertDrawerOpen;
    return alertDrawerOpen;
  }

  function buildObjectiveCard(a, compactLabel) {
    const c = a && a.contract;
    const hdr = compactLabel || 'CURRENT OBJECTIVE';
    if (!c || (!c.title && !c.objective)) {
      return (
        '<section class="gl-card gl-obj-card">' +
          '<div class="gl-obj-left">' +
            '<div class="gl-sec-lbl">' + esc(hdr) + '</div>' +
            '<div class="gl-obj-title muted">No mission tracked</div>' +
            '<div class="gl-obj-sub">Objectives are tracked via the Contract Manager app</div>' +
          '</div>' +
        '</section>'
      );
    }
    const prog = (c.total && c.total > 0) ? (c.done + ' / ' + c.total) : '';
    return (
      '<section class="gl-card gl-obj-card">' +
        '<div class="gl-obj-left">' +
          '<div class="gl-sec-lbl">' + esc(hdr) + '</div>' +
          '<div class="gl-obj-title">' + esc(c.objective || c.title) + '</div>' +
          '<div class="gl-obj-sub">' + esc(c.objective && c.title ? c.title : 'Tracked contract') + '</div>' +
        '</div>' +
        (prog ? '<div class="gl-obj-prog">' + esc(prog) + '</div>' : '') +
      '</section>'
    );
  }

  function buildFooter() {
    return (
      '<footer class="gl-footer">' +
        '<div class="gl-footer-links">' +
          '<button type="button" class="gl-foot-btn" data-act="diag">Diagnostics</button>' +
          '<span class="gl-dot-sep">·</span>' +
          '<button type="button" class="gl-foot-btn" data-act="session">Session</button>' +
          '<span class="gl-dot-sep">·</span>' +
          '<button type="button" class="gl-foot-btn" data-act="map">Map</button>' +
          '<span class="gl-dot-sep">·</span>' +
          '<button type="button" class="gl-foot-btn" data-act="expanded">Expanded</button>' +
        '</div>' +
        '<div class="gl-footer-tag">SC 5.0 / ZG</div>' +
      '</footer>'
    );
  }

  function reportedAltitude(x) {
    return validNum(x) && x < 1000000;
  }

  function altitudeReadout(kind, value) {
    if (!reportedAltitude(value)) return '';
    const asl = kind === 'asl';
    const label = asl ? 'ALT ASL' : 'RADAR ALT (AGL)';
    const title = asl ? 'Altitude above sea level' : 'Radar altitude above terrain';
    const text = Number(value).toLocaleString('en-US', { maximumFractionDigits: 0, minimumFractionDigits: 0 });
    return '<div id="glAlt-' + kind + '" class="gl-metric gl-altitude gl-alt-' + kind + '" title="' + title + '">' +
      '<div class="gl-m-lbl">' + label + '</div>' +
      '<div class="gl-m-val"><span>' + esc(text) + '</span><span class="gl-m-u">m</span></div>' +
      '</div>';
  }

  function shieldTone(v) {
    if (!v) return 'muted';
    const tone = levelTone(v.shieldLevel);
    return zgIsNav(v) && (tone === 'warn' || tone === 'crit') ? 'muted' : tone;
  }

  function shieldSummaryLabel(v) {
    const off = zgIsNav(v) && ((v.power && (v.power['Shield Gen'] === false || v.power['Shield Emit'] === false)) ||
      (Array.isArray(v.annunciators) && v.annunciators.some(a => zgNavSuppressedAnn(v, a) && a.name === 'SHLD')));
    return off ? '<span title="Off in NAV">SHIELDS</span>' : 'SHIELDS';
  }

  function secondaryAltitudes(v) {
    v = v || {};
    const html = altitudeReadout('asl', v.altitude) + altitudeReadout('agl', v.radarAlt);
    return html ? '<div id="glSecondaryAltitudes" class="gl-secondary-altitudes">' + html + '</div>' : '';
  }

  // ---------- 1. SALVAGE STATION-KEEPING GLANCE ----------
  function renderSalvageGlanceBody(s, ctx, opts) {
    const v = s.vehicle || {};
    const a = s.actor || {};
    const c = a.contract || null;
    const drift = fmtDriftSpeed(v.speed);
    const hdgText = validNum(v.heading)
      ? String(Math.round(((v.heading % 360) + 360) % 360)).padStart(3, '0') + '° ' + cardinal(v.heading)
      : 'HDG —';

    // Contract Hero
    let contractHtml = '';
    if (c && (c.title || c.objective)) {
      const hasProg = validNum(c.total) && c.total > 0;
      const done = validNum(c.done) ? c.done : 0;
      const ratio = hasProg ? Math.max(0, Math.min(1, done / c.total)) : null;
      const fillW = ratio != null ? Math.round(ratio * 100) : 0;
      contractHtml =
        '<section class="gl-card gl-salv-contract">' +
          '<div class="gl-salv-c-top">' +
            '<div class="gl-salv-c-meta">' +
              '<div class="gl-sec-lbl">TRACKED CONTRACT' + (c.giver ? ' · ' + esc(c.giver.toUpperCase()) : '') + '</div>' +
              '<div class="gl-salv-c-title">' + esc(c.title || c.objective) + '</div>' +
              (c.objective && c.title ? '<div class="gl-salv-c-obj">' + esc(c.objective) + '</div>' : '') +
            '</div>' +
            (hasProg ? '<div class="gl-salv-c-count" title="Completed objectives">' + esc(done + ' / ' + c.total) + '<div class="gl-salv-c-count-lbl">objectives</div></div>' : '') +
          '</div>' +
          (hasProg
            ? '<div class="gl-salv-prog-track"><div class="gl-salv-prog-fill" style="width:' + fillW + '%"></div></div>'
            : '') +
        '</section>';
    } else {
      contractHtml =
        '<section class="gl-card gl-salv-contract gl-salv-contract-empty">' +
          '<div class="gl-sec-lbl">TRACKED CONTRACT</div>' +
          '<div class="gl-salv-c-title muted">No contract currently tracked</div>' +
          '<div class="gl-salv-c-obj">Track a contract in the mobiGlas Contract Manager · SC 5.0 does not report scraper or cargo fill</div>' +
        '</section>';
    }

    // Coupled & ESP honest status pills
    const coupledText = v.coupled === true ? 'COUPLED' : v.coupled === false ? 'DECOUPLED' : 'COUPLED N/R';
    const coupledCls = v.coupled === true ? 'good' : v.coupled === false ? 'warn' : 'muted';
    const esp = v.ifcs && v.ifcs.esp ? v.ifcs.esp : null;
    const espText = esp ? (esp.act ? 'ESP ON' : esp.en ? 'ESP STBY' : 'ESP OFF') : 'ESP N/R';
    const espCls = esp ? (esp.act ? 'good' : 'muted') : 'muted';

    // Vehicle Condition SVG
    const condSvg = global.ZG_VEHICLES.renderConditionSVG({
      vehicle: v,
      fallbackName: ctx.vehicleName,
      faces: v.shieldFaces,
      level: v.shieldLevel,
      isGround: false,
      seatOnly: false
    });
    const hullText = pctText(v.hull);
    const shText = pctText(v.shieldLevel);
    const activeCautions = (Array.isArray(v.annunciators) ? v.annunciators : []).filter(function (an) {
      return an && !zgNavSuppressedAnn(v, an) && (an.state === 'minor' || an.state === 'minor-flash' || an.state === 'major' || an.state === 'major-flash');
    });
    const cautionRow = activeCautions.length
      ? '<div class="gl-salv-anns">' + activeCautions.map(function (an) {
          const isMaj = an.state.indexOf('major') === 0;
          return '<span class="gl-salv-ann ' + (isMaj ? 'crit' : 'warn') + '">' + esc(an.name) + (isMaj ? ' WARN' : ' CAUTION') + '</span>';
        }).join('') + '</div>'
      : '';

    // Session Earnings
    const earn = computeSessionEarnings(s);

    return (
      '<div class="gl-shell gl-salvage" data-screen="salvage">' +
        buildAlertBanner(s, ctx, opts) +
        contractHtml +
        '<div class="gl-zones-3 gl-salv-zones">' +
          '<section class="gl-card gl-zone-drift">' +
            '<div class="gl-sec-lbl">STATION-KEEPING</div>' +
            '<div class="gl-drift-hero">' +
              '<div class="gl-m-lbl" title="Reported ship speed">SHIP SPEED</div>' +
              '<div class="gl-drift-val">' + esc(drift.v) + '<span class="gl-m-u">' + esc(drift.u) + '</span></div>' +
            '</div>' +
            '<div class="gl-salv-ifcs-row">' +
              '<span class="gl-salv-pill ' + coupledCls + '">' + esc(coupledText) + '</span>' +
              '<span class="gl-salv-pill ' + espCls + '">' + esc(espText) + '</span>' +
            '</div>' +
            '<div id="glSalvAlt-asl" class="gl-metric gl-alt-secondary gl-alt-slot-asl">' + altitudeReadout('asl', v.altitude) + '</div>' +
            '<div id="glSalvAlt-agl" class="gl-metric gl-alt-secondary gl-alt-slot-agl">' + altitudeReadout('agl', v.radarAlt) + '</div>' +
            '<div class="gl-hdg-row">' +
              '<div class="gl-hdg">' + esc(hdgText) + '</div>' +
              '<div class="gl-sub-chips">SALVAGE MODE</div>' +
            '</div>' +
          '</section>' +

          '<section class="gl-card gl-zone-cond">' +
            '<div class="gl-sec-lbl">SHIP CONDITION</div>' +
            condSvg.html +
            '<div class="gl-cond-summary">' +
              '<span>HULL <b class="' + levelTone(v.hull) + '">' + esc(hullText) + '</b></span>' +
              '<span class="gl-dot-sep">·</span>' +
              '<span>' + shieldSummaryLabel(v) + ' <b class="' + shieldTone(v) + '">' + esc(shText) + '</b></span>' +
            '</div>' +
            cautionRow +
          '</section>' +

          '<section class="gl-card gl-zone-earn">' +
            '<div class="gl-sec-lbl">SESSION &amp; SYSTEMS</div>' +
            '<div class="gl-earn-box">' +
              (zgShowWebDelta(s) ?
                '<div class="gl-earn-lbl">NET aUEC CHANGE</div>' +
                '<div class="gl-earn-val ' + earn.tone + '" title="End balance minus starting balance, including purchases and transfers">' + esc(earn.deltaText) + '</div>' : '') +
              '<div class="gl-earn-sub">Balance: ' + esc(earn.balanceText) + '</div>' +
              '<div class="gl-earn-sub">Since app start/reset: ' + esc(earn.durationText) + '</div>' +
            '</div>' +
            '<div class="gl-bars-wrap">' +
              glBar('HYDROGEN', v.h2) +
              glBar('QUANTUM', v.qtFuel) +
            '</div>' +
            buildStateIcons(v, ['gear', 'doors', 'lights', 'coupled', 'quantum', 'masterMode']) +
            '<button type="button" class="gl-sys-link" data-act="expanded">SYSTEMS ›</button>' +
          '</section>' +
        '</div>' +
      '</div>'
    );
  }

  // ---------- 2. COCKPIT GLANCE (Spaceship / Mining / Turret / Quantum) ----------
  function renderCockpitGlanceBody(s, ctx, opts) {
    const v = s.vehicle || {};
    const a = s.actor || {};
    const sp = fmtSpeed(v.speed);
    const vsi = validNum(v.vsi) ? v.vsi : null;
    const vsiCls = vsi == null ? '' : (vsi > 0.4 ? 'pos' : vsi < -0.4 ? 'neg' : '');
    const hdgText = validNum(v.heading)
      ? String(Math.round(((v.heading % 360) + 360) % 360)).padStart(3, '0') + '° ' + cardinal(v.heading)
      : 'HDG —';
    const coupledTxt = v.coupled === true ? 'COUPLED' : v.coupled === false ? 'DECOUPLED' : '';
    const gearChip = v.landed === true ? 'LANDED' : (v.gear === 'DEPLOYED' ? 'GEAR DOWN' : v.gear === 'RETRACTED' ? 'GEAR UP' : '');
    const flightFoot = [coupledTxt, gearChip].filter(Boolean).join(' · ') || 'FLIGHT INSTRUMENTS';

    const q = v.quantum || {};
    const qtState = String(q.state || '').toUpperCase();
    const qtActive = qtState === 'TRAVELING';

    let zone1Title = 'FLIGHT';
    let zone1Body = '';
    if (qtActive) {
      zone1Title = 'QUANTUM TRANSIT';
      zone1Body =
        '<div class="gl-metric">' +
          '<div class="gl-m-lbl">DESTINATION</div>' +
          '<div class="gl-m-val sm accent">' + esc(q.dest || 'UNKNOWN') + '</div>' +
        '</div>' +
        '<div class="gl-metric">' +
          '<div class="gl-m-lbl">REMAINING</div>' +
          '<div class="gl-m-val">' + (validNum(q.remainKm) ? Math.round(q.remainKm).toLocaleString('en-US') : '—') + '<span class="gl-m-u">' + (validNum(q.remainKm) ? 'km' : '') + '</span></div>' +
        '</div>' +
        '<div class="gl-metric">' +
          '<div class="gl-m-lbl">ESTIMATED TIME</div>' +
          '<div class="gl-m-val">' + esc(fmtETA(q.eta)) + '</div>' +
        '</div>' +
        '<div class="gl-hdg-row">' +
          '<div class="gl-hdg">' + esc(hdgText) + '</div>' +
          '<div class="gl-sub-chips">QUANTUM LOCKED</div>' +
        '</div>';
    } else {
      if (ctx.mode === 'MINING') zone1Title = 'MINING FLIGHT';
      else if (ctx.mode === 'TURRET') zone1Title = 'TURRET STATION';
      zone1Body =
        '<div id="glFlightSpeed" class="gl-metric">' +
          '<div class="gl-m-lbl">SPEED</div>' +
          '<div class="gl-m-val">' + esc(sp.v) + '<span class="gl-m-u">' + esc(sp.u) + '</span></div>' +
        '</div>' +
        altitudeReadout('asl', v.altitude) +
        altitudeReadout('agl', v.radarAlt) +
        '<div id="glFlightVSI" class="gl-metric">' +
          '<div class="gl-m-lbl">VERTICAL SPEED</div>' +
          '<div class="gl-m-val ' + vsiCls + '">' + (vsi != null ? zgVsiText(vsi, 1) : '—') + '<span class="gl-m-u">' + (vsi != null ? 'm/s' : '') + '</span></div>' +
        '</div>' +
        '<div class="gl-hdg-row">' +
          '<div class="gl-hdg">' + esc(hdgText) + '</div>' +
          '<div class="gl-sub-chips">' + esc(flightFoot) + '</div>' +
        '</div>';
    }

    const condSvg = global.ZG_VEHICLES.renderConditionSVG({
      vehicle: v,
      fallbackName: ctx.vehicleName,
      faces: v.shieldFaces,
      level: v.shieldLevel,
      isGround: ctx.ground,
      seatOnly: false
    });
    const hullText = pctText(v.hull);
    const shText = pctText(v.shieldLevel);
    const condNote = condSvg.matched
      ? 'Illustrative outline / not component damage'
      : 'Generic schematic · not an exact class outline';

    const rangeBars =
      glBar('HYDROGEN', v.h2) +
      (!ctx.ground || v.qtFuel != null ? glBar('QUANTUM', v.qtFuel) : '') +
      glBar('BOOST', v.boostReserve);

    return (
      '<div class="gl-shell gl-cockpit" data-screen="cockpit">' +
        buildAlertBanner(s, ctx, opts) +
        '<div class="gl-zones-3">' +
          '<section class="gl-card gl-zone-flight' + (qtActive ? ' gl-alt-secondary-card' : '') + '">' +
            '<div class="gl-sec-lbl">' + esc(zone1Title) + '</div>' +
            '<div class="gl-flight-stack' + (qtActive ? '' : ' gl-flight-fixed') + '">' + zone1Body + '</div>' +
            (qtActive ? secondaryAltitudes(v) : '') +
          '</section>' +
          '<section class="gl-card gl-zone-cond">' +
            '<div class="gl-sec-lbl">VEHICLE CONDITION</div>' +
            condSvg.html +
            '<div class="gl-cond-summary">' +
              '<span>HULL <b class="' + levelTone(v.hull) + '">' + esc(hullText) + '</b></span>' +
              '<span class="gl-dot-sep">·</span>' +
              '<span>' + shieldSummaryLabel(v) + ' <b class="' + shieldTone(v) + '">' + esc(shText) + '</b></span>' +
            '</div>' +
            '<div class="gl-cond-note">' + esc(condNote) + '</div>' +
          '</section>' +
          '<section class="gl-card gl-zone-range">' +
            '<div class="gl-sec-lbl">RANGE &amp; STATUS</div>' +
            '<div class="gl-bars-wrap">' + rangeBars + '</div>' +
            '<div class="gl-state-block">' +
              '<div class="gl-state-hdr">Vehicle states</div>' +
              buildStateIcons(v) +
            '</div>' +
            '<button type="button" class="gl-sys-link" data-act="expanded">SYSTEMS ›</button>' +
          '</section>' +
        '</div>' +
        buildObjectiveCard(a, 'CURRENT OBJECTIVE') +
      '</div>'
    );
  }

  // ---------- 3. GROUND / SEAT-ONLY / SEATED CREW GLANCE ----------
  function renderSurfaceOrSeatedGlanceBody(s, ctx, opts) {
    const v = s.vehicle || null;
    const a = s.actor || {};
    const vit = a.vitals || {};
    const env = a.environment || {};
    const isCrew = ctx.mode === 'SEATED';
    const seatOnly = !ctx.hasVehicleTelemetry;

    const condSvg = global.ZG_VEHICLES.renderConditionSVG({
      vehicle: v,
      fallbackName: ctx.vehicleName,
      faces: v ? v.shieldFaces : [],
      level: v ? v.shieldLevel : null,
      isGround: ctx.ground || !isCrew,
      seatOnly: seatOnly
    });

    let condDetails = '';
    if (seatOnly) {
      condDetails =
        '<div class="gl-seat-only-t">Seat identity only</div>' +
        '<div class="gl-seat-only-s">Vehicle instruments not reported</div>';
    } else {
      const sp = fmtSpeed(v.speed);
      condDetails =
        '<div class="gl-cond-summary">' +
          '<span>SPEED <b>' + esc(sp.v + (sp.u ? ' ' + sp.u : '')) + '</b></span>' +
          '<span class="gl-dot-sep">·</span>' +
          '<span>HULL <b class="' + levelTone(v.hull) + '">' + esc(pctText(v.hull)) + '</b></span>' +
          '<span class="gl-dot-sep">·</span>' +
          '<span>' + shieldSummaryLabel(v) + ' <b class="' + shieldTone(v) + '">' + esc(pctText(v.shieldLevel)) + '</b></span>' +
        '</div>' +
        '<div class="gl-bars-wrap" style="margin-top:10px">' + glBar('HYDROGEN', v.h2) + glBar('BOOST', v.boostReserve) + '</div>' +
        '<div class="gl-state-block" style="margin-top:8px">' +
          buildStateIcons(v, ['lights', 'doors', 'coupled', 'landed']) +
        '</div>';
    }

    const hp = gRatio(vit.health);
    const o2 = gRatio(vit.oxygen);
    const hu = gRatio(vit.hunger);
    const th = gRatio(vit.thirst);
    const loc = Array.isArray(a.location) && a.location.length ? a.location.join(' › ') : '—';

    return (
      '<div class="gl-shell gl-surface" data-screen="surface">' +
        buildAlertBanner(s, ctx, opts) +
        '<div class="gl-surface-grid">' +
          '<section class="gl-card gl-surf-cond gl-alt-secondary-card">' +
            '<div class="gl-sec-lbl">' + esc(isCrew ? 'CREW STATION' : 'SURFACE VEHICLE') + '</div>' +
            secondaryAltitudes(v) +
            condSvg.html +
            condDetails +
          '</section>' +
          '<section class="gl-card gl-surf-actor">' +
            '<div class="gl-sec-lbl">OCCUPANT VITALS &amp; ENVIRONMENT</div>' +
            '<div class="gl-bars-wrap">' +
              glBar('HEALTH', hp) +
              glBar('OXYGEN', o2) +
              glBar('NUTRITION', hu) +
              glBar('HYDRATION', th) +
            '</div>' +
            '<div class="gl-env-mini">' +
              '<div><span>HEART RATE</span><b>' + (validNum(vit.heartRate) ? Math.round(vit.heartRate) + ' BPM' : '—') + '</b></div>' +
              '<div><span>GRAVITY</span><b>' + (validNum(vit.gravity) ? num(vit.gravity, 2) + ' G' : '—') + '</b></div>' +
              '<div><span>EXT TEMP</span><b>' + (validNum(env.extTempC) ? num(env.extTempC, 1) + ' °C' : '—') + '</b></div>' +
              '<div><span>ATMOSPHERE</span><b>' + (env.breathable === true ? 'Breathable' : env.breathable === false ? 'Unbreathable' : 'Unknown') + '</b></div>' +
            '</div>' +
            '<div class="gl-loc-line">' + esc(loc) + '</div>' +
            '<button type="button" class="gl-sys-link" data-act="expanded">SYSTEMS ›</button>' +
          '</section>' +
        '</div>' +
        buildObjectiveCard(a, 'CURRENT OBJECTIVE') +
      '</div>'
    );
  }

  // ---------- 4. ON-FOOT / EVA MOBIGLAS GLANCE ----------
  function renderOnFootMobiGlasBody(s, ctx, opts) {
    const a = s.actor || {};
    const vit = a.vitals || {};
    const env = a.environment || {};
    const isEVA = ctx.mode === 'EVA';
    const hp = gRatio(vit.health);
    const o2 = gRatio(vit.oxygen);
    const hu = gRatio(vit.hunger);
    const th = gRatio(vit.thirst);

    const locArr = Array.isArray(a.location) ? a.location.filter(Boolean) : [];
    const locTitle = locArr.length ? locArr[locArr.length - 1] : 'Location unreported';
    const locTrail = locArr.length > 1 ? locArr.slice(0, -1).join(' › ') : '';
    const cs = validNum(a.crimeStat) ? a.crimeStat : null;
    const csText = cs == null ? '—' : (cs === 0 ? 'CS 0 · CLEAN' : 'CRIMESTAT ' + cs);
    const csCls = cs == null ? 'muted' : (cs === 0 ? 'good' : cs <= 2 ? 'warn' : 'crit');
    const armText = zgArmisticeText(a.armistice).toUpperCase();
    const armCls = a.armistice === true ? 'good' : a.armistice === false ? 'warn' : 'muted';
    const balText = validNum(a.uecBalance) ? Math.round(a.uecBalance).toLocaleString('en-US') + ' aUEC' : '—';

    const gauges = (typeof global.zgRenderVitalsTiles === 'function')
      ? global.zgRenderVitalsTiles(vit, { compact: false })
      : '';

    const atmoText = env.breathable === true ? 'BREATHABLE' : env.breathable === false ? 'UNBREATHABLE' : 'UNKNOWN';
    const atmoCls = env.breathable === true ? 'good' : env.breathable === false ? 'crit' : 'muted';
    const radText = validNum(env.radiation) ? num(env.radiation, 2) : '—';
    const radCls = validNum(env.radiation) ? (env.radiation > 0.6 ? 'crit' : env.radiation > 0.15 ? 'warn' : 'good') : 'muted';

    const envStrip =
      '<div class="mg-env-cell"><span>ATMOSPHERE</span><b class="' + atmoCls + '">' + esc(atmoText) + '</b></div>' +
      '<div class="mg-env-cell"><span>EXT TEMP</span><b>' + (validNum(env.extTempC) ? num(env.extTempC, 1) + ' °C' : '—') + '</b></div>' +
      '<div class="mg-env-cell"><span>PRESSURE</span><b>' + esc(fmtPressureHPa(vit.pressure)) + '</b></div>' +
      '<div class="mg-env-cell"><span>GRAVITY</span><b>' + (validNum(vit.gravity) ? num(vit.gravity, 2) + ' G' : '—') + '</b></div>' +
      '<div class="mg-env-cell"><span>RADIATION</span><b class="' + radCls + '">' + esc(radText) + '</b></div>';

    const c = a.contract;
    const contractHtml = (c && (c.title || c.objective))
      ? '<div class="mg-c-title">' + esc(c.objective || c.title) + '</div>' +
        '<div class="mg-c-sub">' + esc(c.objective && c.title ? c.title : 'Tracked contract') + (c.total > 0 ? ' · ' + c.done + '/' + c.total : '') + '</div>'
      : '<div class="mg-c-title muted">No mission tracked</div>' +
        '<div class="mg-c-sub">Track contracts via mobiGlas Contract Manager</div>';

    return (
      '<div class="gl-shell mg-shell" data-screen="onfoot">' +
        buildAlertBanner(s, ctx, opts) +
        '<div class="mg-grid">' +
          '<div class="mg-col-left">' +
            '<section class="mg-card mg-loc">' +
              '<div class="mg-card-head"><span>LOCATION &amp; STATUS</span><span class="mg-chip">' + esc(isEVA ? 'EVA' : 'ON FOOT') + '</span></div>' +
              '<div class="mg-loc-title">' + esc(locTitle) + '</div>' +
              (locTrail ? '<div class="mg-loc-trail">' + esc(locTrail) + '</div>' : '') +
              '<div class="mg-pill-row">' +
                '<span class="mg-pill ' + armCls + '">' + esc(armText) + '</span>' +
                '<span class="mg-pill ' + csCls + '">' + esc(csText) + '</span>' +
              '</div>' +
              '<div class="mg-kv-row"><span>JURISDICTION</span><b>' + esc(zgJurisdictionText(a.jurisdiction).toUpperCase()) + '</b></div>' +
              '<div class="mg-kv-row"><span>BALANCE</span><b class="accent">' + esc(balText) + '</b></div>' +
            '</section>' +
            '<section class="mg-card mg-contract">' +
              '<div class="mg-card-head"><span>CONTRACT</span></div>' +
              contractHtml +
            '</section>' +
          '</div>' +
          '<div class="mg-col-right">' +
            '<section class="mg-card mg-health">' +
              '<div class="mg-card-head"><span>BIOMETRICS</span><span class="mg-head-chips"><span class="mg-chip mg-thresh-chip" title="Color states use app-defined thresholds (not game-reported): Health/O₂ <=50% low, <=25% crit; Temp <35/>39°C low, <33/>41°C crit; HR <50/>120 warn, <40/>150 crit; Intox BDL 1 warn, >=2 crit">APP THRESHOLD</span><span class="mg-chip">MOBIGLAS VITALS</span></span></div>' +
              '<div class="mg-health-body">' +
                '<div class="mg-anat-wrap">' +
                  global.ZG_VEHICLES.renderMobiAnatomySVG(hp, false) +
                  '<div class="mg-anat-note">Overall status only · no limb injury feed</div>' +
                '</div>' +
                '<div class="mg-gauges-col">' + gauges + '</div>' +
              '</div>' +
              '<div class="mg-sust-row">' +
                glBar('NUTRITION', hu) +
                glBar('HYDRATION', th) +
              '</div>' +
            '</section>' +
            '<section class="mg-card mg-env">' +
              '<div class="mg-card-head"><span>ENVIRONMENT</span><span class="mg-chip">SUIT SENSORS</span></div>' +
              '<div class="mg-env-strip">' + envStrip + '</div>' +
            '</section>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function computeScreenKey(s, ctx) {
    const v = s && s.vehicle;
    const qt = v && v.quantum && String(v.quantum.state || '').toUpperCase() === 'TRAVELING' ? 'qt' : '';
    return [ctx.mode || 'UNKNOWN', ctx.hasVehicleTelemetry ? 'v' : 's', qt].join(':');
  }

  function buildBodyHtml(s, ctx, opts) {
    const loco = s && s.actor && s.actor.locomotion;
    if (s && s.vehicle && (loco === 'ON_FOOT' || loco === 'EVA')) {
      // The player is not in the vehicle: ignore any remaining vehicle altitude.
      s = Object.assign({}, s, { vehicle: Object.assign({}, s.vehicle, { altitude: null, radarAlt: null }) });
    }
    if (ctx.mode === 'ON_FOOT' || ctx.mode === 'EVA') {
      return renderOnFootMobiGlasBody(s, ctx, opts);
    }
    if (ctx.mode === 'SALVAGE' && ctx.hasVehicleTelemetry) {
      return renderSalvageGlanceBody(s, ctx, opts);
    }
    if (ctx.mode === 'GROUND' || ctx.mode === 'SEATED' || (!ctx.hasVehicleTelemetry && (ctx.mode === 'MINING' || ctx.mode === 'SALVAGE'))) {
      return renderSurfaceOrSeatedGlanceBody(s, ctx, opts);
    }
    return renderCockpitGlanceBody(s, ctx, opts);
  }

  function ensurePersistentShell(container) {
    let bodyEl = container.querySelector(':scope > .gl-body');
    let footEl = container.querySelector(':scope > .gl-footer');
    if (!bodyEl || !footEl) {
      container.innerHTML = '<div class="gl-body"></div>' + buildFooter();
      bodyEl = container.querySelector(':scope > .gl-body');
      footEl = container.querySelector(':scope > .gl-footer');
    }
    if (!container._zgPointerWired && typeof container.addEventListener === 'function') {
      container._zgPointerWired = true;
      container._zgPointerDownAt = 0;
      const onDown = function () { container._zgPointerDownAt = Date.now(); };
      const onUp = function () {
        container._zgPointerDownAt = 0;
        if (container._zgPendingBodyHtml != null) {
          const pending = container._zgPendingBodyHtml;
          container._zgPendingBodyHtml = null;
          const b = container.querySelector(':scope > .gl-body');
          if (b && container._zgLastBodyHtml !== pending) {
            zgPatchHTML(b, pending);
            container._zgLastBodyHtml = pending;
          }
        }
      };
      container.addEventListener('pointerdown', onDown, true);
      container.addEventListener('pointerup', onUp, true);
      container.addEventListener('pointercancel', onUp, true);
    }
    return { bodyEl: bodyEl, footEl: footEl };
  }

  function triggerEnterAnim(el) {
    if (!el || !el.classList) return;
    const reduced = typeof global.matchMedia === 'function' && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    el.classList.remove('zg-anim-enter');
    void el.offsetWidth;
    el.classList.add('zg-anim-enter');
  }

  function render(container, s, ctx, opts) {
    if (!container) return;
    const bodyHtml = buildBodyHtml(s, ctx, opts);
    const screenKey = computeScreenKey(s, ctx);

    // Real DOM container: keep persistent .gl-footer so 10 Hz SSE ticks never detach buttons mid-click!
    if (typeof container.querySelector === 'function') {
      const shell = ensurePersistentShell(container);
      const modeChanged = container._zgScreenKey != null && container._zgScreenKey !== screenKey;
      container._zgScreenKey = screenKey;

      // Never wipe .gl-body while a mouse/touch press is in progress (safety cap 450ms)
      const pointerHeld = container._zgPointerDownAt && (Date.now() - container._zgPointerDownAt < 450);
      if (pointerHeld && !modeChanged) {
        container._zgPendingBodyHtml = bodyHtml;
        return;
      }
      container._zgPendingBodyHtml = null;

      if (container._zgLastBodyHtml !== bodyHtml) {
        zgPatchHTML(shell.bodyEl, bodyHtml);
        container._zgLastBodyHtml = bodyHtml;
      }
      if (modeChanged) {
        triggerEnterAnim(shell.bodyEl);
      }
      return;
    }

    // Plain mock container (Node unit tests): render body + footer into innerHTML
    container.innerHTML = bodyHtml + buildFooter();
  }

  global.ZG_GLANCE = {
    render: render,
    toggleAlertDrawer: toggleAlertDrawer,
    isAlertDrawerOpen: function () { return alertDrawerOpen; },
    stateIconInfo: stateIconInfo,
    buildStateIcons: buildStateIcons,
    computeSessionEarnings: computeSessionEarnings,
    fmtDuration: fmtDuration,
    buildFooter: buildFooter
  };
})(window);
