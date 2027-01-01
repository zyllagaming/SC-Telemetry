// ZG Telemetry Deck frontend regression tests (Node.js, no browser needed).
//   node tools/test_frontend.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.join(here, '..', 'web');
const ctx = { console };
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ['common.js', 'vehicles_data.js', 'vehicles.js', 'starmap.js', 'glance.js']) {
  vm.runInContext(fs.readFileSync(path.join(web, f), 'utf8'), ctx, { filename: f });
}
const V = ctx.ZG_VEHICLES;
const G = ctx.ZG_GLANCE;

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}

function renderGlance(s, opts) {
  const c = { innerHTML: '' };
  G.render(c, s, ctx.zgResolveContext(s), opts || {});
  return c.innerHTML;
}

console.log('vehicle silhouette fleet integrity');
check('registry has 159 vehicle outlines', V.registry.length === 159, 'got ' + V.registry.length);
const forbiddenRe = /<\s*(script|image|defs|style|filter|foreignObject|use)\b|https?:\/\/|javascript:|data:|#[0-9a-fA-F]{3,8}\b/i;
let totalPoses = 0;
let badSvgs = [];
let badClassLookups = [];
for (const entry of V.registry) {
  const poseNames = Object.keys(entry.poses || {});
  if (!poseNames.length) badSvgs.push(entry.key + ':no-poses');
  for (const pname of poseNames) {
    totalPoses++;
    const svg = entry.poses[pname];
    if (!svg || typeof svg !== 'string' || svg.length < 20 || forbiddenRe.test(svg)) {
      badSvgs.push(entry.key + '/' + pname);
    }
  }
  for (const cid of (entry.classIds || [])) {
    const res = V.resolve({ className: cid }, '', entry.kind === 'ground');
    if (res.key !== entry.key) {
      badClassLookups.push(cid + ' -> ' + res.key + ' (want ' + entry.key + ')');
    }
  }
}
check('registry has 167 total SVG poses', totalPoses === 167, 'got ' + totalPoses);
check('all 167 poses are valid, non-empty, and free of forbidden tags/URLs/hex colors', badSvgs.length === 0, badSvgs.slice(0, 5).join(', '));
check('all candidate class IDs resolve cleanly to their own outline', badClassLookups.length === 0, badClassLookups.slice(0, 5).join(', '));

console.log('vehicle silhouette registry matching');
const cases = [
  ['Anvil Liberator class', { className: 'ANVL_Liberator', name: 'Anvil Liberator' }, '', 'liberator', false],
  ['Tumbril Cyclone class', { className: 'TMBL_Cyclone', name: 'Tumbril Cyclone' }, '', 'cyclone', true],
  ['Cyclone variant MT', { className: 'TMBL_Cyclone_MT', name: 'Cyclone-MT' }, '', 'cyclone', true],
  ['Cyclone RC distinct', { className: 'TMBL_Cyclone_RC', name: 'Cyclone RC' }, '', 'cyclone_rc', true],
  ['Cyclone RN distinct', { className: 'TMBL_Cyclone_RN_PU', name: 'Cyclone RN' }, '', 'cyclone_rn', true],
  ['RSI Ursa class', { className: 'RSI_Ursa', name: 'Ursa' }, '', 'ursa', true],
  ['RSI Ursa display', { className: 'RSI Ursa' }, '', 'ursa', true],
  ['Ursa Medivac', { className: 'RSI_Ursa_Medivac', name: 'Ursa Medivac' }, '', 'ursa', true],
  ['Ursa Rover', { className: 'RSI_Ursa_Rover', name: 'Ursa Rover' }, '', 'ursa', true],
  ['Nursa alias', { name: 'Nursa' }, '', 'ursa', true],
  ['Argo MOLE', { className: 'ARGO_MOLE', name: 'MOLE' }, '', 'mole', false],
  ['Drake Vulture', { className: 'DRAK_Vulture', name: 'Vulture' }, '', 'vulture', false],
  ['Aegis Gladius', { className: 'AEGS_Gladius', name: 'Gladius' }, '', 'gladius', false],
  ['Gladius variant', { className: 'AEGS_Gladius_Valiant', name: 'Gladius Valiant' }, '', 'gladius', false],
  ['MISC Hull A', { className: 'MISC_Hull_A', name: 'Hull A' }, '', 'hull_a', false],
  ['MISC Hull B', { className: 'MISC_Hull_B', name: 'Hull B' }, '', 'hull_b', false],
  ['MISC Hull C', { className: 'MISC_Hull_C', name: 'Hull C' }, '', 'hull_c', false],
  ['MISC Hull D (not in pack -> generic)', { className: 'MISC_Hull_D', name: 'Hull D' }, '', 'generic_ship', false],
  ['Drake Corsair', { className: 'DRAK_Corsair', name: 'Corsair' }, '', 'corsair', false],
  ['RSI Scorpius', { className: 'RSI_Scorpius', name: 'Scorpius' }, '', 'scorpius', false],
  ['MISC Reliant Kore', { className: 'MISC_Reliant_Kore', name: 'Reliant Kore' }, '', 'reliant_kore', false],
  ['Drake Cutlass Black', { className: 'DRAK_Cutlass_Black', name: 'Cutlass Black' }, '', 'cutlass_black', false],
  ['Drake Cutlass Red', { className: 'DRAK_Cutlass_Red', name: 'Cutlass Red' }, '', 'cutlass_red', false],
  ['Drake Cutlass Blue', { className: 'DRAK_Cutlass_Blue', name: 'Cutlass Blue' }, '', 'cutlass_blue', false],
  ['Constellation Andromeda', { className: 'RSI_Constellation_Andromeda' }, '', 'constellation_andromeda', false],
  ['Constellation Taurus', { className: 'RSI_Constellation_Taurus' }, '', 'taurus', false],
  ['Hornet F7C Mk I', { className: 'ANVL_Hornet_F7C' }, '', 'f7c_mk1', false],
  ['Hornet F7C Mk II', { className: 'ANVL_Hornet_F7C_Mk2' }, '', 'hornet_f7c_mk2', false],
  ['Super Hornet Mk II', { className: 'ANVL_Hornet_F7CM_Mk2' }, '', 'super_hornet_mk2', false],
  ['Freelancer MAX', { className: 'MISC_Freelancer_MAX', name: 'Freelancer MAX' }, '', 'freelancer_max', false],
  ['Greycat ROC', { className: 'GRIN_ROC', name: 'ROC' }, '', 'roc', true],
  ['Greycat ROC-DS', { className: 'GRIN_ROC_DS', name: 'ROC-DS' }, '', 'roc_ds', true],
  ['Argo ATLS', { className: 'ARGO_ATLS' }, '', 'atls', true],
  ['Argo ATLS GEO', { className: 'ARGO_ATLS_GEO' }, '', 'atls_geo', true],
  ['Argo ATLS IKTI', { className: 'ARGO_ATLS_IKTI' }, '', 'atls_ikti', true],
  ['name-only Liberator', { name: 'Anvil Liberator' }, '', 'liberator', false],
  ['name-only Ursa', { name: 'RSI Ursa' }, '', 'ursa', true],
  ['seat-only Cyclone', null, 'Tumbril Cyclone', 'cyclone', true],
  ['seat-only Cyclone seat ID', null, 'TMBL_Cyclone_SCItem_Seat_Driver_01', 'cyclone', true],
  ['seat-only Ursa', null, 'RSI Ursa', 'ursa', true],
  ['Carrack custom-named Liberator uses class ID', { className: 'ANVL_Carrack', name: 'Liberator' }, '', 'carrack', false],
  ['Unknown class custom-named Liberator stays generic', { className: 'ANVL_Unannounced_Concept', name: 'Liberator' }, 'RSI Ursa', 'generic_ship', false],
  ['unknown ship class', { className: 'ORIG_Unknown_Experimental_999', name: 'Mystery Ship' }, '', 'generic_ship', false],
  ['unknown ground class', { className: 'TMBL_Unknown_Crawler_999', name: 'Mystery Buggy' }, '', 'generic_ground', true],
];
for (const [label, veh, fb, want, ground] of cases) {
  const got = V.resolve(veh, fb, ground).key;
  check(label + ' -> ' + want, got === want, 'got ' + got);
}

