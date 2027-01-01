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
  "stanton": {
    "key": "stanton",
    "label": "Stanton",
    "starName": "STANTON",
    "starSub": "G-Type Main Sequence",
    "orbits": [
      82,
      128,
      166,
      204,
      248
    ],
    "beltOrbit": 166,
    "beltLabel": "AARON HALO",
    "bodies": [
      {
        "key": "hurston",
        "label": "Hurston",
        "sub": "Lorville",
        "r": 12,
        "kind": "planet",
        "match": [
          "hurston"
        ],
        "moons": [
          {
            "key": "arial",
            "label": "Arial",
            "match": [
              "arial"
            ]
          },
          {
            "key": "aberdeen",
            "label": "Aberdeen",
            "match": [
              "aberdeen"
            ]
          },
          {
            "key": "magda",
            "label": "Magda",
            "match": [
              "magda"
            ]
          },
          {
            "key": "ita",
            "label": "Ita",
            "match": [
              "ita"
            ]
          }
        ],
        "orbit": 82,
        "angle": 180,
        "moonStart": 110,
        "moonSpread": 140,
        "moonRadius": 43
      },
      {
        "key": "crusader",
        "label": "Crusader",
        "sub": "Orison",
        "r": 16,
        "kind": "gas",
        "match": [
          "crusader"
        ],
        "moons": [
          {
            "key": "cellin",
            "label": "Cellin",
            "match": [
              "cellin"
            ]
          },
          {
            "key": "daymar",
            "label": "Daymar",
            "match": [
              "daymar"
            ]
          },
          {
            "key": "yela",
            "label": "Yela",
            "match": [
              "yela"
            ]
          }
        ],
        "orbit": 128,
        "angle": -55,
        "moonStart": -145,
        "moonSpread": 145,
        "moonRadius": 47
      },
      {
        "key": "aaron_halo",
        "label": "Aaron Halo",
        "sub": "Asteroid Belt",
        "x": 380,
        "y": 68,
        "r": 7,
        "kind": "belt",
        "match": [
          "aaron halo"
        ],
        "moons": []
      },
      {
        "key": "arccorp",
        "label": "ArcCorp",
        "sub": "Area18",
        "r": 12,
        "kind": "planet",
        "match": [
          "arccorp",
          "arc corp"
        ],
        "moons": [
          {
            "key": "lyria",
            "label": "Lyria",
            "match": [
              "lyria"
            ]
          },
          {
            "key": "wala",
            "label": "Wala",
            "match": [
              "wala"
            ]
          }
        ],
        "orbit": 204,
        "angle": 35,
        "moonStart": -35,
        "moonSpread": 90
      },
      {
        "key": "microtech",
        "label": "microTech",
        "sub": "New Babbage",
        "r": 13,
        "kind": "planet",
        "match": [
          "microtech",
          "micro tech"
        ],
        "moons": [
          {
            "key": "calliope",
            "label": "Calliope",
            "match": [
              "calliope"
            ]
          },
          {
            "key": "clio",
            "label": "Clio",
            "match": [
              "clio"
            ]
          },
          {
            "key": "euterpe",
            "label": "Euterpe",
            "match": [
              "euterpe"
            ]
          }
        ],
        "orbit": 248,
        "angle": -145,
        "moonStart": 125,
        "moonSpread": 110,
        "moonRadius": 46
      }
    ],
    "jumps": [
      {
        "label": "PYRO JP",
        "target": "pyro",
        "x": 668,
        "y": 124
      },
      {
        "label": "NYX JP",
        "target": "nyx",
        "x": 106,
        "y": 344
      }
    ]
  },
  "pyro": {
    "key": "pyro",
    "label": "Pyro",
    "starName": "PYRO",
    "starSub": "Flare Star · Unclaimed",
    "orbits": [
      62,
      100,
      138,
      190,
      252
    ],
    "beltOrbit": 0,
    "beltLabel": "",
    "bodies": [
      {
        "key": "pyro1",
        "label": "Pyro I",
        "sub": "Charred World",
        "r": 8,
        "kind": "planet",
        "match": [
          "pyro i",
          "pyro 1"
        ],
        "moons": [],
        "orbit": 62,
        "angle": -10
      },
      {
        "key": "monox",
        "label": "Monox",
        "sub": "Pyro II",
        "r": 10,
        "kind": "planet",
        "match": [
          "monox",
          "pyro ii",
          "pyro 2"
        ],
        "moons": [],
        "orbit": 100,
        "angle": -130
      },
      {
        "key": "bloom",
        "label": "Bloom",
        "sub": "Pyro III",
        "r": 11,
        "kind": "planet",
        "match": [
          "bloom",
          "pyro iii",
          "pyro 3"
        ],
        "moons": [],
        "orbit": 138,
        "angle": -60
      },
      {
        "key": "pyro5",
        "label": "Pyro V",
        "sub": "Gas Giant · 7 satellites",
        "r": 15,
        "kind": "gas",
        "match": [
          "pyro v",
          "pyro 5"
        ],
        "moons": [
          {
            "key": "ignis",
            "label": "Ignis",
            "match": [
              "ignis"
            ],
            "angle": 0
          },
          {
            "key": "vatra",
            "label": "Vatra",
            "match": [
              "vatra"
            ],
            "angle": -55
          },
          {
            "key": "adir",
            "label": "Adir",
            "match": [
              "adir"
            ],
            "angle": -110
          },
          {
            "key": "fairo",
            "label": "Fairo",
            "match": [
              "fairo"
            ],
            "angle": -165
          },
          {
            "key": "fuego",
            "label": "Fuego",
            "match": [
              "fuego"
            ],
            "angle": 115
          },
          {
            "key": "vuur",
            "label": "Vuur",
            "match": [
              "vuur"
            ],
            "angle": 60
          },
          {
            "key": "pyro4",
            "label": "Pyro IV",
            "match": [
              "pyro iv",
              "pyro 4"
            ],
            "r": 7,
            "angle": 180,
            "orbit": 108,
            "sub": "Moon of Pyro V"
          }
        ],
        "orbit": 190,
        "angle": 28,
        "moonRadius": 65,
        "outerMoonRadius": 108
      },
      {
        "key": "terminus",
        "label": "Terminus",
        "sub": "Ruin Station",
        "r": 11,
        "kind": "planet",
        "match": [
          "terminus",
          "pyro vi",
          "pyro 6"
        ],
        "moons": [],
        "orbit": 252,
        "angle": -145
      }
    ],
    "jumps": [
      {
        "label": "STANTON JP",
        "target": "stanton",
        "x": 104,
        "y": 344
      },
      {
        "label": "NYX JP",
        "target": "nyx",
        "x": 668,
        "y": 124
      }
    ]
  },
  "nyx": {
    "key": "nyx",
    "label": "Nyx",
    "starName": "NYX",
    "starSub": "F-Type · Frontier",
    "orbits": [
      70,
      122,
      172,
      232
    ],
    "beltOrbit": 172,
    "beltLabel": "GLACIEM RING",
    "bodies": [
      {
        "key": "nyx1",
        "label": "Nyx I",
        "sub": "Coreless",
        "r": 9,
        "kind": "planet",
        "match": [
          "nyx i",
          "nyx 1"
        ],
        "moons": [],
        "orbit": 70,
        "angle": 0
      },
      {
        "key": "nyx2",
        "label": "Nyx II",
        "sub": "Acidic",
        "r": 11,
        "kind": "planet",
        "match": [
          "nyx ii",
          "nyx 2"
        ],
        "moons": [],
        "orbit": 122,
        "angle": -65
      },
      {
        "key": "glaciem",
        "label": "Glaciem Ring",
        "sub": "Asteroid Belt",
        "x": 380,
        "y": 86,
        "r": 0,
        "kind": "belt",
        "match": [
          "glaciem ring",
          "glaciem",
          "nyx belt alpha"
        ],
        "moons": [
          {
            "key": "delamar",
            "label": "Delamar",
            "sub": "Asteroid · Levski",
            "r": 7,
            "asteroid": true,
            "beltAngle": -135,
            "match": [
              "delamar"
            ]
          }
        ]
      },
      {
        "key": "nyx3",
        "label": "Nyx III",
        "sub": "Ice Giant",
        "r": 14,
        "kind": "gas",
        "match": [
          "nyx iii",
          "nyx 3"
        ],
        "moons": [],
        "orbit": 232,
        "angle": 145
      }
    ],
    "jumps": [
      {
        "label": "STANTON JP",
        "target": "stanton",
        "x": 668,
        "y": 124
      },
      {
        "label": "PYRO JP",
        "target": "pyro",
        "x": 106,
        "y": 114
      }
    ]
  }
};

  function escapeRegex(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function hasWord(haystack, needle) {
    return new RegExp('(^|[^a-z0-9])' + escapeRegex(needle) + '([^a-z0-9]|$)').test(haystack);
  }

  function normalize(s) {
    return String(s == null ? '' : s)
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normTokens(loc) {
    if (!Array.isArray(loc) || !loc.length) return [];
    return loc.map(function (x) { return String(x || '').trim(); }).filter(Boolean);
  }

  // Location tree: each child is only valid under its own parent.
  const BY_ID = Object.create(null);
  const NAME_INDEX = Object.create(null);
  const ID_INDEX = Object.create(null);
  function addName(index, name, node) {
    const n = normalize(name);
    if (!n) return;
    Array.from(new Set([n, n.replace(/ /g, '')])).forEach(function (k) {
      if (!index[k]) index[k] = [];
      if (!index[k].includes(node)) index[k].push(node);
    });
  }
  function addNode(system, key, label, type, parent, names, lz) {
    const id = system + (type === 'system' ? '' : '.' + key);
    const node = { id: id, system: system, key: key, label: label, type: type, parent: parent || null, lz: lz || null };
    BY_ID[id] = node;
    [label].concat(names || []).forEach(function (n) {
      addName(NAME_INDEX, n, node);
      addName(ID_INDEX, normalize(n).replace(/ /g, '_'), node);
    });
    addName(ID_INDEX, key, node);
    addName(ID_INDEX, id, node);
    return node;
  }
  Object.keys(SYSTEMS).forEach(function (sk) {
    const sys = SYSTEMS[sk];
    const sn = addNode(sk, sk, sys.label, 'system', null, [sys.label + ' System']);
    sys.bodies.forEach(function (b) {
      const bn = addNode(sk, b.key, b.label, b.kind === 'belt' ? 'belt' : 'body', sn, b.match);
      (b.moons || []).forEach(function (m) {
        addNode(sk, m.key, m.label, b.kind === 'belt' ? 'body' : 'moon', bn, m.match);
      });
    });
  });
  // Specific stations and landing zones. Generic facility names are intentionally absent.
  const LOCALS = [
    ['stanton.hurston','everus',['Everus Harbor','Everus']],
    ['stanton.aberdeen','klescher',['Klescher']],
    ['stanton.crusader','seraphim',['Seraphim Station','Seraphim']],
    ['stanton.crusader','port_olisar',['Port Olisar']],
    ['stanton.daymar','scd1',['Shubin Mining Facility SCD-1']],
    ['stanton.yela','grim_hex',['Grim Hex','GrimHex']],
    ['stanton.arccorp','baijini',['Baijini Point','Baijini']],
    ['stanton.microtech','tressler',['Port Tressler','Tressler']],
    ['pyro.monox','checkmate',['Checkmate']],
    ['pyro.bloom','orbituary',['Orbituary']],
    ['pyro.terminus','ruin',['Ruin Station']],
    ['nyx.delamar','levski',['Levski']]
  ];
  LOCALS.forEach(function (l) {
    const parent = BY_ID[l[0]];
    if (parent) addNode(parent.system, l[1], l[2][0], 'local', parent, l[2]);
  });
  LANDING_ZONES.forEach(function (lz) {
    const parent = BY_ID[lz.system + '.' + lz.body];
    addNode(lz.system, lz.key, lz.name, 'local', parent, lz.match, lz);
  });

  function lookup(value, isId) {
    if (value == null || value === '') return [];
    const n = normalize(value);
    const index = isId ? ID_INDEX : NAME_INDEX;
    let found = index[n] || index[n.replace(/ /g, '')] || [];
    if (!found.length && isId) {
      const parts = n.split('.');
      if (parts.length === 2 && Object.prototype.hasOwnProperty.call(SYSTEMS, parts[0])) {
        const inner = NAME_INDEX[parts[1]] || NAME_INDEX[parts[1].replace(/ /g, '')] || [];
        found = inner.filter(function (x) { return x.system === parts[0]; });
      } else {
        found = NAME_INDEX[n] || [];
      }
    }
    if (!found.length) {
      // Descriptive orbital/approach labels still refer to the named body.
      const stripped = n.replace(/\s+(high orbit|low orbit|orbit|approach|outskirts|perimeter)$/, '');
      if (stripped !== n) found = index[stripped] || NAME_INDEX[stripped] || [];
    }
    return found;
  }

  function descends(node, ancestor) {
    for (let p = node; p; p = p.parent) if (p === ancestor) return true;
    return false;
  }

  function resolveLocation(loc, ids) {
    const raw = normTokens(loc);
    const res = { system: null, body: null, bodyLabel: null, landingZone: null, raw: raw };
    const list = Array.isArray(loc) ? loc : [];
    const idList = Array.isArray(ids) ? ids : [];
    const count = Math.max(list.length, idList.length);
    let current = null;
    function unresolved(systemNode) {
      res.unresolved = true;
      if (systemNode) res.system = systemNode.system;
      return res;
    }
    for (let i = 0; i < count; i++) {
      const id = idList[i];
      const name = list[i];
      // A known stable ID takes precedence over the localized display name.
      let candidates = id ? lookup(id, true) : [];
      if (!candidates.length) candidates = lookup(name, false);
      if (!candidates.length) {
        const n = normalize(name || id);
        if (i === 0 && (n === 'unknown' || n === 'unknown system' || /\ssystem$/.test(n))) {
          return unresolved(null);
        }
        continue; // Local facility or station not represented on this schematic.
      }
      const allowed = Array.from(new Set(current ? candidates.filter(function (c) { return descends(c, current); }) : candidates));
      if (allowed.length !== 1) {
        let root = current;
        while (root && root.parent) root = root.parent;
        const conflictSystem = current && candidates.some(function (c) { return c.system !== current.system; });
        return unresolved(conflictSystem ? null : root);
      }
      current = allowed[0];
    }
    if (!current) return res;
    res.system = current.system;
    let node = current;
    for (let p = current; p; p = p.parent) if (p.lz) { res.landingZone = p.lz; break; }
    while (node && node.type === 'local') node = node.parent;
    if (node && node.type !== 'system') {
      res.body = node.key;
      res.bodyLabel = node.type === 'moon' ? node.label + ' (' + node.parent.label + ')' : node.label;
    }
    return res;
  }

  function renderStarMapSVG(systemKey, matchedBodyKey) {
    const sys = SYSTEMS[systemKey] || SYSTEMS.stanton;
    const cx = 380, cy = 220;
    let out = '<svg class="sm-svg" viewBox="0 0 760 440" role="img" aria-label="' + esc(sys.label) + ' schematic star map">';
    const obstacles = [];
    const labels = [];

    function rectObstacle(x, y, w, h) { obstacles.push({ x: x, y: y, w: w, h: h }); }
    function point(r, deg) {
      const a = deg * Math.PI / 180;
      return { x: Math.round(cx + r * 1.15 * Math.cos(a)), y: Math.round(cy + r * 0.78 * Math.sin(a)) };
    }

    out += '<g fill="none" stroke="currentColor">';
    sys.orbits.forEach(function (r) {
      if (sys.beltOrbit && r === sys.beltOrbit) return;
      out += '<ellipse class="sm-orbit" cx="' + cx + '" cy="' + cy + '" rx="' + Math.round(r * 1.15) + '" ry="' + Math.round(r * 0.78) + '" stroke-opacity="0.15" stroke-width="1"/>';
    });
    out += '</g>';

    if (sys.beltOrbit) {
      const belt = sys.bodies.find(function (b) { return b.kind === 'belt'; });
      const beltName = belt ? belt.key : (sys.key === 'nyx' ? 'glaciem' : '');
      const beltHit = belt && matchedBodyKey === belt.key;
      const color = beltHit ? 'var(--accent)' : 'currentColor';
      out += '<g class="sm-belt' + (beltHit ? ' is-here' : '') + '" data-belt="' + beltName + '">';
      out += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + Math.round(sys.beltOrbit * 1.15) + '" ry="' + Math.round(sys.beltOrbit * 0.78) + '" fill="none" stroke="' + color + '" stroke-opacity="' + (beltHit ? '.35' : '.10') + '" stroke-width="16"/>';
      // Deterministic scattered fragments; illustrative only.
      for (let i = 0; i < 180; i++) {
        const a = i * 2.399963229728653;
        const off = ((i * 37) % 19) / 18 * 14 - 7;
        const r = sys.beltOrbit + off;
        const x = cx + r * 1.15 * Math.cos(a);
        const y = cy + r * 0.78 * Math.sin(a);
        out += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (i % 5 === 0 ? '1.8' : '1.1') + '" fill="' + color + '" fill-opacity="' + (beltHit ? '.95' : '.52') + '"/>';
      }
      out += '</g>';
      const bp = point(sys.beltOrbit, sys.key === 'stanton' ? 112 : 55);
      labels.push({ text: sys.beltLabel, x: bp.x, y: bp.y, r: 5, size: 10, weight: 700, opacity: 1, hit: Boolean(beltHit), prefer: 'below' });
    }

    out += '<circle cx="' + cx + '" cy="' + cy + '" r="28" fill="var(--accent)" fill-opacity="0.10"/>';
    out += '<circle cx="' + cx + '" cy="' + cy + '" r="17" fill="var(--accent)" fill-opacity="0.24" stroke="var(--accent)" stroke-width="1.5"/>';
    out += '<circle cx="' + cx + '" cy="' + cy + '" r="7" fill="var(--accent)"/>';
    out += '<text x="' + cx + '" y="' + (cy + 34) + '" text-anchor="middle" fill="currentColor" font-size="11" font-weight="700" letter-spacing="1.6">' + esc(sys.starName) + '</text>';
    out += '<text x="' + cx + '" y="' + (cy + 46) + '" text-anchor="middle" fill="currentColor" fill-opacity="0.78" font-size="9">' + esc(sys.starSub) + '</text>';
    rectObstacle(cx - 23, cy - 23, 46, 46);
    rectObstacle(cx - 55, cy + 24, 110, 26);

    (sys.jumps || []).forEach(function (jp) {
      out += '<g class="sm-jp" transform="translate(' + jp.x + ',' + jp.y + ')">';
      out += '<polygon points="0,-8 8,0 0,8 -8,0" fill="var(--accent)" fill-opacity="0.15" stroke="var(--accent)" stroke-width="1.4" stroke-dasharray="2 2"/>';
      out += '<circle cx="0" cy="0" r="2.2" fill="var(--accent)"/>';
      out += '<text x="0" y="20" text-anchor="middle" fill="var(--accent)" font-size="9.5" font-weight="700" letter-spacing="1">' + esc(jp.label) + '</text>';
      out += '</g>';
      rectObstacle(jp.x - 35, jp.y - 10, 70, 34);
    });

    let beacon = null;
    sys.bodies.forEach(function (b) {
      const isHit = matchedBodyKey === b.key;
      if (b.kind !== 'belt') {
        const p = b.orbit != null ? point(b.orbit, b.angle) : { x: b.x, y: b.y };
        b.x = p.x; b.y = p.y;
      }
    });
    sys.bodies.forEach(function (b) {
      const isHit = matchedBodyKey === b.key;
      if (b.kind === 'belt') {
        if (isHit) {
          const p = point(sys.beltOrbit, sys.key === 'stanton' ? -120 : 55);
          beacon = { x: p.x, y: p.y, r: 12 };
          rectObstacle(p.x - 17, p.y - 17, 34, 34);
        }
      } else {
        if (isHit) beacon = { x: b.x, y: b.y, r: b.r + 10 };
        if ((b.moons || []).length) {
          const far = b.moonRadius || 43;
          (b.moonRadius ? [b.moonRadius, b.outerMoonRadius || b.moonRadius] : [43]).filter(function (v, i, a) { return a.indexOf(v) === i; }).forEach(function (mr) {
            out += '<circle cx="' + b.x + '" cy="' + b.y + '" r="' + mr + '" fill="none" stroke="currentColor" stroke-opacity="0.16" stroke-dasharray="2 4"/>';
          });
          void far;
        }
        out += '<g class="sm-body' + (isHit ? ' is-here' : '') + '" data-body-key="' + esc(b.key) + '">';
        if (b.kind === 'gas') {
          out += '<ellipse cx="' + b.x + '" cy="' + b.y + '" rx="' + (b.r + 8) + '" ry="' + Math.round((b.r + 8) * 0.34) + '" fill="none" stroke="currentColor" stroke-opacity="0.32" stroke-width="1.2" transform="rotate(-14 ' + b.x + ' ' + b.y + ')"/>';
        }
        out += '<circle cx="' + b.x + '" cy="' + b.y + '" r="' + b.r + '" fill="' + (isHit ? 'var(--accent)' : 'currentColor') + '" fill-opacity="' + (isHit ? '0.28' : '0.14') + '" stroke="' + (isHit ? 'var(--accent)' : 'currentColor') + '" stroke-width="' + (isHit ? '2.2' : '1.4') + '"/>';
        out += '</g>';
        const br = isHit ? b.r + 16 : b.r + (b.kind === 'gas' ? 5 : 2);
        rectObstacle(b.x - br, b.y - br, br * 2, br * 2);
        labels.push({ text: b.label, sub: b.sub, x: b.x, y: b.y, r: br, size: 12, weight: 700, opacity: 1, hit: isHit, prefer: b.x < cx ? 'left' : 'right' });
      }

      (b.moons || []).forEach(function (m, i) {
        const n = b.moons.length;
        const deg = m.angle != null ? m.angle : ((b.moonStart != null ? b.moonStart : (b.x < cx ? 90 : -90)) + (b.moonSpread != null ? b.moonSpread : 180) * (n === 1 ? .5 : i / (n - 1)));
        const mr = m.orbit || b.moonRadius || 43;
        const a = deg * Math.PI / 180;
        const radial = m.ryFactor || b.moonRy || 1;
        m.x = Math.round(b.x + mr * Math.cos(a));
        m.y = Math.round(b.y + mr * radial * Math.sin(a));
        if (m.beltAngle != null) {
          const p = point(sys.beltOrbit, m.beltAngle);
          m.x = p.x; m.y = p.y;
        }
        const mHit = matchedBodyKey === m.key;
        const radius = m.r || 3.6;
        if (mHit) beacon = { x: m.x, y: m.y, r: Math.max(11, radius + 6) };
        out += '<g class="sm-moon' + (mHit ? ' is-here' : '') + '" data-body-key="' + esc(m.key) + '" data-parent="' + esc(b.key) + '">';
        if (b.kind !== 'belt') {
          const ux = m.x - b.x, uy = m.y - b.y, len = Math.hypot(ux, uy) || 1;
          out += '<line x1="' + (b.x + ux / len * (b.r + 2)).toFixed(1) + '" y1="' + (b.y + uy / len * (b.r + 2)).toFixed(1) + '" x2="' + m.x + '" y2="' + m.y + '" stroke="currentColor" stroke-opacity="0.20" stroke-width="0.9"/>';
        }
        if (m.asteroid) {
          out += '<polygon points="' + [[-7,-2],[-4,-7],[3,-8],[8,-2],[7,5],[0,8],[-6,5]].map(function (p) { return (m.x + p[0]) + ',' + (m.y + p[1]); }).join(' ') + '" fill="' + (mHit ? 'var(--accent)' : 'currentColor') + '" fill-opacity="0.65" stroke="' + (mHit ? 'var(--accent)' : 'currentColor') + '"/>';
        } else {
          out += '<circle cx="' + m.x + '" cy="' + m.y + '" r="' + radius + '" fill="' + (mHit ? 'var(--accent)' : 'currentColor') + '" fill-opacity="' + (mHit ? '0.95' : '0.65') + '"/>';
        }
        out += '</g>';
        const mr2 = mHit ? Math.max(16, radius + 10) : radius + 2;
        rectObstacle(m.x - mr2, m.y - mr2, mr2 * 2, mr2 * 2);
        labels.push({ text: m.label, sub: m.sub || '', x: m.x, y: m.y, r: mr2, size: m.r ? 11 : 10, weight: mHit || m.r ? 700 : 500, opacity: .9, hit: mHit, prefer: b.kind === 'belt' ? 'above' : (m.x < b.x - 4 ? 'left' : m.x > b.x + 4 ? 'right' : m.y < b.y ? 'above' : 'below') });
      });
    });

    // Place labels without overlapping other labels or celestial bodies.
    // Primary planets first, then satellites and belt labels.
    const order = labels.map(function (l, i) { return { l: l, i: i }; });
    order.sort(function (a, b) {
      return (b.l.size >= 12 ? 1 : 0) - (a.l.size >= 12 ? 1 : 0) || a.i - b.i;
    });
    let textOut = '';
    order.forEach(function (item) {
      const l = item.l;
      const w = Math.max(l.text.length * (l.size * .56), l.sub ? l.sub.length * 5.1 : 0) + 6;
      const h = l.sub ? 27 : 14;
      let best = null;
      const dirs = {
        above: [0, -1], below: [0, 1], left: [-1, 0], right: [1, 0],
        ul: [-.7, -.7], ur: [.7, -.7], dl: [-.7, .7], dr: [.7, .7]
      };
      const names = [l.prefer].concat(Object.keys(dirs).filter(function (d) { return d !== l.prefer; }));
      [0, 12, 24, 38, 54, 72, 92].forEach(function (extra, ei) {
        names.forEach(function (name, di) {
          const d = dirs[name];
          const lx = l.x + d[0] * (l.r + 4 + extra + w / 2);
          const ly = l.y + d[1] * (l.r + 3 + extra + h / 2);
          const box = { x: lx - w / 2, y: ly - h / 2, w: w, h: h };
          let cost = ei * 12 + di * 2;
          if (box.x < 6 || box.y < 6 || box.x + w > 754 || box.y + h > 434) cost += 10000;
          obstacles.forEach(function (o) {
            const ox = Math.min(box.x + w, o.x + o.w) - Math.max(box.x, o.x);
            const oy = Math.min(box.y + h, o.y + o.h) - Math.max(box.y, o.y);
            if (ox > -1 && oy > -1) cost += 1000 + Math.max(0, ox) * Math.max(0, oy);
          });
          if (!best || cost < best.cost) best = { cost: cost, box: box, lx: lx, ly: ly, extra: extra };
        });
      });
      const box = best.box;
      obstacles.push(box);
      if (best.extra >= 12) {
        const tx = Math.max(box.x, Math.min(l.x, box.x + box.w));
        const ty = Math.max(box.y, Math.min(l.y, box.y + box.h));
        const dx = tx - l.x, dy = ty - l.y, len = Math.hypot(dx, dy) || 1;
        const start = Math.min(l.r, len);
        textOut += '<line class="sm-leader" x1="' + (l.x + dx / len * start).toFixed(1) + '" y1="' + (l.y + dy / len * start).toFixed(1) + '" x2="' + tx.toFixed(1) + '" y2="' + ty.toFixed(1) + '" stroke="currentColor" stroke-opacity=".55" stroke-width=".9"/>';
      }
      textOut += '<g class="sm-label"><text x="' + best.lx.toFixed(1) + '" y="' + (box.y + l.size - 1).toFixed(1) + '" text-anchor="middle" fill="' + (l.hit ? 'var(--accent)' : 'currentColor') + '" fill-opacity="' + (l.hit ? 1 : l.opacity) + '" font-size="' + l.size + '" font-weight="' + l.weight + '">' + esc(l.text) + '</text>';
      if (l.sub) textOut += '<text x="' + best.lx.toFixed(1) + '" y="' + (box.y + l.size + 11).toFixed(1) + '" text-anchor="middle" fill="currentColor" fill-opacity=".76" font-size="9.5">' + esc(l.sub) + '</text>';
      textOut += '</g>';
    });

    if (beacon) {
      out += '<g class="sm-beacon">';
      out += '<circle cx="' + beacon.x + '" cy="' + beacon.y + '" r="' + beacon.r + '" fill="none" stroke="var(--accent)" stroke-width="1.8" stroke-dasharray="4 3"/>';
      out += '<circle cx="' + beacon.x + '" cy="' + beacon.y + '" r="' + (beacon.r + 5) + '" fill="none" stroke="var(--accent)" stroke-opacity="0.4" stroke-width="1"/>';
      out += '</g>';
    }
    out += textOut + '</svg>';
    return out;
  }

  function renderMapModalBody(snapshot, opts) {
    const o = opts || {};
    const loc = snapshot && snapshot.actor ? snapshot.actor.location : null;
    const resolved = resolveLocation(loc, snapshot && snapshot.actor ? snapshot.actor.locationIds : null);
    const stale = o.stale || (snapshot && snapshot.actor ? '' : 'Location not reported');
    const fresh = !stale;
    const activeSys = o.selectedSystem || resolved.system || 'stanton';
    const hasLZ = Boolean(resolved.landingZone);
    const activeTab = o.mapTab || 'star';
    const locTrail = resolved.raw.length ? resolved.raw.join(' › ') : 'Location not reported by telemetry';

    const where = resolved.bodyLabel || (resolved.system ? SYSTEMS[resolved.system].label + ' system' : '');
    const matchBadge = where
      ? '<span class="sm-loc-badge">' + (fresh ? 'YOU ARE HERE · ' : 'LAST KNOWN · ') + esc(where) + (resolved.unresolved ? ' · location unresolved' : '') + '</span>'
      : '<span class="sm-loc-badge muted">Position not matched</span>';

    const viewToggle =
      '<div class="sm-view-tabs" role="tablist">' +
        '<button type="button" role="tab" aria-selected="' + (activeTab !== 'city') + '" class="ctl sm-tab' + (activeTab !== 'city' ? ' ctl-accent' : '') + '" data-map-tab="star">Star Map</button>' +
        '<button type="button" role="tab" aria-selected="' + (activeTab === 'city') + '" class="ctl sm-tab' + (activeTab === 'city' ? ' ctl-accent' : '') + '" data-map-tab="city">Landing Zone' + (hasLZ ? ' · ' + esc(resolved.landingZone.name) : '') + '</button>' +
      '</div>';

    let content = '';
    if (hasLZ && activeTab === 'city') {
      const lz = resolved.landingZone;
      content =
        '<div class="sm-lz-card">' +
          '<div class="sm-lz-kicker">' + (fresh ? 'MAJOR LANDING ZONE DETECTED' : 'LAST KNOWN MAJOR LANDING ZONE') + '</div>' +
          '<div class="sm-lz-title">' + esc(lz.name) + ' · ' + esc(lz.parent) + '</div>' +
          '<div class="sm-lz-status">City map coming soon</div>' +
          '<p class="sm-lz-desc">Local tram &amp; district maps will appear here once original screenshots or traced schematics are bundled for ' + esc(lz.name) + '. Until then, you can view the ' + esc(SYSTEMS[lz.system].label) + ' schematic star map.</p>' +
          '<button type="button" class="ctl ctl-accent" data-map-tab="star">Open ' + esc(SYSTEMS[lz.system].label) + ' Star Map</button>' +
        '</div>';
    } else if (activeTab === 'city') {
      content = '<div class="sm-lz-card"><div class="sm-lz-title">Landing Zone Detail</div><p class="sm-lz-desc">No major landing zone is currently matched. Use the Star Map to view the system.</p><button type="button" class="ctl ctl-accent" data-map-tab="star">Open Star Map</button></div>';
    } else {
      const sysTabs = ['stanton', 'pyro', 'nyx'].map(function (k) {
        const isCur = fresh && resolved.system === k;
        return '<button type="button" class="ctl sm-sys-btn' + (activeSys === k ? ' ctl-accent' : '') + '" aria-pressed="' + (activeSys === k) + '" data-map-sys="' + k + '">' +
          esc(SYSTEMS[k].label) + (isCur ? ' ●' : '') + '</button>';
      }).join('');
      const matchedInThisSys = (fresh && resolved.system === activeSys) ? resolved.body : null;
      content =
        '<div class="sm-sys-bar">' +
          '<div class="sm-sys-tabs">' + sysTabs + '</div>' +
          '<div class="sm-legend">Schematic hierarchy only · not to scale · orbital angles and positions are illustrative, not live</div>' +
        '</div>' +
        '<div class="sm-canvas-wrap">' + renderStarMapSVG(activeSys, matchedInThisSys) + '</div>';
    }

    return (
      '<div class="sm-loc-bar">' +
        '<div class="sm-loc-trail"><span class="sm-loc-lbl">' + (fresh ? 'CURRENT LOCATION' : 'LAST KNOWN LOCATION') + '</span><span>' + esc(locTrail) + '</span></div>' +
        matchBadge +
      '</div>' +
      (stale ? '<div class="sm-stale" role="status">' + esc(stale) + '</div>' : '') +
      viewToggle +
      content
    );
  }

  global.ZG_STARMAP = {
    SYSTEMS: SYSTEMS,
    LANDING_ZONES: LANDING_ZONES,
    resolveLocation: resolveLocation,
    escapeRegex: escapeRegex,
    renderStarMapSVG: renderStarMapSVG,
    renderMapModalBody: renderMapModalBody
  };
})(window);
