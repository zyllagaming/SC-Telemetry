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
  ['doors', { doors: { open: 'CLOSED', lock: 'LOCKED' } }, 'Locked', 'active', true],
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
  ['transformation', { transformation: 'DEPLOYED' }, 'Deployed', 'active', true],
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
const mapLzHtml = SM.renderMapModalBody({ actor: { location: ['Stanton', 'ArcCorp', 'Area18'] } });
check('major LZ renders City map coming soon + Star Map button', /City map coming soon/i.test(mapLzHtml) && /Area18/.test(mapLzHtml) && /data-map-tab="star"/.test(mapLzHtml));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