console.log('dual-pose & seat-only crop');
const corsairDef = V.resolve({ className: 'DRAK_Corsair', transformation: 'RETRACTED' }, '', false);
check('unverified transformation stays on default flight pose (extended)', corsairDef.activePose === 'extended', 'got ' + corsairDef.activePose);
const corsairFolded = V.resolve({ className: 'DRAK_Corsair' }, '', false, 'folded');
check('explicit pose override selects folded pose', corsairFolded.activePose === 'folded' && corsairFolded.svg !== corsairDef.svg);
const reliantDef = V.resolve({ className: 'MISC_Reliant_Kore' }, '', false);
check('Reliant Kore defaults to horizontal pose', reliantDef.activePose === 'horizontal');
const seatSvg = V.renderConditionSVG({ vehicle: { className: 'MISC_Reliant_Kore' }, seatOnly: true }).html;
check('seat-only viewBox widened to 24 24 112 112', /viewBox="24 24 112 112"/.test(seatSvg));

console.log('control bytes');
for (const f of fs.readdirSync(web).filter(f => /\.(js|html|css)$/.test(f))) {
  const b = fs.readFileSync(path.join(web, f));
  const bad = [...b].filter(c => c < 32 && c !== 9 && c !== 10 && c !== 13);
  check(f + ' has no stray control bytes', bad.length === 0, bad.length + ' found');
}

