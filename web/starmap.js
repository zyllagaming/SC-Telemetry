// ---------- ZG Telemetry Deck v4.3.0: Original Schematic Star Map & LZ View ----------
// 100% embedded, original geometric vector schematics (no ripped assets, no remote fetches).
// Schematic layout only — not to scale and does not claim live orbital positions.
(function (global) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  const LANDING_ZONES = [
    { key: 'area18', name: 'Area18', parent: 'ArcCorp', system: 'stanton', body: 'arccorp', match: ['area18', 'area 18'] },
    { key: 'lorville', name: 'Lorville', parent: 'Hurston', system: 'stanton', body: 'hurston', match: ['lorville'] },
    { key: 'new_babbage', name: 'New Babbage', parent: 'microTech', system: 'stanton', body: 'microtech', match: ['new babbage', 'newbabbage'] },
    { key: 'orison', name: 'Orison', parent: 'Crusader', system: 'stanton', body: 'crusader', match: ['orison'] }
  ];

  // Original schematic definitions (viewBox 0 0 760 440, star at 380,220)
  const SYSTEMS = {
    stanton: {
      key: 'stanton',
      label: 'Stanton',
      starName: 'STANTON',
      starSub: 'G-Type Main Sequence',
      orbits: [72, 118, 152, 194, 248],
      beltOrbit: 152,
      beltLabel: 'AARON HALO',
      bodies: [
        { key: 'hurston', label: 'Hurston', sub: 'Lorville', x: 308, y: 220, r: 12, kind: 'planet', match: ['hurston', 'lorville', 'everus'],
          moons: [
            { key: 'arial', label: 'Arial', x: 282, y: 196, match: ['arial'] },
            { key: 'aberdeen', label: 'Aberdeen', x: 274, y: 220, match: ['aberdeen', 'klescher'] },
            { key: 'magda', label: 'Magda', x: 282, y: 244, match: ['magda'] },
            { key: 'ita', label: 'Ita', x: 334, y: 256, match: ['ita'] }
          ]
        },
        { key: 'crusader', label: 'Crusader', sub: 'Orison', x: 468, y: 142, r: 16, kind: 'gas', match: ['crusader', 'orison', 'seraphim', 'port olisar'],
          moons: [
            { key: 'cellin', label: 'Cellin', x: 444, y: 112, match: ['cellin'] },
            { key: 'daymar', label: 'Daymar', x: 492, y: 112, match: ['daymar', 'scd-1', 'shubin'] },
            { key: 'yela', label: 'Yela', x: 506, y: 144, match: ['yela', 'grim hex', 'grimhex'] }
          ]
        },
        { key: 'aaron_halo', label: 'Aaron Halo', sub: 'Asteroid Belt', x: 380, y: 68, r: 7, kind: 'belt', match: ['aaron halo', 'halo', 'belt sector'], moons: [] },
        { key: 'arccorp', label: 'ArcCorp', sub: 'Area18', x: 544, y: 318, r: 12, kind: 'planet', match: ['arccorp', 'arc corp', 'area18', 'area 18', 'baijini'],
          moons: [
            { key: 'lyria', label: 'Lyria', x: 576, y: 304, match: ['lyria'] },
            { key: 'wala', label: 'Wala', x: 574, y: 336, match: ['wala'] }
          ]
        },
        { key: 'microtech', label: 'microTech', sub: 'New Babbage', x: 168, y: 102, r: 13, kind: 'planet', match: ['microtech', 'micro tech', 'new babbage', 'newbabbage', 'port tressler', 'tressler'],
          moons: [
            { key: 'calliope', label: 'Calliope', x: 132, y: 88, match: ['calliope'] },
            { key: 'clio', label: 'Clio', x: 128, y: 114, match: ['clio'] },
            { key: 'euterpe', label: 'Euterpe', x: 120, y: 138, match: ['euterpe'] }
          ]
        }
      ],
      jumps: [
        { label: 'PYRO JP', target: 'pyro', x: 668, y: 124 },
        { label: 'NYX JP', target: 'nyx', x: 106, y: 344 }
      ]
    },
    pyro: {
      key: 'pyro',
      label: 'Pyro',
      starName: 'PYRO',
      starSub: 'Flare Star · Unclaimed',
      orbits: [58, 96, 134, 174, 212, 250],
      beltOrbit: 0,
      beltLabel: '',
      bodies: [
        { key: 'pyro1', label: 'Pyro I', sub: 'Charred World', x: 438, y: 220, r: 8, kind: 'planet', match: ['pyro i', 'pyro 1'], moons: [] },
        { key: 'monox', label: 'Monox', sub: 'Pyro II', x: 314, y: 152, r: 10, kind: 'planet', match: ['monox', 'pyro ii', 'pyro 2', 'checkmate'], moons: [] },
        { key: 'bloom', label: 'Bloom', sub: 'Pyro III', x: 492, y: 146, r: 11, kind: 'planet', match: ['bloom', 'pyro iii', 'pyro 3', 'orbituary'], moons: [] },
        { key: 'pyro4', label: 'Pyro IV', sub: 'Fallow', x: 248, y: 314, r: 10, kind: 'planet', match: ['pyro iv', 'pyro 4'], moons: [] },
        { key: 'pyro5', label: 'Pyro V', sub: 'Gas Giant', x: 562, y: 298, r: 15, kind: 'gas', match: ['pyro v', 'pyro 5', 'ignis', 'vatra', 'adir', 'fairo', 'fuego', 'vuur'], moons: [] },
        { key: 'terminus', label: 'Terminus', sub: 'Ruin Station', x: 156, y: 120, r: 11, kind: 'planet', match: ['terminus', 'pyro vi', 'pyro 6', 'ruin station', 'ruin'], moons: [] }
      ],
      jumps: [
        { label: 'STANTON JP', target: 'stanton', x: 104, y: 344 },
        { label: 'NYX JP', target: 'nyx', x: 668, y: 124 }
      ]
    },
    nyx: {
      key: 'nyx',
      label: 'Nyx',
      starName: 'NYX',
      starSub: 'F-Type · Frontier',
      orbits: [76, 134, 186, 236],
      beltOrbit: 134,
      beltLabel: 'GLACIEM RING',
      bodies: [
        { key: 'nyx1', label: 'Nyx I', sub: 'Coreless', x: 456, y: 220, r: 9, kind: 'planet', match: ['nyx i', 'nyx 1'], moons: [] },
        { key: 'delamar', label: 'Delamar', sub: 'Levski', x: 274, y: 142, r: 11, kind: 'planet', match: ['delamar', 'levski', 'glaciem'], moons: [] },
        { key: 'nyx2', label: 'Nyx II', sub: 'Acidic', x: 536, y: 312, r: 11, kind: 'planet', match: ['nyx ii', 'nyx 2'], moons: [] },
        { key: 'nyx3', label: 'Nyx III', sub: 'Ice Giant', x: 174, y: 316, r: 14, kind: 'gas', match: ['nyx iii', 'nyx 3'], moons: [] }
      ],
      jumps: [
        { label: 'STANTON JP', target: 'stanton', x: 668, y: 124 },
        { label: 'PYRO JP', target: 'pyro', x: 106, y: 114 }
      ]
    }
  };

  function hasWord(haystack, needle) {
    const escRe = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\  function normTokens(loc) {');
    return new RegExp('(^|[^a-z0-9])' + escRe + '([^a-z0-9]|$)').test(haystack);
  }

  function normTokens(loc) {
    if (!Array.isArray(loc) || !loc.length) return [];
    return loc.map(function (x) { return String(x || '').trim(); }).filter(Boolean);
  }

  function resolveLocation(loc) {
    const raw = normTokens(loc);
    const joined = raw.join(' · ').toLowerCase();
    const res = { system: null, body: null, bodyLabel: null, landingZone: null, raw: raw };
    if (!raw.length) return res;

    // 1. Landing zone check (major LZs)
    for (let i = 0; i < LANDING_ZONES.length; i++) {
      const lz = LANDING_ZONES[i];
      if (lz.match.some(function (m) { return hasWord(joined, m); })) {
        res.landingZone = lz;
        res.system = lz.system;
        res.body = lz.body;
        res.bodyLabel = lz.parent;
        break;
      }
    }

    // 2. Explicit system name
    if (!res.system) {
      if (joined.includes('stanton')) res.system = 'stanton';
      else if (joined.includes('pyro')) res.system = 'pyro';
      else if (joined.includes('nyx') || joined.includes('delamar') || joined.includes('levski')) res.system = 'nyx';
    }

    // 3. Body / moon match across systems (most specific first: moons, then planets)
    const sysOrder = res.system ? [res.system] : ['stanton', 'pyro', 'nyx'];
    for (let sIdx = 0; sIdx < sysOrder.length; sIdx++) {
      const sys = SYSTEMS[sysOrder[sIdx]];
      for (let bIdx = 0; bIdx < sys.bodies.length; bIdx++) {
        const b = sys.bodies[bIdx];
        const moons = b.moons || [];
        for (let mIdx = 0; mIdx < moons.length; mIdx++) {
          const mn = moons[mIdx];
          if (mn.match.some(function (m) { return hasWord(joined, m); })) {
            res.system = sys.key;
            res.body = mn.key;
            res.bodyLabel = mn.label + ' (' + b.label + ')';
            return res;
          }
        }
      }
      for (let bIdx = 0; bIdx < sys.bodies.length; bIdx++) {
        const b = sys.bodies[bIdx];
        if (b.match.some(function (m) { return hasWord(joined, m); })) {
          res.system = sys.key;
          if (!res.body) {
            res.body = b.key;
            res.bodyLabel = b.label;
          }
          return res;
        }
      }
    }
    return res;
  }

  function renderStarMapSVG(systemKey, matchedBodyKey) {
    const sys = SYSTEMS[systemKey] || SYSTEMS.stanton;
    const cx = 380, cy = 220;
    let out = '<svg class="sm-svg" viewBox="0 0 760 440" role="img" aria-label="' + esc(sys.label) + ' schematic star map">';

    // Subtle schematic grid crosshairs
    out += '<g stroke="currentColor" stroke-opacity="0.08" stroke-width="1">';
    out += '<line x1="20" y1="' + cy + '" x2="740" y2="' + cy + '"/>';
    out += '<line x1="' + cx + '" y1="16" x2="' + cx + '" y2="424"/>';
    out += '</g>';

    // Orbital rings (schematic ellipses to fit 760x440 cleanly)
    out += '<g fill="none" stroke="currentColor">';
    sys.orbits.forEach(function (r) {
      const isBelt = sys.beltOrbit && r === sys.beltOrbit;
      const rx = Math.round(r * 1.15);
      const ry = Math.round(r * 0.78);
      out += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '"'
        + ' stroke-opacity="' + (isBelt ? '0.28' : '0.14') + '"'
        + ' stroke-width="' + (isBelt ? '4' : '1') + '"'
        + (isBelt ? ' stroke-dasharray="3 6"' : '') + '/>';
    });
    out += '</g>';

    if (sys.beltLabel && sys.beltOrbit) {
      out += '<text x="' + cx + '" y="' + (cy + Math.round(sys.beltOrbit * 0.78) + 14) + '" text-anchor="middle" fill="currentColor" fill-opacity="0.4" font-size="9" letter-spacing="2">' + esc(sys.beltLabel) + '</text>';
    }

    // Central star
    out += '<circle cx="' + cx + '" cy="' + cy + '" r="28" fill="var(--accent)" fill-opacity="0.10"/>';
    out += '<circle cx="' + cx + '" cy="' + cy + '" r="17" fill="var(--accent)" fill-opacity="0.24" stroke="var(--accent)" stroke-width="1.5"/>';
    out += '<circle cx="' + cx + '" cy="' + cy + '" r="7" fill="var(--accent)"/>';
    out += '<text x="' + cx + '" y="' + (cy + 34) + '" text-anchor="middle" fill="currentColor" font-size="11" font-weight="700" letter-spacing="1.6">' + esc(sys.starName) + '</text>';
    out += '<text x="' + cx + '" y="' + (cy + 46) + '" text-anchor="middle" fill="currentColor" fill-opacity="0.48" font-size="9">' + esc(sys.starSub) + '</text>';

    // Jump points
    (sys.jumps || []).forEach(function (jp) {
      out += '<g class="sm-jp" transform="translate(' + jp.x + ',' + jp.y + ')">';
      out += '<polygon points="0,-8 8,0 0,8 -8,0" fill="var(--accent)" fill-opacity="0.15" stroke="var(--accent)" stroke-width="1.4" stroke-dasharray="2 2"/>';
      out += '<circle cx="0" cy="0" r="2.2" fill="var(--accent)"/>';
      out += '<text x="0" y="20" text-anchor="middle" fill="var(--accent)" font-size="9.5" font-weight="700" letter-spacing="1">' + esc(jp.label) + '</text>';
      out += '</g>';
    });

    // Planets & moons
    let beacon = null;
    sys.bodies.forEach(function (b) {
      const isHit = matchedBodyKey === b.key;
      if (isHit) beacon = { x: b.x, y: b.y, r: b.r + 10, label: b.label };

      out += '<g class="sm-body' + (isHit ? ' is-here' : '') + '">';
      if (b.kind === 'gas') {
        out += '<ellipse cx="' + b.x + '" cy="' + b.y + '" rx="' + (b.r + 8) + '" ry="' + Math.round((b.r + 8) * 0.34) + '" fill="none" stroke="currentColor" stroke-opacity="0.32" stroke-width="1.2" transform="rotate(-14 ' + b.x + ' ' + b.y + ')"/>';
      }
      out += '<circle cx="' + b.x + '" cy="' + b.y + '" r="' + b.r + '" fill="' + (isHit ? 'var(--accent)' : 'currentColor') + '" fill-opacity="' + (isHit ? '0.28' : '0.14') + '" stroke="' + (isHit ? 'var(--accent)' : 'currentColor') + '" stroke-width="' + (isHit ? '2.2' : '1.4') + '"/>';
      out += '<text x="' + b.x + '" y="' + (b.y - b.r - 6) + '" text-anchor="middle" fill="' + (isHit ? 'var(--accent)' : 'currentColor') + '" font-size="11.5" font-weight="700">' + esc(b.label) + '</text>';
      if (b.sub) {
        out += '<text x="' + b.x + '" y="' + (b.y + b.r + 12) + '" text-anchor="middle" fill="currentColor" fill-opacity="0.52" font-size="9">' + esc(b.sub) + '</text>';
      }
      out += '</g>';

      (b.moons || []).forEach(function (m) {
        const mHit = matchedBodyKey === m.key;
        if (mHit) beacon = { x: m.x, y: m.y, r: 12, label: m.label };
        out += '<g class="sm-moon' + (mHit ? ' is-here' : '') + '">';
        out += '<line x1="' + b.x + '" y1="' + b.y + '" x2="' + m.x + '" y2="' + m.y + '" stroke="currentColor" stroke-opacity="0.16" stroke-width="0.9"/>';
        out += '<circle cx="' + m.x + '" cy="' + m.y + '" r="3.6" fill="' + (mHit ? 'var(--accent)' : 'currentColor') + '" fill-opacity="' + (mHit ? '0.95' : '0.65') + '"/>';
        out += '<text x="' + m.x + '" y="' + (m.y - 7) + '" text-anchor="middle" fill="' + (mHit ? 'var(--accent)' : 'currentColor') + '" fill-opacity="' + (mHit ? '1' : '0.72') + '" font-size="8.5" font-weight="' + (mHit ? '700' : '500') + '">' + esc(m.label) + '</text>';
        out += '</g>';
      });
    });

    // Player beacon ring
    if (beacon) {
      out += '<g class="sm-beacon">';
      out += '<circle cx="' + beacon.x + '" cy="' + beacon.y + '" r="' + beacon.r + '" fill="none" stroke="var(--accent)" stroke-width="1.8" stroke-dasharray="4 3"/>';
      out += '<circle cx="' + beacon.x + '" cy="' + beacon.y + '" r="' + (beacon.r + 6) + '" fill="none" stroke="var(--accent)" stroke-opacity="0.4" stroke-width="1"/>';
      const tagY = beacon.y > 70 ? (beacon.y - beacon.r - 18) : (beacon.y + beacon.r + 22);
      out += '<rect x="' + (beacon.x - 42) + '" y="' + (tagY - 10) + '" width="84" height="15" rx="4" fill="var(--accent)" fill-opacity="0.2" stroke="var(--accent)" stroke-width="1"/>';
      out += '<text x="' + beacon.x + '" y="' + (tagY + 1) + '" text-anchor="middle" fill="var(--accent)" font-size="8.5" font-weight="800" letter-spacing="1">YOU ARE HERE</text>';
      out += '</g>';
    }

    out += '</svg>';
    return out;
  }

  function renderMapModalBody(snapshot, opts) {
    const o = opts || {};
    const loc = snapshot && snapshot.actor ? snapshot.actor.location : null;
    const resolved = resolveLocation(loc);
    const activeSys = o.selectedSystem || resolved.system || 'stanton';
    const hasLZ = Boolean(resolved.landingZone);
    const activeTab = o.mapTab || (hasLZ ? 'city' : 'star');

    const locTrail = resolved.raw.length
      ? resolved.raw.join(' › ')
      : 'Location not reported by telemetry';

    const matchBadge = resolved.bodyLabel
      ? '<span class="sm-loc-badge">Matched: ' + esc(resolved.bodyLabel) + '</span>'
      : (resolved.system ? '<span class="sm-loc-badge">System: ' + esc(SYSTEMS[resolved.system].label) + '</span>' : '<span class="sm-loc-badge muted">Position not matched</span>');

    let viewToggle = '';
    if (hasLZ) {
      viewToggle =
        '<div class="sm-view-tabs" role="tablist">' +
          '<button type="button" class="ctl sm-tab' + (activeTab === 'city' ? ' ctl-accent' : '') + '" data-map-tab="city">City Map · ' + esc(resolved.landingZone.name) + '</button>' +
          '<button type="button" class="ctl sm-tab' + (activeTab === 'star' ? ' ctl-accent' : '') + '" data-map-tab="star">Star Map</button>' +
        '</div>';
    }

    let content = '';
    if (hasLZ && activeTab === 'city') {
      const lz = resolved.landingZone;
      content =
        '<div class="sm-lz-card">' +
          '<div class="sm-lz-icon" aria-hidden="true">' +
            '<svg viewBox="0 0 48 48" width="44" height="44" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
              '<rect x="6" y="10" width="36" height="28" rx="4" stroke-opacity="0.45"/>' +
              '<path d="M14 28h20M18 20h12M14 28l4-8M34 28l-4-8" stroke="var(--accent)"/>' +
              '<circle cx="16" cy="32" r="2" fill="var(--accent)"/><circle cx="32" cy="32" r="2" fill="var(--accent)"/>' +
            '</svg>' +
          '</div>' +
          '<div class="sm-lz-kicker">MAJOR LANDING ZONE DETECTED</div>' +
          '<div class="sm-lz-title">' + esc(lz.name) + ' · ' + esc(lz.parent) + '</div>' +
          '<div class="sm-lz-status">City map coming soon</div>' +
          '<p class="sm-lz-desc">Local tram &amp; district maps will appear here once original screenshots or traced schematics are bundled for ' + esc(lz.name) + '. Until then, you can view the ' + esc(SYSTEMS[lz.system].label) + ' schematic star map.</p>' +
          '<button type="button" class="ctl ctl-accent" data-map-tab="star">Open ' + esc(SYSTEMS[lz.system].label) + ' Star Map</button>' +
        '</div>';
    } else {
      const sysTabs = ['stanton', 'pyro', 'nyx'].map(function (k) {
        const s = SYSTEMS[k];
        const isCur = resolved.system === k;
        return '<button type="button" class="ctl sm-sys-btn' + (activeSys === k ? ' ctl-accent' : '') + '" data-map-sys="' + k + '">' +
          esc(s.label) + (isCur ? ' ●' : '') +
        '</button>';
      }).join('');
      const matchedInThisSys = (resolved.system === activeSys) ? resolved.body : null;
      content =
        '<div class="sm-sys-bar">' +
          '<div class="sm-sys-tabs">' + sysTabs + '</div>' +
          '<div class="sm-legend">Schematic diagram · not to scale or live orbital positions</div>' +
        '</div>' +
        '<div class="sm-canvas-wrap">' + renderStarMapSVG(activeSys, matchedInThisSys) + '</div>';
    }

    return (
      '<div class="sm-loc-bar">' +
        '<div class="sm-loc-trail"><span class="sm-loc-lbl">CURRENT LOCATION</span><span>' + esc(locTrail) + '</span></div>' +
        matchBadge +
      '</div>' +
      viewToggle +
      content
    );
  }

  global.ZG_STARMAP = {
    SYSTEMS: SYSTEMS,
    LANDING_ZONES: LANDING_ZONES,
    resolveLocation: resolveLocation,
    renderStarMapSVG: renderStarMapSVG,
    renderMapModalBody: renderMapModalBody
  };
})(window);
