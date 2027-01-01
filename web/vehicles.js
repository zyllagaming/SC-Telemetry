// ---------- ZG Telemetry Deck: Shared Exact-Class Original SVG Vehicle Registry ----------
// 100% original reference-informed geometric top-down schematic vectors (zero ripped CIG/manufacturer assets).
// Data lives in web/vehicles_data.js (159 distinct vehicle outlines, 167 poses) + honest generic fallbacks.
(function (global) {
  'use strict';

  const STROKE = 'var(--accent, #5eead4)';
  const STROKE_DIM = 'rgba(180, 235, 225, 0.35)';
  const FILL = 'rgba(94, 234, 212, 0.08)';
  const FILL_HI = 'rgba(94, 234, 212, 0.16)';

  const REGISTRY = Array.isArray(global.ZG_VEHICLES_DATA) ? global.ZG_VEHICLES_DATA : [];

  // Verified live vehicle.transformation -> pose map.
  // Intentionally empty until each ship's exact Star Citizen 5.0 telemetry transformation
  // enum polarity is verified in-game (never guessed from landing gear or VTOL).
  // Example once verified: VERIFIED_TRANSFORMATION_MAP.corsair = { DEPLOYED: 'extended', RETRACTED: 'folded' };
  const VERIFIED_TRANSFORMATION_MAP = Object.create(null);

  const GENERIC_SHIP_SVG =
    '<g stroke="' + STROKE + '" stroke-linejoin="round" stroke-linecap="round">' +
      '<path d="M80 34 L90 54 L94 74 L115 96 L115 104 L94 98 L90 120 L70 120 L66 98 L45 104 L45 96 L66 74 L70 54 Z" fill="' + FILL + '" stroke-width="1.7"/>' +
      '<path d="M80 49 L85 68 L75 68 Z" fill="' + FILL_HI + '" stroke-width="1.1"/>' +
      '<line x1="80" y1="68" x2="80" y2="115" stroke="' + STROKE_DIM + '" stroke-width="1"/>' +
    '</g>';

  const GENERIC_GROUND_SVG =
    '<g stroke="' + STROKE + '" stroke-linejoin="round" stroke-linecap="round">' +
      '<rect x="52" y="48" width="10" height="22" rx="2.5" fill="' + FILL_HI + '" stroke-width="1.4"/>' +
      '<rect x="98" y="48" width="10" height="22" rx="2.5" fill="' + FILL_HI + '" stroke-width="1.4"/>' +
      '<rect x="52" y="92" width="10" height="22" rx="2.5" fill="' + FILL_HI + '" stroke-width="1.4"/>' +
      '<rect x="98" y="92" width="10" height="22" rx="2.5" fill="' + FILL_HI + '" stroke-width="1.4"/>' +
      '<rect x="64" y="42" width="32" height="78" rx="6" fill="' + FILL + '" stroke-width="1.7"/>' +
      '<rect x="69" y="54" width="22" height="18" rx="2" fill="' + FILL_HI + '" stroke-width="1.1"/>' +
    '</g>';

  // Manufacturer display-name prefixes stripped when generating display-name token patterns.
  const MFR_PREFIXES = [
    ['CONSOLIDATED', 'OUTLAND'],
    ['ROBERTS', 'SPACE', 'INDUSTRIES'],
    ['CRUSADER', 'INDUSTRIES'],
    ['AEGIS', 'DYNAMICS'],
    ['ANVIL', 'AEROSPACE'],
    ['DRAKE', 'INTERPLANETARY'],
    ['ORIGIN', 'JUMPWORKS'],
    ['ARGO', 'ASTRONAUTICS'],
    ['TUMBRIL', 'LAND', 'SYSTEMS'],
    ['GREYCAT', 'INDUSTRIAL'],
    ['AEGIS'], ['ANVIL'], ['ARGO'], ['AOPOA'], ['BANU'], ['CRUSADER'],
    ['DRAKE'], ['ESPERIA'], ['GATAC'], ['GREYCAT'], ['KRUGER'],
    ['MIRAI'], ['MISC'], ['ORIGIN'], ['RSI'], ['TUMBRIL'], ['VANDUUL']
  ];

  function zgTokens(str) {
    return String(str || '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
  }

  function normClassId(str) {
    return zgTokens(str).join('_');
  }

  function stripMfrPrefix(toks) {
    for (let i = 0; i < MFR_PREFIXES.length; i++) {
      const p = MFR_PREFIXES[i];
      if (toks.length > p.length) {
        let ok = true;
        for (let j = 0; j < p.length; j++) {
          if (toks[j] !== p[j]) { ok = false; break; }
        }
        if (ok) return toks.slice(p.length);
      }
    }
    return toks;
  }

  // Build exact class-ID map, longest-first prefix list, and longest-first token patterns.
  const EXACT_CLASS_MAP = Object.create(null);
  const PREFIX_LIST = [];
  const TOKEN_PATTERNS = [];
  const SEEN_TOKEN_KEYS = Object.create(null);

  function addTokenPattern(toks, entry) {
    if (!toks || !toks.length) return;
    const key = toks.join('_');
    if (SEEN_TOKEN_KEYS[key]) return;
    SEEN_TOKEN_KEYS[key] = true;
    TOKEN_PATTERNS.push({
      tokens: toks,
      len: toks.length,
      chars: key.length,
      entry: entry
    });
  }

  for (let i = 0; i < REGISTRY.length; i++) {
    const e = REGISTRY[i];
    const cids = Array.isArray(e.classIds) ? e.classIds : [];
    for (let j = 0; j < cids.length; j++) {
      const cid = normClassId(cids[j]);
      if (!cid) continue;
      if (!EXACT_CLASS_MAP[cid]) {
        EXACT_CLASS_MAP[cid] = e;
        PREFIX_LIST.push({ cid: cid, prefix: cid + '_', entry: e });
      }
      // Class ID without manufacturer prefix (e.g. MISC_HULL_C -> ['HULL', 'C'])
      const parts = cid.split('_');
      if (parts.length >= 2) {
        addTokenPattern(parts.slice(1), e);
      }
    }
    // Entry key tokens (e.g. 'c2_hercules' -> ['C2', 'HERCULES'])
    addTokenPattern(zgTokens(e.key), e);
    // Label tokens without manufacturer prefix (e.g. 'Greycat ROC-DS' -> ['ROC', 'DS'])
    addTokenPattern(stripMfrPrefix(zgTokens(e.label)), e);
    // Explicit aliases (e.g. 'NURSA' -> ursa)
    const al = Array.isArray(e.aliases) ? e.aliases : [];
    for (let j = 0; j < al.length; j++) {
      addTokenPattern(zgTokens(al[j]), e);
    }
  }

  PREFIX_LIST.sort(function (a, b) {
    return b.cid.length - a.cid.length;
  });

  TOKEN_PATTERNS.sort(function (a, b) {
    if (b.len !== a.len) return b.len - a.len;
    return b.chars - a.chars;
  });

  function hasContiguousTokens(hay, needle) {
    const nLen = needle.length;
    if (nLen === 0 || hay.length < nLen) return false;
    for (let i = 0; i <= hay.length - nLen; i++) {
      let ok = true;
      for (let j = 0; j < nLen; j++) {
        if (hay[i + j] !== needle[j]) { ok = false; break; }
      }
      if (ok) return true;
    }
    return false;
  }

  function hasAllTokens(hay, needle) {
    if (needle.length < 2 || hay.length < needle.length) return false;
    for (let j = 0; j < needle.length; j++) {
      if (hay.indexOf(needle[j]) === -1) return false;
    }
    return true;
  }

  function entryForString(str) {
    const norm = normClassId(str);
    if (!norm) return null;
    // Tier 1a: exact normalized class ID match
    if (EXACT_CLASS_MAP[norm]) return EXACT_CLASS_MAP[norm];
    // Tier 1b: longest underscore-bounded class ID prefix match (e.g. TMBL_CYCLONE_RC_PU, TMBL_CYCLONE_SCITEM_SEAT_...)
    for (let i = 0; i < PREFIX_LIST.length; i++) {
      if (norm.startsWith(PREFIX_LIST[i].prefix)) return PREFIX_LIST[i].entry;
    }
    // Tier 2a: longest contiguous multi-token / token match
    const toks = norm.split('_');
    for (let i = 0; i < TOKEN_PATTERNS.length; i++) {
      if (hasContiguousTokens(toks, TOKEN_PATTERNS[i].tokens)) {
        return TOKEN_PATTERNS[i].entry;
      }
    }
    // Tier 2b: longest unordered multi-token match (2+ tokens, e.g. 'F7C Hornet' vs 'Hornet F7C')
    for (let i = 0; i < TOKEN_PATTERNS.length; i++) {
      if (TOKEN_PATTERNS[i].len >= 2 && hasAllTokens(toks, TOKEN_PATTERNS[i].tokens)) {
        return TOKEN_PATTERNS[i].entry;
      }
    }
    return null;
  }

  // A trustworthy class ID carries a manufacturer prefix and an underscore
  // (e.g. ANVL_Carrack). Plain words are treated as display names.
  function isClassId(str) {
    const t = String(str || '').trim();
    if (!t || t.indexOf('_') === -1) return false;
    const first = t.split('_')[0].toUpperCase();
    return /^[A-Z]{3,5}$/.test(first);
  }

  function selectPose(entry, vehicle, poseOverride) {
    const poses = entry.poses || {};
    if (poseOverride && poses[poseOverride]) return poseOverride;
    const vmap = VERIFIED_TRANSFORMATION_MAP[entry.key];
    if (vmap && vehicle && vehicle.transformation) {
      const state = String(vehicle.transformation).toUpperCase().trim();
      if (vmap[state] && poses[vmap[state]]) return vmap[state];
    }
    if (entry.defaultPose && poses[entry.defaultPose]) return entry.defaultPose;
    const keys = Object.keys(poses);
    return keys.length ? keys[0] : 'standard';
  }

  function hit(e, isGround, vehicle, poseOverride) {
    if (e) {
      const poseName = selectPose(e, vehicle, poseOverride);
      const inner = (e.poses && e.poses[poseName]) || '';
      return {
        key: e.key,
        label: e.label,
        matched: true,
        kind: e.kind,
        activePose: poseName,
        availablePoses: Object.keys(e.poses || {}),
        svg: '<g style="color:' + STROKE + '">' + inner + '</g>'
      };
    }
    return {
      key: isGround ? 'generic_ground' : 'generic_ship',
      label: isGround ? 'Ground Vehicle' : 'Spacecraft',
      matched: false,
      kind: isGround ? 'ground' : 'ship',
      activePose: 'standard',
      availablePoses: ['standard'],
      svg: isGround ? GENERIC_GROUND_SVG : GENERIC_SHIP_SVG
    };
  }

  // ---------- Class-ID-first silhouette matching ----------
  // A present class ID is authoritative: a Carrack renamed "Liberator"
  // (class ANVL_Carrack, display name "Liberator") must NOT get the Liberator outline.
  // Display names / seat identities are only consulted when no trustworthy class ID was reported.
  function resolveVehicleSilhouette(vehicle, fallbackName, isGround, poseOverride) {
    const cls = vehicle && vehicle.className ? String(vehicle.className).trim() : '';
    if (cls && isClassId(cls)) {
      return hit(entryForString(cls), isGround, vehicle, poseOverride);
    }
    const candidates = [cls, vehicle && vehicle.name, fallbackName];
    for (let i = 0; i < candidates.length; i++) {
      if (!candidates[i]) continue;
      const e = entryForString(candidates[i]);
      if (e) return hit(e, isGround, vehicle, poseOverride);
    }
    return hit(null, isGround, vehicle, poseOverride);
  }

  function isValidFace(v) {
    return v != null && typeof v === 'number' && !isNaN(v) && isFinite(v) && v >= 0;
  }

  function faceColor(v) {
    if (!isValidFace(v)) return 'rgba(180, 210, 205, 0.25)';
    if (v <= 0.25) return 'var(--crit, #ef4444)';
    if (v <= 0.58) return 'var(--warn, #f59e0b)';
    return 'var(--accent, #5eead4)';
  }

  function facePctText(v) {
    if (!isValidFace(v)) return '—';
    return Math.round(Math.max(0, Math.min(1, v)) * 100) + '%';
  }

  // Fixed-width on-ring SVG pill badge (zero digit jitter, never overlaps ship wireframe).
  function ringPill(faceKey, cx, cy, label, pctStr, color, w) {
    w = w || 58;
    const h = 24;
    const x = cx - w / 2;
    const y = cy - h / 2;
    return (
      '<g class="sh-ring-pill" data-shield-face="' + faceKey + '">' +
        '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="5" fill="rgba(8,14,18,0.92)" stroke="' + color + '" stroke-width="1.2" stroke-opacity="0.72"/>' +
        '<text class="sh-ring-lbl" x="' + cx + '" y="' + (y + 9.2) + '" text-anchor="middle" fill="rgba(186,214,226,0.82)">' + label + '</text>' +
        '<text class="sh-ring-val" x="' + cx + '" y="' + (y + 20.6) + '" text-anchor="middle" fill="' + color + '">' + pctStr + '</text>' +
      '</g>'
    );
  }

  function ringBannerPill(faceKey, cx, cy, text, color, w) {
    w = w || 168;
    const h = 20;
    const x = cx - w / 2;
    const y = cy - h / 2;
    return (
      '<g class="sh-ring-pill sh-ring-banner" data-shield-face="' + faceKey + '">' +
        '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="5" fill="rgba(8,14,18,0.92)" stroke="rgba(148,163,184,0.35)" stroke-width="1"/>' +
        '<text class="sh-ring-banner-txt" x="' + cx + '" y="' + (y + 13.6) + '" text-anchor="middle" fill="' + color + '">' + text + '</text>' +
      '</g>'
    );
  }

  // Shared Vehicle Condition SVG with exact-class silhouette + real shield arcs (1/2/4 faces).
  // Places per-face % labels directly on the ring arcs with fixed-width pills (zero jitter).
  function renderVehicleConditionSVG(opts) {
    opts = opts || {};
    const sil = resolveVehicleSilhouette(opts.vehicle, opts.fallbackName, opts.isGround, opts.pose);
    const faces = Array.isArray(opts.faces) ? opts.faces : [];
    const level = isValidFace(opts.level) ? opts.level : null;
    const seatOnly = Boolean(opts.seatOnly);
    const compact = Boolean(opts.compact);

    if (seatOnly) {
      return {
        matched: sil.matched,
        html:
          '<div class="vc-svg-stage seat-only">' +
            '<svg class="vc-svg" viewBox="24 24 112 112" aria-label="' + sil.label + '">' + sil.svg + '</svg>' +
          '</div>'
      };
    }

    const nav = typeof zgIsNav === 'function' && zgIsNav(opts.vehicle);
    const shieldFaceColor = val => {
      const color = faceColor(val);
      return nav && isValidFace(val) && val <= 0.58 ? 'var(--muted, #94a3b8)' : color;
    };
    let arcs = '';
    let svgLabels = '';
    const has4 = faces.length >= 4;
    const has2 = faces.length === 2;
    const has1 = faces.length === 1;

    if (has4) {
      // Standard 4-quadrant arcs at r=58 around (80,80): Front (top), Aft (bottom), Port (left), Stbd (right)
      arcs =
        '<path d="M 45 34 A 58 58 0 0 1 115 34" stroke="' + shieldFaceColor(faces[0]) + '" stroke-width="6.5" stroke-linecap="round" fill="none"/>' +
        '<path d="M 115 126 A 58 58 0 0 1 45 126" stroke="' + shieldFaceColor(faces[1]) + '" stroke-width="6.5" stroke-linecap="round" fill="none"/>' +
        '<path d="M 34 115 A 58 58 0 0 1 34 45" stroke="' + shieldFaceColor(faces[2]) + '" stroke-width="6.5" stroke-linecap="round" fill="none"/>' +
        '<path d="M 126 45 A 58 58 0 0 1 126 115" stroke="' + shieldFaceColor(faces[3]) + '" stroke-width="6.5" stroke-linecap="round" fill="none"/>';
      if (!compact) {
        svgLabels =
          ringPill('front', 80, 12, 'FRONT', facePctText(faces[0]), shieldFaceColor(faces[0]), 58) +
          ringPill('aft', 80, 148, 'AFT', facePctText(faces[1]), shieldFaceColor(faces[1]), 58) +
          ringPill('port', 10, 80, 'PORT', facePctText(faces[2]), shieldFaceColor(faces[2]), 54) +
          ringPill('stbd', 150, 80, 'STBD', facePctText(faces[3]), shieldFaceColor(faces[3]), 54);
      }
    } else if (has2) {
      arcs =
        '<path d="M 27 72 A 58 58 0 0 1 133 72" stroke="' + shieldFaceColor(faces[0]) + '" stroke-width="6.5" stroke-linecap="round" fill="none"/>' +
        '<path d="M 133 88 A 58 58 0 0 1 27 88" stroke="' + shieldFaceColor(faces[1]) + '" stroke-width="6.5" stroke-linecap="round" fill="none"/>';
      if (!compact) {
        svgLabels =
          ringPill('front', 80, 12, 'FRONT', facePctText(faces[0]), shieldFaceColor(faces[0]), 58) +
          ringPill('aft', 80, 148, 'AFT', facePctText(faces[1]), shieldFaceColor(faces[1]), 58);
      }
    } else if (has1) {
      // BUBBLE SHIELD is reserved for exactly one reported shield face: single centered value on ring.
      const val = faces[0];
      arcs = '<circle cx="80" cy="80" r="58" stroke="' + shieldFaceColor(val) + '" stroke-width="6" fill="none" stroke-dasharray="14 5"/>';
      if (!compact) {
        svgLabels = ringPill('bubble', 80, 12, 'BUBBLE SHIELD', facePctText(val), shieldFaceColor(val), 106);
      }
    } else if (level != null) {
      // Only aggregate shield health reported: neutral ring, layout unknown.
      arcs = '<circle cx="80" cy="80" r="58" stroke="rgba(180,210,205,0.45)" stroke-width="5" fill="none"/>';
      if (!compact) {
        svgLabels = ringBannerPill('layout', 80, 10, 'SHIELDS ' + facePctText(level) + ' · LAYOUT NOT REPORTED', 'var(--muted, #94a3b8)', 212);
      }
    } else {
      arcs = '<circle cx="80" cy="80" r="58" stroke="rgba(180,210,205,0.16)" stroke-width="5" fill="none" stroke-dasharray="6 6"/>';
      if (!compact) {
        svgLabels = ringBannerPill('unrep', 80, 10, 'SHIELDS NOT REPORTED', 'var(--muted, #94a3b8)', 166);
      }
    }

    const vb = compact ? '0 0 160 160' : '-34 -18 228 196';
    return {
      matched: sil.matched,
      html:
        '<div class="vc-svg-stage' + (compact ? ' compact' : '') + '">' +
          '<svg class="vc-svg" viewBox="' + vb + '" aria-label="' + sil.label + '">' +
            '<circle cx="80" cy="80" r="58" stroke="rgba(255,255,255,0.06)" stroke-width="6.5" fill="none"/>' +
            arcs +
            sil.svg +
            svgLabels +
          '</svg>' +
        '</div>'
    };
  }

  // Original stylized anatomical wireframe silhouette for the On-Foot mobiGlas Health panel.
  // Tinted cleanly by overall health/downed state ONLY (zero faked per-limb injuries).
  function renderMobiAnatomySVG(healthRatio, downed) {
    let tone = 'var(--accent)';
    let glow = 'color-mix(in srgb, var(--accent) 28%, transparent)';
    if (downed || (healthRatio != null && healthRatio <= 0.25)) {
      tone = '#ff5a5f';
      glow = 'rgba(255, 90, 95, 0.32)';
    } else if (healthRatio != null && healthRatio <= 0.6) {
      tone = '#f59e0b';
      glow = 'rgba(245, 158, 11, 0.28)';
    } else if (healthRatio == null) {
      tone = '#94a3b8';
      glow = 'rgba(148, 163, 184, 0.18)';
    }

    return (
      '<svg class="mg-anatomy-svg" role="img" viewBox="0 0 140 270" aria-label="Overall Suit Biometrics Silhouette">' +
        '<defs>' +
          '<radialGradient id="mgBodyGlow" cx="50%" cy="42%" r="52%">' +
            '<stop offset="0%" stop-color="' + glow + '"/>' +
            '<stop offset="100%" stop-color="rgba(0,0,0,0)"/>' +
          '</radialGradient>' +
        '</defs>' +
        '<ellipse cx="70" cy="128" rx="52" ry="118" fill="url(#mgBodyGlow)"/>' +
        // Subtle biometric grid ticks
        '<g stroke="rgba(200,235,255,0.10)" stroke-width="0.7">' +
          '<line x1="16" y1="54" x2="124" y2="54"/>' +
          '<line x1="16" y1="110" x2="124" y2="110"/>' +
          '<line x1="16" y1="166" x2="124" y2="166"/>' +
          '<line x1="16" y1="222" x2="124" y2="222"/>' +
        '</g>' +
        // Original human spacesuit silhouette (supplied human_suit_front.svg).
        '<g class="mg-human-suit" style="color:' + tone + '">' +
          "<g stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"currentColor\" fill-opacity=\"0.08\">" +
          "<path d=\"M70 14 C59 14 53 21 53 33 L55 43 Q57 48 63 51 H77 Q83 48 85 43 L87 33 C87 21 81 14 70 14 Z\"/>" +
          "<path d=\"M60 24 Q70 20 80 24 L83 32 L81 42 Q70 47 59 42 L57 32 Z\" fill-opacity=\"0.16\"/>" +
          "<path d=\"M63 51 L62 55 L51 58 Q46 59 43 64 L48 85 L51 99 L53 112 L56 121 H84 L87 112 L89 99 L92 85 L97 64 Q94 59 89 58 L78 55 L77 51\" />" +
          "<path d=\"M48 62 Q43 61 38 66 L34 79 L31 95 L28 113 L24 132 L23 141 L27 149 L32 151 L36 147 L35 139 L38 132 L41 114 L46 96 L49 82 Z\"/>" +
          "<path d=\"M92 62 Q97 61 102 66 L106 79 L109 95 L112 113 L116 132 L117 141 L113 149 L108 151 L104 147 L105 139 L102 132 L99 114 L94 96 L91 82 Z\"/>" +
          "<path d=\"M56 121 H84 L89 135 L85 148 Q77 154 73 154 H67 Q63 154 55 148 L51 135 Z\"/>" +
          "<path d=\"M54 144 L51 160 L52 179 L56 198 L54 219 L54 241 L50 249 L50 256 H66 L68 251 L68 226 L67 201 L69 174 L69 155 L65 151 Z\"/>" +
          "<path d=\"M86 144 L89 160 L88 179 L84 198 L86 219 L86 241 L90 249 L90 256 H74 L72 251 L72 226 L73 201 L71 174 L71 155 L75 151 Z\"/>" +
          "<g stroke-width=\"1.05\" stroke-opacity=\"0.55\" fill=\"none\">" +
          "<path d=\"M60 26 L64 29 H76 L80 26 M59 43 Q70 49 81 43 M62 55 L67 58 H73 L78 55\"/>" +
          "<path d=\"M52 66 Q59 61 66 62 L68 72 L66 88 L55 87 L51 80 Z M88 66 Q81 61 74 62 L72 72 L74 88 L85 87 L89 80 Z\" fill=\"currentColor\" fill-opacity=\"0.16\"/>" +
          "<path d=\"M70 61 V92 M55 92 L70 96 L85 92 M55 101 L70 105 L85 101 M57 111 L70 114 L83 111\"/>" +
          "<path d=\"M54 124 Q70 130 86 124 M57 135 L63 143 H77 L83 135 M70 130 V148\"/>" +
          "<path d=\"M38 68 L45 67 L47 76 L43 87 L37 86 L34 81 Z M102 68 L95 67 L93 76 L97 87 L103 86 L106 81 Z\"/>" +
          "<path d=\"M32 98 L41 100 M29 109 L37 111 L34 130 L26 128 M108 98 L99 100 M111 109 L103 111 L106 130 L114 128\"/>" +
          "<path d=\"M24 134 L34 137 M116 134 L106 137 M27 141 L29 146 M113 141 L111 146\"/>" +
          "<path d=\"M57 155 L64 157 L65 179 L62 190 L56 187 L55 173 Z M83 155 L76 157 L75 179 L78 190 L84 187 L85 173 Z\" fill=\"currentColor\" fill-opacity=\"0.16\"/>" +
          "<path d=\"M56 195 L60 191 L65 195 L65 204 L59 208 L56 204 Z M84 195 L80 191 L75 195 L75 204 L81 208 L84 204 Z\"/>" +
          "<path d=\"M57 214 L62 211 L64 217 L64 239 H57 Z M83 214 L78 211 L76 217 L76 239 H83 Z\"/>" +
          "<path d=\"M55 242 H65 M75 242 H85 M51 251 H66 M74 251 H89\"/>" +
          "</g>" +
          "</g>" +
        '</g>' +
      '</svg>'
    );
  }

  global.ZG_VEHICLES = {
    registry: REGISTRY,
    verifiedTransformationMap: VERIFIED_TRANSFORMATION_MAP,
    resolve: resolveVehicleSilhouette,
    renderConditionSVG: renderVehicleConditionSVG,
    renderMobiAnatomySVG: renderMobiAnatomySVG,
    isValidFace: isValidFace,
    faceColor: faceColor,
    facePctText: facePctText
  };
})(window);