console.log('shield layout');
const ship = { className: 'ANVL_Liberator', name: 'Anvil Liberator' };
let h = V.renderConditionSVG({ vehicle: ship, faces: [], level: 0.8 }).html;
check('aggregate only -> Layout not reported', /LAYOUT NOT REPORTED/.test(h) && !/BUBBLE/.test(h));
h = V.renderConditionSVG({ vehicle: ship, faces: null, level: 0.8 }).html;
check('null faces + level -> Layout not reported', /LAYOUT NOT REPORTED/.test(h) && !/BUBBLE/.test(h));
h = V.renderConditionSVG({ vehicle: ship, faces: [0.9], level: 0.9 }).html;
check('1 face -> BUBBLE SHIELD', /BUBBLE SHIELD/.test(h));
h = V.renderConditionSVG({ vehicle: ship, faces: [0.9, 0.8, 0.7, 0.6], level: 0.75 }).html;
check('4 faces -> 4 arcs', (h.match(/<path d="M /g) || []).length === 4 && !/BUBBLE/.test(h));
h = V.renderConditionSVG({ vehicle: ship, faces: [], level: null }).html;
check('nothing reported -> SHIELDS NOT REPORTED', /SHIELDS NOT REPORTED/.test(h) && !/BUBBLE/.test(h));

console.log('glance quantum TRAVELING');
const qt = {
  status: 'live', source: 'live',
  game: { state: 'IN_GAME' },
  actor: { locomotion: 'SEATED', seat: 'ANVL_Liberator_SCItem_Seat_Pilot' },
  vehicle: { name: 'Anvil Liberator', className: 'ANVL_Liberator', speed: 200000, heading: 90,
    quantum: { state: 'TRAVELING', dest: 'microTech', remainKm: 12000, eta: 95 } }
};
h = renderGlance(qt);
check('TRAVELING renders QUANTUM TRANSIT zone', /QUANTUM TRANSIT/.test(h) && /microTech/.test(h));
check('TRAVELING state line says Quantum transit', /Quantum transit/.test(h));

console.log('on-foot formatting');
const foot = {
  status: 'live', source: 'live',
  game: { state: 'IN_GAME' },
  actor: {
    player: 'Bear_ZG', locomotion: 'ON_FOOT', seat: '', jurisdiction: '', armistice: false,
    location: ['Stanton System', 'Stanton', 'ArcCorp', 'Area18'],
    vitals: { health: { cur: 100, max: 100 }, oxygen: { cur: 1, max: 1 }, hunger: { cur: 90, max: 100 }, thirst: { cur: 90, max: 100 }, tempC: 36.5, heartRate: 60, gravity: 1, pressure: 1, intoxication: 1 },
    environment: { extTempC: 21, radiation: 0.02, breathable: true }
  },
  vehicle: null
};
h = renderGlance(foot);
check('BDL level 1 is ordinal (BDL 1)', /BDL 1</.test(h), h.match(/BDL[^<]*/g));
check('BDL level 1 is not 33%', !/33%/.test(h));
check('breathable atmosphere not SAFE', /BREATHABLE/.test(h) && !/>SAFE</.test(h));
check('radiation has no R/s unit', !/R\/s/.test(h));
check('outside armistice not OPEN SPACE', !/OPEN SPACE/.test(h) && /OUTSIDE ARMISTICE/.test(h));
check('unknown jurisdiction not Unmonitored', !/Unmonitored/i.test(h) && /NONE REPORTED/.test(h));

console.log('alerts');
const multi = JSON.parse(JSON.stringify(qt));
multi.vehicle.quantum.state = 'IDLE';
multi.vehicle.hull = 0.2;
multi.vehicle.annunciators = [{ name: 'MISL', state: 'major' }, { name: 'COOL', state: 'minor' }];
multi.forceFeedback = { stickShaker: 0.5 };
multi.actor.vitals = { health: { cur: 4, max: 100 } };
h = renderGlance(multi);
check('multi-alert pill is a toggle button', /data-act="alerts"/.test(h) && /aria-expanded="false"/.test(h));
check('drawer present but collapsed', /id="glAlertDrawer" hidden/.test(h));
check('stick shaker not labelled STALL', /STICK SHAKER/.test(h) && !/STALL/.test(h));
check('health 4% labelled LOW HEALTH', /LOW HEALTH 4%/.test(h));
check('health 4% never INCAPACITATED', !/INCAPACITATED/i.test(h));
G.toggleAlertDrawer();
h = renderGlance(multi);
check('expanded drawer lists every alert', !/id="glAlertDrawer" hidden/.test(h) && /aria-expanded="true"/.test(h));
const items = (h.match(/class="gl-alert-item /g) || []).length;
check('expanded drawer has 4+ alerts', items >= 4, 'items ' + items);
check('drawer separates game vs app sources', /GAME REPORTED/.test(h) && /APP THRESHOLD/.test(h));
G.toggleAlertDrawer();

const lowFoot = JSON.parse(JSON.stringify(foot));
lowFoot.actor.vitals.health = { cur: 3, max: 100 };
h = renderGlance(lowFoot);
check('on-foot health 3% shows LOW HEALTH', /LOW HEALTH/.test(h));
check('on-foot health 3% never INCAPACITATED', !/INCAPACITATED/i.test(h));


// ---------- v4.3.0 Regression Tests ----------
const SM = ctx.ZG_STARMAP;

console.log('v4.3.0 state icon mapping (all enums + not reported)');
const iconCases = [
  ['gear', { gear: 'DEPLOYED' }, 'Down', 'active', true],
  ['gear', { gear: 'RETRACTED' }, 'Up', 'off', true],
  ['gear', { gear: 'DEPLOYING' }, 'Lowering', 'trans', true],
  ['gear', { gear: 'RETRACTING' }, 'Raising', 'trans', true],
  ['gear', { gear: '' }, 'Not reported', 'unrep', false],
  ['gear', null, 'Not reported', 'unrep', false],
  ['vtol', { vtol: 'DEPLOYED' }, 'Active', 'active', true],
  ['vtol', { vtol: 'RETRACTED' }, 'Off', 'off', true],
  ['vtol', { vtol: 'DEPLOYING' }, 'Transition', 'trans', true],
  ['vtol', { vtol: 'UNSPECIFIED' }, 'Not reported', 'unrep', false],
  ['doors', { doors: { open: 'OPENED', lock: 'UNLOCKED' } }, 'Open', 'warn', true],
  ['doors', { doors: { open: 'CLOSED', lock: 'LOCKED' } }, 'Closed', 'active', true],
  ['doors', { doors: { open: 'CLOSED', lock: 'UNLOCKED' } }, 'Closed', 'off', true],
  ['doors', { doors: { open: 'OPENING', lock: 'UNLOCKED' } }, 'Opening', 'trans', true],
  ['doors', {}, 'Not reported', 'unrep', false],
  ['lights', { lights: true }, 'On', 'active', true],
  ['lights', { lights: false }, 'Off', 'off', true],
  ['lights', { lights: null }, 'Not reported', 'unrep', false],
  ['quantum', { quantum: { state: 'OFF' } }, 'Off', 'off', true],
  ['quantum', { quantum: { state: 'IDLE' } }, 'Idle', 'off', true],
  ['quantum', { quantum: { state: 'ALIGNING' } }, 'Aligning', 'trans', true],
  ['quantum', { quantum: { state: 'SPOOLING' } }, 'Spooling', 'trans', true],
  ['quantum', { quantum: { state: 'CALIBRATING' } }, 'Calibrating', 'trans', true],
  ['quantum', { quantum: { state: 'READY' } }, 'Ready', 'active', true],
  ['quantum', { quantum: { state: 'TRAVELING' } }, 'Quantum transit', 'active', true],
  ['quantum', { quantum: { state: 'COOLDOWN' } }, 'Cooldown', 'warn', true],
  ['quantum', { quantum: { state: '' } }, 'Not reported', 'unrep', false],
  ['transformation', { transformation: 'DEPLOYED' }, 'Deployed', 'off', true],
  ['transformation', { transformation: 'RETRACTED' }, 'Retracted', 'off', true],
  ['transformation', { transformation: 'DEPLOYING' }, 'Deploying', 'trans', true],
  ['transformation', { transformation: '' }, 'Not reported', 'unrep', false],
  ['coupled', { coupled: true }, 'Coupled', 'active', true],
  ['coupled', { coupled: false }, 'Decoupled', 'warn', true],
  ['coupled', { coupled: null }, 'Not reported', 'unrep', false],
  ['masterMode', { masterMode: 'SCM' }, 'SCM', 'active', true],
  ['masterMode', { masterMode: 'NAVIGATION' }, 'NAV', 'active', true],
  ['masterMode', { masterMode: '' }, 'Not reported', 'unrep', false],
  ['landed', { landed: true }, 'Landed', 'active', true],
  ['landed', { landed: false }, 'In flight', 'off', true],
  ['landed', { landed: null }, 'Not reported', 'unrep', false],
];
for (const [kind, veh, wantStatus, wantTone, wantRep] of iconCases) {
  const info = G.stateIconInfo(kind, veh);
  const ok = info.status === wantStatus && info.tone === wantTone && info.reported === wantRep
    && /<svg\b/.test(info.svg) && !/#[0-9a-fA-F]{3,8}\b/.test(info.svg);
  check('state icon ' + kind + ' -> ' + wantStatus, ok, JSON.stringify({ status: info.status, tone: info.tone, reported: info.reported }));
}

console.log('v4.3.0 salvage redesign & session earnings math');
const nowFixed = 1767200000000;
const earnPos = G.computeSessionEarnings({ actor: { uecBalance: 1482500 }, session: { uecDelta: 68500, startedAtMs: nowFixed - 2535000 } }, nowFixed);
check('positive session delta formatted', earnPos.deltaText === '+68,500 aUEC' && earnPos.tone === 'good', earnPos.deltaText);
check('session duration formatted', earnPos.durationText === '42m 15s', earnPos.durationText);
const earnNeg = G.computeSessionEarnings({ actor: { uecBalance: 50000 }, session: { uecDelta: -12000, startedAtMs: nowFixed - 90000 } }, nowFixed);
check('negative session delta formatted', earnNeg.deltaText === '-12,000 aUEC' && earnNeg.tone === 'crit', earnNeg.deltaText);
const earnZero = G.computeSessionEarnings({ actor: { uecBalance: 50000 }, session: { uecDelta: 0 } }, nowFixed);
check('zero session delta formatted', earnZero.deltaText === '+0 aUEC' && earnZero.tone === 'neutral', earnZero.deltaText);
const earnMissing = G.computeSessionEarnings({ actor: {}, session: null }, nowFixed);
check('missing session delta stays Not reported', earnMissing.deltaText === 'Not reported' && earnMissing.tone === 'muted', earnMissing.deltaText);

const salvSnap = {
  status: 'live', source: 'live',
  game: { state: 'IN_GAME' },
  actor: {
    locomotion: 'SEATED', crewRole: 'PILOT', seat: 'Pilot', operatorMode: 'SALVAGE', uecBalance: 1482500,
    contract: { title: 'Salvage the Argo MOLE', giver: 'Adagio Holdings', objective: 'Strip hull plating', done: 1, total: 2 }
  },
  vehicle: {
    name: 'Drake Vulture', className: 'DRAK_Vulture', type: 'SPACESHIP', masterMode: 'SCM',
    speed: 0.4, heading: 64, hull: 0.95, shieldLevel: 0.82, h2: 0.68, qtFuel: 0.57,
    gear: 'DEPLOYED', doors: { open: 'OPENED', lock: 'UNLOCKED' }, coupled: true,
    ifcs: { esp: { en: true, act: true } },
    annunciators: [{ name: 'SHLD', state: 'minor' }]
  },
  session: { uecDelta: 68500, startedAtMs: nowFixed - 2535000 }
};
const salvHtml = renderGlance(salvSnap);
check('salvage renders contract hero & progress', /Salvage the Argo MOLE/.test(salvHtml) && /Adagio Holdings/i.test(salvHtml) && /1 \/ 2/.test(salvHtml));
check('salvage renders drift speed & ESP', /STATION-KEEPING/.test(salvHtml) && /0\.4/.test(salvHtml) && /ESP ON/.test(salvHtml));
check('salvage renders session earnings', /\+68,500 aUEC/.test(salvHtml));
check('salvage never invents RMC/CM/scraper', !/RMC|construction material|scraper|cargo fill/i.test(salvHtml));

console.log('v4.3.0 footer buttons on every Glance screen variant & persistent DOM');
const variants = [
  ['SPACESHIP', qt],
  ['SALVAGE', salvSnap],
  ['GROUND', { status: 'live', source: 'live', game: { state: 'IN_GAME' }, actor: { locomotion: 'SEATED', seat: 'Driver' }, vehicle: { name: 'Ursa', className: 'RSI_Ursa', type: 'GROUND', speed: 12 } }],
  ['SEATED', { status: 'live', source: 'live', game: { state: 'IN_GAME' }, actor: { locomotion: 'SEATED', crewRole: 'CREW', seat: 'RSI_Carrack_Seat_Crew_01' }, vehicle: null }],
  ['ON_FOOT_NO_MISSION', { status: 'live', source: 'live', game: { state: 'IN_GAME' }, actor: { locomotion: 'ON_FOOT', vitals: { health: { cur: 100, max: 100 } } }, vehicle: null }],
  ['EVA', { status: 'live', source: 'live', game: { state: 'IN_GAME' }, actor: { locomotion: 'EVA', vitals: { health: { cur: 100, max: 100 } } }, vehicle: null }],
];
for (const [label, snap] of variants) {
  const out = renderGlance(snap);
  const hasAll = /data-act="diag"/.test(out) && /data-act="session"/.test(out) && /data-act="map"/.test(out) && /data-act="expanded"/.test(out);
  check('footer has diag/session/map/expanded on ' + label, hasAll);
}

// Simulated real DOM container to prove persistent footer survives repeated SSE ticks & animation triggers only on mode change
function makeDomMock() {
  const classes = new Set();
  const bodyEl = {
    innerHTML: '',
    offsetWidth: 1,
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      contains: (c) => classes.has(c)
    }
  };
  const footEl = { id: 'persistent-footer' };
  let mounted = false;
  return {
    bodyEl, footEl,
    set innerHTML(_v) { mounted = true; },
    get innerHTML() { return mounted ? bodyEl.innerHTML : ''; },
    querySelector(sel) {
      if (!mounted) return null;
      if (sel === ':scope > .gl-body') return bodyEl;
      if (sel === ':scope > .gl-footer') return footEl;
      return null;
    },
    addEventListener() {}
  };
}
const domC = makeDomMock();
ctx.matchMedia = () => ({ matches: false });
G.render(domC, salvSnap, ctx.zgResolveContext(salvSnap), {});
const footRef1 = domC.querySelector(':scope > .gl-footer');
check('first render does not fire transition animation', !domC.bodyEl.classList.contains('zg-anim-enter'));
// Second tick on same screen (speed changes slightly)
const salvTick2 = JSON.parse(JSON.stringify(salvSnap));
salvTick2.vehicle.speed = 0.6;
G.render(domC, salvTick2, ctx.zgResolveContext(salvTick2), {});
check('SSE tick preserves persistent footer DOM node', domC.querySelector(':scope > .gl-footer') === footRef1);
check('SSE tick on same screen does not re-trigger animation', !domC.bodyEl.classList.contains('zg-anim-enter'));
// Mode switch to ON_FOOT triggers animation
G.render(domC, foot, ctx.zgResolveContext(foot), {});
check('mode change triggers zg-anim-enter', domC.bodyEl.classList.contains('zg-anim-enter'));
check('mode change still preserves persistent footer DOM node', domC.querySelector(':scope > .gl-footer') === footRef1);

// Reduced motion suppresses animation
const domRM = makeDomMock();
ctx.matchMedia = (q) => ({ matches: /prefers-reduced-motion/.test(q) });
G.render(domRM, salvSnap, ctx.zgResolveContext(salvSnap), {});
G.render(domRM, foot, ctx.zgResolveContext(foot), {});
check('prefers-reduced-motion suppresses zg-anim-enter', !domRM.bodyEl.classList.contains('zg-anim-enter'));
const styleText = fs.readFileSync(path.join(web, 'style.css'), 'utf8');
check('style.css respects prefers-reduced-motion', /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/.test(styleText));

console.log('v4.3.0 star map & landing zone matching');
const locDaymar = SM.resolveLocation(['Stanton', 'Crusader', 'Daymar', 'Shubin Mining Facility SCD-1']);
check('matches Stanton / Daymar', locDaymar.system === 'stanton' && locDaymar.body === 'daymar' && !locDaymar.landingZone);
const locArea18 = SM.resolveLocation(['Stanton System', 'Stanton', 'ArcCorp', 'Area18']);
check('matches Area18 major landing zone', locArea18.landingZone && locArea18.landingZone.key === 'area18');
const locPyro = SM.resolveLocation(['Pyro', 'Pyro III', 'Bloom']);
check('matches Pyro / Bloom', locPyro.system === 'pyro' && locPyro.body === 'bloom');
const locNyx = SM.resolveLocation(['Nyx', 'Delamar', 'Levski']);
check('matches Nyx / Delamar', locNyx.system === 'nyx' && locNyx.body === 'delamar');
const locEmpty = SM.resolveLocation([]);
check('empty location stays honest (null)', locEmpty.system === null && locEmpty.body === null && locEmpty.landingZone === null);

const mapSpaceHtml = SM.renderMapModalBody({ actor: { location: ['Stanton', 'Aaron Halo', 'Belt Sector 4B'] } });
check('space map renders schematic SVG + YOU ARE HERE', /<svg\b/.test(mapSpaceHtml) && /YOU ARE HERE/.test(mapSpaceHtml) && !/#[0-9a-fA-F]{3,8}\b/.test(mapSpaceHtml));
const defaultLzHtml = SM.renderMapModalBody({ actor: { location: ['Stanton', 'ArcCorp', 'Area18'] } });
check('major LZ defaults to star map with secondary landing-zone tab', /<svg\b/.test(defaultLzHtml) && /data-map-tab="city"/.test(defaultLzHtml) && !/City map coming soon/i.test(defaultLzHtml));
const mapLzHtml = SM.renderMapModalBody({ actor: { location: ['Stanton', 'ArcCorp', 'Area18'] } }, { mapTab: 'city' });
check('landing-zone secondary tab renders City map coming soon + Star Map button', /City map coming soon/i.test(mapLzHtml) && /Area18/.test(mapLzHtml) && /data-map-tab="star"/.test(mapLzHtml));

console.log('v4.3.1 accuracy, navigation and human silhouette');
{
  for (const v of [0, -0, -0.001, 0.001, -0.049]) {
    check('VSI rounded zero ' + (Object.is(v,-0)?'negative zero':String(v)), ctx.zgVsiText(v) === '0.0', ctx.zgVsiText(v));
  }
  check('VSI positive and negative signs', ctx.zgVsiText(2.34) === '+2.3' && ctx.zgVsiText(-2.34) === '-2.3');
  check('VSI missing stays unavailable', [null,undefined,'',NaN,Infinity].every(v => ctx.zgVsiText(v) === '—'));
  check('VSI two decimal precision', ctx.zgVsiText(-0.001,2) === '0.00' && ctx.zgVsiText(-0.12,2) === '-0.12');

  for (const v of [0,0.1,0.5,1,1.01,100]) {
    check('packet loss is already percent: ' + v, ctx.zgPacketLossText(v) === v.toFixed(1) + '%');
  }
  check('packet loss missing stays unavailable', [null,undefined,NaN,Infinity,'0.5'].every(v => ctx.zgPacketLossText(v) === '—'));

  const r = (loc,ids) => SM.resolveLocation(loc,ids);
  const shubin = r(['Stanton','microTech','Shubin Mining Facility SM0-10']);
  check('generic Shubin facility stays under microTech', shubin.system === 'stanton' && shubin.body === 'microtech', JSON.stringify(shubin));
  const unknownShubin = r(['Unknown','Shubin Mining Facility']);
  check('unknown system with generic Shubin remains unresolved', !unknownShubin.system && !unknownShubin.body, JSON.stringify(unknownShubin));
  check('unparented generic Shubin remains unresolved', !r(['Shubin Mining Facility']).system);
  const conflict = r(['Nyx','Stanton','Crusader','Daymar']);
  check('conflicting systems never resolve to unrelated body', conflict.unresolved && !conflict.body, JSON.stringify(conflict));
  const wrongParent = r(['Stanton','microTech','Daymar']);
  check('moon outside its parent remains unresolved', wrongParent.system === 'stanton' && !wrongParent.body && wrongParent.unresolved, JSON.stringify(wrongParent));
  const stable = r(['Localized system','Localized planet','Localized moon'],['stanton','stanton.crusader','stanton.daymar']);
  check('stable IDs resolve independently of display names', stable.system === 'stanton' && stable.body === 'daymar', JSON.stringify(stable));
  check('unknown system does not match later known body', !r(['Unknown System','Daymar']).system);
  check('fuzzy facility text does not identify a body', !r(['Near Daymar Outpost']).body);
  const special=String.fromCharCode(...[46,42,43,63,94,36,123,125,40,41,124,91,93,92]);
  check('regex escaping matches literal special characters', [...special].every(c => new RegExp('^'+SM.escapeRegex(c)+'$').test(c)) && new RegExp('^'+SM.escapeRegex(special)+'$').test(special) && !new RegExp('^'+SM.escapeRegex('a.b')+'$').test('axb'));

  const pyro=SM.SYSTEMS.pyro;
  const pyro5=pyro.bodies.find(b=>b.key==='pyro5');
  check('Pyro IV is a satellite of Pyro V', !pyro.bodies.some(b=>b.key==='pyro4') && pyro5.moons.some(m=>m.key==='pyro4'));
  check('Pyro V map includes six moons', pyro5.moons.filter(m=>m.key!=='pyro4').length===6, pyro5.moons.map(m=>m.key).join(','));
  const nyx=SM.SYSTEMS.nyx;
  const glaciem=nyx.bodies.find(b=>b.label==='Glaciem Ring');
  check('Delamar lies in Glaciem Ring between Nyx II and III', glaciem && glaciem.kind==='belt' && glaciem.moons.some(m=>m.key==='delamar') && nyx.bodies.find(b=>b.key==='nyx2').orbit < nyx.beltOrbit && nyx.beltOrbit < nyx.bodies.find(b=>b.key==='nyx3').orbit);
  const halo=SM.SYSTEMS.stanton.bodies.find(b=>b.key==='aaron_halo');
  check('Aaron Halo is rendered as a belt', halo.kind==='belt' && /AARON HALO/i.test(SM.renderStarMapSVG('stanton',null)));
  check('stale map clears current-location marker', !/class="sm-beacon"/.test(SM.renderMapModalBody({actor:{location:['Nyx','Delamar']}},{stale:'STALE'})));
  check('map legend identifies schematic positions', /not to scale/i.test(mapSpaceHtml) && /not live/i.test(mapSpaceHtml));

  for(const kind of ['gear','vtol','quantum','transformation','masterMode']) {
    const unknown=kind==='quantum'?{quantum:{state:99}}:{[kind]:99};
    check(kind+' unknown enum remains Unknown',G.stateIconInfo(kind,unknown).status==='Unknown',JSON.stringify(G.stateIconInfo(kind,unknown)));
    check(kind+' missing enum remains Not reported',G.stateIconInfo(kind,{}).status==='Not reported');
  }
  check('unknown door state does not imply closed',G.stateIconInfo('doors',{doors:{open:99}}).status==='Unknown');
  const lockOnly=G.stateIconInfo('doors',{doors:{lock:'LOCKED'}});
  check('known lock is preserved when door state is missing',lockOnly.doorStatus==='Not reported' && lockOnly.lockStatus==='Locked');
  const closedLocked=G.buildStateIcons({doors:{open:'CLOSED',lock:'LOCKED'}},['doors']);
  check('door and lock are displayed separately',closedLocked.includes('>Closed<') && closedLocked.includes('Lock: Locked'));
  check('unknown lock remains Unknown',G.stateIconInfo('doors',{doors:{open:'OPENED',lock:99}}).lockStatus==='Unknown');

  const delivery=JSON.parse(JSON.stringify(salvSnap));
  delivery.actor.contract={title:'Delivery Assignment',objective:'Deliver package',done:1,total:2};
  delivery.session.webDelta=true;
  const deliveryHtml=renderGlance(delivery);
  check('salvage labels report only measured data',deliveryHtml.includes('SHIP SPEED') && deliveryHtml.includes('TRACKED CONTRACT') && deliveryHtml.includes('NET aUEC CHANGE') && deliveryHtml.includes('Since app start/reset') && !/DRIFT SPEED|ACTIVE SALVAGE CONTRACT|SESSION EARNINGS/.test(deliveryHtml));
  delivery.session.webDelta=false;
  const hiddenHtml=renderGlance(delivery);
  check('web visibility hides Glance salvage balance change',!hiddenHtml.includes('+68,500 aUEC') && !hiddenHtml.includes('NET aUEC CHANGE'));
  delivery.actor.contract=null;
  delete delivery.session.uecDelta;
  const optionalHtml=renderGlance(delivery);
  check('salvage missing optional contract and delta remain unreported',optionalHtml.includes('No contract currently tracked') && !optionalHtml.includes('+68,500 aUEC'));

  const dashboard=fs.readFileSync(path.join(web,'dashboard.html'),'utf8');
  const app=fs.readFileSync(path.join(web,'app.js'),'utf8');
  for(const id of ['backToGlanceBtn','backToGlanceFooterBtn','backToGlanceStandbyBtn','backToGlanceQuantumBtn']) {
    check(id+' exists and is wired to Glance',dashboard.includes('id="'+id+'"') && app.includes("'"+id+"'") && app.includes("$(id).addEventListener('click', () => setViewMode('glance'))"));
  }

  const healthy=V.renderMobiAnatomySVG(1,false);
  const injured=V.renderMobiAnatomySVG(0.4,false);
  const down=V.renderMobiAnatomySVG(0.1,true);
  const unknownHealth=V.renderMobiAnatomySVG(null,false);
  check('human silhouette uses supplied theme-aware artwork',healthy.includes('mg-human-suit') && healthy.includes('currentColor') && healthy.includes('viewBox="0 0 140 270"') && healthy.includes('mg-anatomy-svg') && healthy.includes('var(--accent)'));
  check('human silhouette retains overall health states',injured.includes('#f59e0b') && down.includes('#ff5a5f') && unknownHealth.includes('#94a3b8'));
  check('human silhouette is a complete SVG',healthy.startsWith('<svg') && healthy.endsWith('</svg>') && !healthy.includes('NaN'));
}


// ---------- v4.4.0 feature unit tests ----------
console.log('\n--- v4.4.0: Master Mode Badge, On-Ring Shields, Power-State & Animated Vitals ---');
{
  // 1. Master Mode Badge mapping
  const scm = ctx.zgMasterModeBadgeInfo({ vehicle: { masterMode: 'SCM' } }, 'SPACESHIP');
  const nav = ctx.zgMasterModeBadgeInfo({ vehicle: { masterMode: 'NAVIGATION' } }, 'SPACESHIP');
  const navShort = ctx.zgMasterModeBadgeInfo({ vehicle: { masterMode: 'NAV' } }, 'SALVAGE');
  const stealth = ctx.zgMasterModeBadgeInfo({ vehicle: { masterMode: 'STEALTH' } }, 'SPACESHIP');
  const unk = ctx.zgMasterModeBadgeInfo({ vehicle: { masterMode: 'FUTURE_MODE' } }, 'SPACESHIP');
  const unrep = ctx.zgMasterModeBadgeInfo({ vehicle: {} }, 'SPACESHIP');
  const onFoot = ctx.zgMasterModeBadgeInfo({ vehicle: { masterMode: 'SCM' } }, 'ON_FOOT');
  check('master mode SCM -> visible blue badge', scm.visible && scm.text === 'SCM' && scm.cls === 'mm-scm');
  check('master mode NAVIGATION -> visible purple NAV badge', nav.visible && nav.text === 'NAV' && nav.cls === 'mm-nav');
  check('master mode NAV short -> visible purple NAV badge', navShort.visible && navShort.text === 'NAV' && navShort.cls === 'mm-nav');
  check('master mode STEALTH -> visible stealth badge', stealth.visible && stealth.text === 'STEALTH' && stealth.cls === 'mm-stealth');
  check('master mode unknown -> dimmed dash', unk.visible && unk.text === '—' && unk.cls === 'mm-unknown');
  check('master mode unreported -> dimmed dash', unrep.visible && unrep.text === '—' && unrep.cls === 'mm-unknown');
  check('master mode hidden on foot', !onFoot.visible);

  // 2. Shield ring on-ring labels
  const s4 = V.renderConditionSVG({ vehicle: { name: 'Anvil Liberator' }, faces: [0.92, 0.88, 0.95, 0.76], level: 0.88 }).html;
  check('4-face ring places FRONT/AFT/PORT/STBD SVG pills on ring',
    s4.includes('data-shield-face="front"') && s4.includes('data-shield-face="aft"') &&
    s4.includes('data-shield-face="port"') && s4.includes('data-shield-face="stbd"') &&
    s4.includes('92%') && s4.includes('88%') && s4.includes('95%') && s4.includes('76%'));
  const s1 = V.renderConditionSVG({ vehicle: { name: 'Aegis Sabre' }, faces: [0.74], level: 0.74 }).html;
  check('1-face bubble ring places single centered BUBBLE SHIELD pill',
    s1.includes('data-shield-face="bubble"') && s1.includes('BUBBLE SHIELD') && s1.includes('74%') && !s1.includes('data-shield-face="port"'));
  const sAgg = V.renderConditionSVG({ vehicle: { name: 'Ship' }, faces: [], level: 0.60 }).html;
  check('aggregate-only ring preserves LAYOUT NOT REPORTED',
    sAgg.includes('data-shield-face="layout"') && sAgg.includes('LAYOUT NOT REPORTED') && !sAgg.includes('BUBBLE'));

  // 3. Power-state controller transitions
  const pwr = ctx.zgCreatePowerController({ bootDurationMs: 2000, flickerDurationMs: 750 });
  const shipCtx = { mode: 'SPACESHIP' };
  const snapOn = { status: 'live', vehicle: { power: { Powerplant: true } } };
  const snapOff = { status: 'live', vehicle: { power: { Powerplant: false } } };
  const snapNoPower = { status: 'live', vehicle: {} };

  // First load already powered ON -> no boot sequence
  check('power first-load ON -> instant on (no boot)', pwr.update(snapOn, shipCtx, 1000, false).phase === 'on');
  // Transition ON -> OFF -> flicker_off then offline
  check('power ON->OFF enters flicker_off', pwr.update(snapOff, shipCtx, 2000, false).phase === 'flicker_off');
  check('power flicker mid-way stays flicker_off', pwr.update(snapOff, shipCtx, 2400, false).phase === 'flicker_off');
  check('power flicker completes -> offline', pwr.update(snapOff, shipCtx, 2800, false).phase === 'offline');
  // Transition OFF -> ON -> booting for 2s then on
  const b0 = pwr.update(snapOn, shipCtx, 3000, false);
  check('power OFF->ON enters booting', b0.phase === 'booting' && b0.progress === 0);
  const b1 = pwr.update(snapOn, shipCtx, 4000, false);
  check('power booting halfway advances progress and stepIndex', b1.phase === 'booting' && b1.progress === 0.5 && b1.stepIndex === 2);
  check('power booting completes at 2s -> on', pwr.update(snapOn, shipCtx, 5050, false).phase === 'on');
  // Unreported power or on-foot never gets stuck dark
  pwr.update(snapOff, shipCtx, 6000, true);
  check('power reduced motion ON->OFF is instant offline', pwr.getPhase() === 'offline');
  check('power reduced motion OFF->ON is instant on', pwr.update(snapOn, shipCtx, 6100, true).phase === 'on');
  pwr.update(snapOff, shipCtx, 6200, true);
  check('power unreported clears offline (never stuck dark)', pwr.update(snapNoPower, shipCtx, 6300, false).phase === 'on');
  pwr.reset();
  check('power first-load OFF starts directly offline (no flicker)', pwr.update(snapOff, shipCtx, 7000, false).phase === 'offline');
  check('power on-foot clears offline', pwr.update(snapOff, { mode: 'ON_FOOT' }, 7100, false).phase === 'on');

  // 4. Vitals thresholds & ECG BPM tracking
  check('health thresholds: normal/warn/crit/unrep',
    ctx.zgClassifyVital('health', 0.95) === 'normal' &&
    ctx.zgClassifyVital('health', 0.45) === 'warn' &&
    ctx.zgClassifyVital('health', 0.25) === 'crit' &&
    ctx.zgClassifyVital('health', 0.04) === 'crit' &&
    ctx.zgClassifyVital('health', null) === 'unrep');
  check('oxygen thresholds: normal/warn/crit',
    ctx.zgClassifyVital('oxygen', 0.80) === 'normal' &&
    ctx.zgClassifyVital('oxygen', 0.40) === 'warn' &&
    ctx.zgClassifyVital('oxygen', 0.20) === 'crit');
  check('body temp thresholds: normal/warn/crit',
    ctx.zgClassifyVital('tempC', 36.8) === 'normal' &&
    ctx.zgClassifyVital('tempC', 34.2) === 'warn' &&
    ctx.zgClassifyVital('tempC', 39.8) === 'warn' &&
    ctx.zgClassifyVital('tempC', 32.0) === 'crit' &&
    ctx.zgClassifyVital('tempC', 42.0) === 'crit');
  check('heart rate thresholds: normal/warn/crit',
    ctx.zgClassifyVital('heartRate', 72) === 'normal' &&
    ctx.zgClassifyVital('heartRate', 45) === 'warn' &&
    ctx.zgClassifyVital('heartRate', 135) === 'warn' &&
    ctx.zgClassifyVital('heartRate', 35) === 'crit' &&
    ctx.zgClassifyVital('heartRate', 165) === 'crit');
  check('intoxication thresholds: normal/warn/crit',
    ctx.zgClassifyVital('intoxication', 0) === 'normal' &&
    ctx.zgClassifyVital('intoxication', 1) === 'warn' &&
    ctx.zgClassifyVital('intoxication', 2) === 'crit' &&
    ctx.zgClassifyVital('intoxication', 3) === 'crit');
  check('ECG period tracks reported BPM',
    ctx.zgEcgDurationSec(60) === 1 &&
    ctx.zgEcgDurationSec(120) === 0.5 &&
    ctx.zgEcgDurationSec(150) === 0.4 &&
    ctx.zgEcgDurationSec(null) === null);

  const vtHtml = ctx.zgRenderVitalsTiles({
    health: { cur: 20, max: 100 },
    oxygen: { cur: 42, max: 100 },
    tempC: 39.6,
    heartRate: 120,
    intoxication: 2
  });
  check('vitals tiles render 5 animated tiles + Stamina Not reported + --ecg-dur',
    vtHtml.includes('data-vital-kind="health"') && vtHtml.includes('vt-crit') &&
    vtHtml.includes('data-vital-kind="oxygen"') && vtHtml.includes('vt-warn') &&
    vtHtml.includes('data-vital-kind="tempC"') &&
    vtHtml.includes('--ecg-dur:0.5s') &&
    vtHtml.includes('data-vital-kind="intoxication"') && vtHtml.includes('BDL 2/3') &&
    vtHtml.includes('STAMINA') && vtHtml.includes('Not reported'));

  const onFootGlance = renderGlance({
    status: 'live',
    actor: {
      locomotion: 'ON_FOOT',
      location: ['Stanton', 'microTech', 'New Babbage'],
      vitals: { health: { cur: 95, max: 100 }, oxygen: { cur: 100, max: 100 }, tempC: 36.5, heartRate: 60, intoxication: 0 }
    }
  });
  check('Glance On-Foot renders APP THRESHOLD badge and animated vitals stack',
    onFootGlance.includes('APP THRESHOLD') && onFootGlance.includes('mg-vitals-stack') && onFootGlance.includes('--ecg-dur:1s'));
}

console.log('v4.4.1 Glance altitude and NAV warnings');
{
  const fixtures = JSON.parse(fs.readFileSync(path.join(here, 'browser_fixtures.json'), 'utf8'));
  const clone = x => JSON.parse(JSON.stringify(x));
  const make = mode => {
    const s = clone(fixtures[mode === 'salvage' ? 'salvage' : mode === 'turret' ? 'turret' : 'anvil']);
    if (mode === 'ground') s.vehicle.type = 'GROUND';
    if (mode === 'mining') s.actor.operatorMode = 'MINING';
    if (mode === 'quantum') s.vehicle.quantum = { state:'TRAVELING', dest:'microTech', remainKm:100, eta:10 };
    return s;
  };
  const render = (s, mode) => {
    const c = ctx.zgResolveContext(s);
    if (mode === 'crew') c.mode = 'SEATED';
    const box = { innerHTML:'' };
    G.render(box, s, c, {});
    return box.innerHTML;
  };
  const alt = (html, kind) => {
    const m = html.match(new RegExp('<div id="glAlt-' + kind + '"[^>]*>(.*?)</div><div[^>]*>(.*?)</div></div>'));
    return m ? (m[1] + ' ' + m[2]).replace(/<[^>]+>/g,'') : null;
  };
  for (const mode of ['pilot','salvage','turret','ground','crew','mining','quantum']) {
    const s=make(mode), v=s.vehicle;
    v.altitude=4280.4; v.radarAlt=1240.2;
    let out=render(s,mode);
    check(mode+' Glance shows reported ASL and AGL using Expanded meter formatting',
      alt(out,'asl')==='ALT ASL 4,280m' && alt(out,'agl')==='RADAR ALT (AGL) 1,240m', JSON.stringify([alt(out,'asl'),alt(out,'agl')]));
    v.altitude=0; v.radarAlt=0;
    out=render(s,mode);
    check(mode+' Glance preserves explicitly reported zero altitude',alt(out,'asl')==='ALT ASL 0m' && alt(out,'agl')==='RADAR ALT (AGL) 0m');
    for(const missing of [null,undefined,NaN,Infinity,-Infinity,1000000,2000000,'','100']) {
      v.altitude=missing; v.radarAlt=null;
      out=render(s,mode);
      check(mode+' Glance hides unavailable altitude '+String(missing),
        !out.includes('glAlt-') && !/>ALT ASL<|>RADAR ALT \(AGL\)<|>ALTITUDE</.test(out));
    }
    delete v.altitude; delete v.radarAlt;
    check(mode+' Glance hides absent altitude fields',!render(s,mode).includes('glAlt-'));
    v.altitude=-25;
    out=render(s,mode);
    check(mode+' Glance shows ASL independently when radar is absent',alt(out,'asl')==='ALT ASL -25m' && alt(out,'agl')===null);
    delete v.altitude; v.radarAlt=15000;
    out=render(s,mode);
    check(mode+' Glance shows radar independently in meters',alt(out,'asl')===null && alt(out,'agl')==='RADAR ALT (AGL) 15,000m');
  }
  for(const loco of ['ON_FOOT','EVA']) {
    const s=make('pilot');
    s.actor.locomotion=loco;
    check(loco+' Glance hides altitude even with stale vehicle data',!renderGlance(s).includes('glAlt-'));
  }
  {
    const s=make('pilot');s.vehicle=null;
    check('seat without vehicle telemetry hides altitude',!renderGlance(s).includes('glAlt-'));
  }

  for(const mode of ['NAVIGATION','NAV','SCM',undefined,null,'','UNKNOWN','STEALTH']) {
    const nav=mode==='NAVIGATION'||mode==='NAV';
    for(const kind of ['pilot','salvage','turret','ground']) {
      const s=make(kind),v=s.vehicle;
      if(mode===undefined)delete v.masterMode;else v.masterMode=mode;
      v.shieldLevel=0;v.shieldFaces=[0,0,0.4,1];
      v.hull=0.2;v.h2=0.1;v.qtFuel=0.05;
      v.annunciators=[
        {name:'WPN',state:'major-flash'},{name:'SHLD',state:'minor'},
        {name:'PWR',state:'major'},{name:'QDRV',state:'minor-flash'},
        {name:'MISL',state:'minor'},{name:'FUEL',state:'major'}
      ];
      const before=JSON.stringify(s);
      const out=renderGlance(s);
      const banner=out.slice(0,out.indexOf('<div class="gl-zones-3')>=0?out.indexOf('<div class="gl-zones-3'):out.indexOf('<div class="gl-surface-grid'));
      const suppressedAbsent=!banner.includes('WEAPONS WARNING')&&!banner.includes('SHIELDS CAUTION')&&!banner.includes('SHIELDS LOW');
      const present=banner.includes('WEAPONS WARNING')&&banner.includes('SHIELDS CAUTION')&&banner.includes('SHIELDS LOW');
      const others=['POWER WARNING','QUANTUM DRIVE CAUTION','MISSILE LOCK CAUTION','FUEL WARNING','HULL CRITICAL','HYDROGEN LOW','QUANTUM FUEL LOW'].every(t=>banner.includes(t));
      const count=(nav?7:10)+' active';
      check('Glance '+kind+' '+(mode===undefined?'missing mode':String(mode))+' filters only NAV weapon and shield alerts',
        (nav?suppressedAbsent:present)&&others&&banner.includes(count),banner);
      check('Glance '+kind+' '+(mode===undefined?'missing mode':String(mode))+' preserves telemetry values',JSON.stringify(s)===before && out.includes('0%'));
      if(kind==='salvage') {
        const cautions=(out.match(/<div class="gl-salv-anns">(.*?)<\/div>/)||[])[1]||'';
        check('Salvage caution chips '+String(mode)+' follow master mode',
          nav ? (!cautions.includes('WPN')&&!cautions.includes('SHLD')&&cautions.includes('PWR')) : (cautions.includes('WPN')&&cautions.includes('SHLD')));
      }
    }
  }
  {
    const s=make('pilot'),v=s.vehicle;
    v.shieldLevel=0.1;v.shieldFaces=[0.1,0.4,0.7,null];
    const draw=()=>V.renderConditionSVG({vehicle:v,faces:v.shieldFaces,level:v.shieldLevel}).html;
    v.masterMode='SCM';const scm=draw();
    v.masterMode='NAVIGATION';const nav=draw();
    check('NAV shield rings use neutral colors and retain reported percentages',
      scm.includes('var(--crit')&&!nav.includes('var(--crit')&&!nav.includes('var(--warn')&&nav.includes('10%')&&nav.includes('40%')&&nav.includes('70%'));
    v.masterMode='';check('unknown mode shield rings retain SCM warning colors',draw()===scm);
    v.masterMode='NAVIGATION';v.annunciators=[{name:'WPN',state:'major'},{name:'SHLD',state:'major-flash'}];
    s.actor.vitals={};s.actor.environment={};s.forceFeedback={};
    const out=renderGlance(s);
    check('NAV with only weapon and shield alerts shows no Glance warning count',out.includes('ALL REPORTED SYSTEMS NOMINAL')&&!out.includes(' active ·'));
    s.status='stale';
    check('NAV does not hide stale telemetry warning',renderGlance(s).includes('TELEMETRY STALE'));
    check('NAV does not hide bridge disconnect warning',renderGlance(s,{bridgeConnected:false}).includes('BRIDGE CONNECTION LOST'));
  }
}

const { runBrowserTests } = await import('./test_browser.mjs');
await runBrowserTests(check);

console.log(String.fromCharCode(10) + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
