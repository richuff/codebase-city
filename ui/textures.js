import * as THREE from 'three';

export const LANG_PALETTE = {
  ts: '#38bdf8',
  js: '#f59e0b',
  py: '#fb923c',
  web: '#f472b6',
  data: '#34d399',
  doc: '#a78bfa',
  go: '#22d3ee',
  rust: '#f97316',
  java: '#f87171',
  cpp: '#818cf8',
  other: '#94a3b8',
};

export const LANG_HEX = Object.fromEntries(
  Object.entries(LANG_PALETTE).map(([k, v]) => [k, parseInt(v.slice(1), 16)])
);

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function mixRgb(a, b, t) {
  return {
    r: Math.round(a.r + (b.r - a.r) * t),
    g: Math.round(a.g + (b.g - a.g) * t),
    b: Math.round(a.b + (b.b - a.b) * t),
  };
}

function rgbStr(c, alpha = 1) {
  return alpha >= 1 ? `rgb(${c.r},${c.g},${c.b})` : `rgba(${c.r},${c.g},${c.b},${alpha})`;
}

const facadeCache = new Map();
const groundCache = new Map();
const deckCache = new Map();
let scannerRingTex = null;

function configureTexture(canvas, isColor = true, repeat = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export function getFacadeTextures(theme, archetype, lang, variant = 0) {
  const key = `${theme}:${archetype}:${lang}:${variant}`;
  if (facadeCache.has(key)) return facadeCache.get(key);

  const isLight = theme === 'light';
  const accentHex = LANG_PALETTE[lang] || LANG_PALETTE.other;
  const accentRgb = hexToRgb(accentHex);
  const rand = mulberry32(
    (variant + 1) * 1013904223 +
      archetype.charCodeAt(0) * 1664525 +
      lang.charCodeAt(0) * 2654435761 +
      (isLight ? 97 : 13)
  );

  const size = 512;
  const colorCanvas = document.createElement('canvas');
  const emissiveCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colorCanvas.width = emissiveCanvas.width = roughCanvas.width = size;
  colorCanvas.height = emissiveCanvas.height = roughCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d');
  const eCtx = emissiveCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');

  // Initialize emissive black and roughness matte
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, size, size);

  if (archetype === 'datacenter') {
    // Brushed metallic ribbed server hall with telemetry LED strips
    const baseCol = isLight
      ? mixRgb({ r: 222, g: 230, b: 238 }, accentRgb, 0.18)
      : mixRgb({ r: 17, g: 26, b: 42 }, accentRgb, 0.14);
    cCtx.fillStyle = rgbStr(baseCol);
    cCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#787878';
    rCtx.fillRect(0, 0, size, size);

    const bays = 8;
    const bayH = size / bays;
    for (let i = 0; i < bays; i++) {
      const y = i * bayH;
      // Recessed metallic louver band
      cCtx.fillStyle = isLight ? 'rgba(15,23,42,0.12)' : 'rgba(2,6,23,0.68)';
      cCtx.fillRect(10, y + 10, size - 20, bayH - 22);
      // Louver slats
      cCtx.fillStyle = isLight ? 'rgba(255,255,255,0.42)' : 'rgba(148,163,184,0.14)';
      for (let sy = y + 14; sy < y + bayH - 14; sy += 6) {
        cCtx.fillRect(14, sy, size - 28, 2);
      }
      // Subtle roughness strip
      rCtx.fillStyle = '#383838';
      rCtx.fillRect(10, y + 10, size - 20, bayH - 22);

      // Telemetry LED status strip
      const ledY = y + bayH - 9;
      if (i % 2 === 0 || rand() > 0.35) {
        const segW = 22;
        for (let x = 20; x < size - 24; x += 32) {
          if (rand() > 0.28) {
            const ledCol = rand() > 0.78 ? '#e0f2fe' : accentHex;
            cCtx.fillStyle = ledCol;
            cCtx.fillRect(x, ledY, segW, 4);
            if (!isLight) {
              eCtx.fillStyle = ledCol;
              eCtx.fillRect(x, ledY, segW, 4);
            }
          }
        }
      }
    }
    // Vertical structural ribs
    cCtx.fillStyle = isLight ? 'rgba(148,163,184,0.35)' : 'rgba(51,65,85,0.55)';
    for (let x = 0; x < size; x += 128) {
      cCtx.fillRect(x, 0, 8, size);
      rCtx.fillStyle = '#b0b0b0';
      rCtx.fillRect(x, 0, 8, size);
    }
  } else if (archetype === 'pavilion') {
    // Tall museum-like vertical glass bays & limestone piers
    const stone = isLight
      ? mixRgb({ r: 238, g: 240, b: 246 }, accentRgb, 0.14)
      : mixRgb({ r: 26, g: 24, b: 46 }, accentRgb, 0.18);
    cCtx.fillStyle = rgbStr(stone);
    cCtx.fillRect(0, 0, size, size);

    const cols = 6;
    const colW = size / cols;
    const rows = 4;
    const rowH = size / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * colW + 10;
        const y = r * rowH + 12;
        const w = colW - 20;
        const h = rowH - 22;

        // Glass bay
        const grad = cCtx.createLinearGradient(x, y, x, y + h);
        if (isLight) {
          const glassTop = mixRgb({ r: 196, g: 221, b: 245 }, accentRgb, 0.2);
          const glassBot = mixRgb({ r: 140, g: 175, b: 214 }, accentRgb, 0.16);
          grad.addColorStop(0, rgbStr(glassTop));
          grad.addColorStop(1, rgbStr(glassBot));
        } else {
          const lit = rand() > 0.25;
          if (lit) {
            const warm = mixRgb({ r: 253, g: 230, b: 178 }, accentRgb, 0.32);
            grad.addColorStop(0, rgbStr(warm));
            grad.addColorStop(1, rgbStr(mixRgb(warm, { r: 30, g: 27, b: 56 }, 0.45)));
            eCtx.fillStyle = rgbStr(mixRgb(warm, { r: 255, g: 255, b: 255 }, 0.15));
            eCtx.fillRect(x + 2, y + 2, w - 4, h - 4);
          } else {
            grad.addColorStop(0, '#13182e');
            grad.addColorStop(1, '#0b0f20');
          }
        }
        cCtx.fillStyle = grad;
        cCtx.fillRect(x, y, w, h);
        rCtx.fillStyle = '#202020';
        rCtx.fillRect(x, y, w, h);
      }
    }
  } else {
    // Sleek Glass Curtain Wall (tower, landmark, studio)
    const spandrelBase = isLight
      ? mixRgb({ r: 148, g: 163, b: 184 }, accentRgb, 0.22)
      : mixRgb({ r: 14, g: 22, b: 38 }, accentRgb, 0.16);
    cCtx.fillStyle = rgbStr(spandrelBase);
    cCtx.fillRect(0, 0, size, size);

    const floors = archetype === 'studio' ? 12 : 16;
    const cols = archetype === 'landmark' ? 12 : 10;
    const floorH = size / floors;
    const colW = size / cols;

    for (let f = 0; f < floors; f++) {
      const fy = f * floorH;
      const isSkyLobby = f === Math.floor(floors / 2) || (archetype === 'landmark' && f === floors - 1);

      if (isSkyLobby) {
        // Mechanical/sky-lobby recessed dark band with luminous accent strip
        cCtx.fillStyle = isLight ? rgbStr(mixRgb({ r: 90, g: 112, b: 138 }, accentRgb, 0.35)) : '#060c1a';
        cCtx.fillRect(0, fy + 2, size, floorH - 4);
        cCtx.fillStyle = accentHex;
        cCtx.fillRect(0, fy + floorH * 0.44, size, Math.max(3, floorH * 0.14));
        if (!isLight) {
          eCtx.fillStyle = accentHex;
          eCtx.fillRect(0, fy + floorH * 0.44, size, Math.max(3, floorH * 0.14));
        }
        rCtx.fillStyle = '#505050';
        rCtx.fillRect(0, fy + 2, size, floorH - 4);
        continue;
      }

      // Floor slab horizontal band
      cCtx.fillStyle = isLight
        ? rgbStr(mixRgb({ r: 205, g: 216, b: 230 }, accentRgb, 0.26))
        : rgbStr(mixRgb({ r: 20, g: 31, b: 52 }, accentRgb, 0.18));
      cCtx.fillRect(0, fy, size, Math.max(4, floorH * 0.26));

      // Office suite lighting continuity along a floor
      let suiteLit = rand() < (archetype === 'landmark' ? 0.56 : 0.46);
      let suiteTone = rand();

      for (let c = 0; c < cols; c++) {
        if (rand() < 0.42) {
          suiteLit = rand() < (archetype === 'landmark' ? 0.58 : 0.48);
          suiteTone = rand();
        }

        const wx = c * colW + 3;
        const wy = fy + Math.max(4, floorH * 0.26) + 1;
        const ww = colW - 6;
        const wh = floorH - Math.max(4, floorH * 0.26) - 3;

        if (isLight) {
          // Daylight architectural glazing with rich deep sky reflection gradient
          const grad = cCtx.createLinearGradient(wx, wy, wx + ww, wy + wh);
          const skyTint = mixRgb({ r: 86, g: 138, b: 192 }, accentRgb, 0.28);
          const deepGlass = mixRgb({ r: 34, g: 62, b: 98 }, accentRgb, 0.24);
          const brightnessJitter = (rand() - 0.5) * 0.14;
          grad.addColorStop(0, rgbStr(mixRgb(skyTint, { r: 210, g: 232, b: 252 }, Math.max(0, 0.22 + brightnessJitter))));
          grad.addColorStop(0.55, rgbStr(skyTint));
          grad.addColorStop(1, rgbStr(deepGlass));
          cCtx.fillStyle = grad;
          cCtx.fillRect(wx, wy, ww, wh);

          if (rand() < 0.20) {
            cCtx.fillStyle = 'rgba(226, 240, 255, 0.18)';
            cCtx.fillRect(wx, wy, ww, wh * 0.32);
          }
          rCtx.fillStyle = '#181818';
          rCtx.fillRect(wx, wy, ww, wh);
        } else {
          // Nighttime illuminated skyscraper glass
          if (suiteLit) {
            let winColor;
            if (suiteTone < 0.46) {
              // Warm architectural tungsten
              winColor = { r: 255, g: 224, b: 156 };
            } else if (suiteTone < 0.78) {
              // Crisp cool office white
              winColor = { r: 214, g: 240, b: 255 };
            } else {
              // Subtle language accent glow
              winColor = mixRgb(accentRgb, { r: 245, g: 250, b: 255 }, 0.42);
            }
            const dimFactor = 0.65 + rand() * 0.35;
            const litRgb = {
              r: Math.round(winColor.r * dimFactor),
              g: Math.round(winColor.g * dimFactor),
              b: Math.round(winColor.b * dimFactor),
            };
            const grad = cCtx.createLinearGradient(wx, wy, wx, wy + wh);
            grad.addColorStop(0, rgbStr(litRgb));
            grad.addColorStop(1, rgbStr(mixRgb(litRgb, { r: 15, g: 23, b: 42 }, 0.32)));
            cCtx.fillStyle = grad;
            cCtx.fillRect(wx, wy, ww, wh);

            const eRgb = {
              r: Math.round(litRgb.r * 0.92),
              g: Math.round(litRgb.g * 0.92),
              b: Math.round(litRgb.b * 0.92),
            };
            eCtx.fillStyle = rgbStr(eRgb);
            eCtx.fillRect(wx + 1, wy + 1, Math.max(1, ww - 2), Math.max(1, wh - 2));
          } else {
            // Unlit dark reflective night glass
            const darkGlass = mixRgb({ r: 10, g: 18, b: 34 }, accentRgb, 0.08 + rand() * 0.05);
            cCtx.fillStyle = rgbStr(darkGlass);
            cCtx.fillRect(wx, wy, ww, wh);
          }
          rCtx.fillStyle = '#242424';
          rCtx.fillRect(wx, wy, ww, wh);
        }
      }
    }

    // Crisp corner/vertical architectural mullions
    cCtx.fillStyle = isLight ? 'rgba(255,255,255,0.5)' : 'rgba(6,10,20,0.75)';
    for (let c = 0; c <= cols; c++) {
      cCtx.fillRect(c * colW - 1, 0, 2, size);
    }
  }

  const bundle = {
    map: configureTexture(colorCanvas, true, true),
    emissiveMap: configureTexture(emissiveCanvas, true, true),
    roughnessMap: configureTexture(roughCanvas, false, true),
  };
  facadeCache.set(key, bundle);
  return bundle;
}

export function getGroundTextures(theme) {
  if (groundCache.has(theme)) return groundCache.get(theme);
  const isLight = theme === 'light';
  const size = 512;

  const colorCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colorCanvas.width = roughCanvas.width = size;
  colorCanvas.height = roughCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');

  cCtx.fillStyle = isLight ? '#64748b' : '#080e1c';
  cCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = isLight ? '#d4d4d4' : '#7a7a7a';
  rCtx.fillRect(0, 0, size, size);

  // Subtle asphalt / stone noise
  const rand = mulberry32(isLight ? 404 : 808);
  for (let i = 0; i < 3200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = rand();
    cCtx.fillStyle = isLight
      ? `rgba(15,23,42,${(v * 0.11).toFixed(3)})`
      : `rgba(148,163,184,${(v * 0.05).toFixed(3)})`;
    cCtx.fillRect(x, y, 2, 2);
  }

  // Fine architectural blueprint grid
  cCtx.strokeStyle = isLight ? 'rgba(226,232,240,0.18)' : 'rgba(56,189,248,0.08)';
  cCtx.lineWidth = 1;
  for (let i = 0; i <= size; i += 64) {
    cCtx.beginPath();
    cCtx.moveTo(i, 0);
    cCtx.lineTo(i, size);
    cCtx.stroke();
    cCtx.beginPath();
    cCtx.moveTo(0, i);
    cCtx.lineTo(size, i);
    cCtx.stroke();
  }

  // Major tile seam
  cCtx.strokeStyle = isLight ? 'rgba(71,85,105,0.22)' : 'rgba(56,189,248,0.15)';
  cCtx.lineWidth = 2;
  cCtx.strokeRect(1, 1, size - 2, size - 2);

  // Wet-asphalt subtle glossy patches at night
  if (!isLight) {
    for (let i = 0; i < 45; i++) {
      const gx = rand() * size;
      const gy = rand() * size;
      const gr = 18 + rand() * 44;
      const grad = rCtx.createRadialGradient(gx, gy, 2, gx, gy, gr);
      grad.addColorStop(0, 'rgba(38,38,38,0.65)');
      grad.addColorStop(1, 'rgba(122,122,122,0)');
      rCtx.fillStyle = grad;
      rCtx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
    }
  }

  const map = configureTexture(colorCanvas, true, true);
  const roughnessMap = configureTexture(roughCanvas, false, true);
  map.repeat.set(36, 36);
  roughnessMap.repeat.set(36, 36);

  const res = { map, roughnessMap };
  groundCache.set(theme, res);
  return res;
}

export function getDistrictDeckTexture(theme) {
  if (deckCache.has(theme)) return deckCache.get(theme);
  const isLight = theme === 'light';
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');

  ctx.fillStyle = isLight ? '#cbd5e1' : '#111c33';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = isLight ? 'rgba(71,85,105,0.20)' : 'rgba(56,189,248,0.14)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= size; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const tex = configureTexture(c, true, true);
  deckCache.set(theme, tex);
  return tex;
}

export function getScannerRingTexture() {
  if (scannerRingTex) return scannerRingTex;
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Soft radial glow
  const glow = ctx.createRadialGradient(cx, cy, 140, cx, cy, 248);
  glow.addColorStop(0, 'rgba(56,189,248,0)');
  glow.addColorStop(0.65, 'rgba(56,189,248,0.22)');
  glow.addColorStop(0.85, 'rgba(56,189,248,0.65)');
  glow.addColorStop(1, 'rgba(56,189,248,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, 248, 0, Math.PI * 2);
  ctx.fill();

  // Outer dashed arcs
  ctx.strokeStyle = '#7dd3fc';
  ctx.lineWidth = 8;
  for (let i = 0; i < 4; i++) {
    const start = i * (Math.PI / 2) + 0.14;
    const end = start + Math.PI / 2 - 0.34;
    ctx.beginPath();
    ctx.arc(cx, cy, 220, start, end);
    ctx.stroke();
  }

  // Inner tick marks
  ctx.strokeStyle = 'rgba(224,242,254,0.85)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const r0 = i % 3 === 0 ? 176 : 186;
    const r1 = 198;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }

  scannerRingTex = configureTexture(c, true, false);
  return scannerRingTex;
}

export function createDistrictSignTexture(district, theme, labels = null) {
  const isLight = theme === 'light';
  const accent = LANG_PALETTE[district.dominantLang] || '#38bdf8';

  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 148;
  const ctx = c.getContext('2d');

  // Frosted glass rounded pill background
  const pad = 10;
  const r = 24;
  const w = c.width - pad * 2;
  const h = c.height - pad * 2;

  ctx.beginPath();
  ctx.roundRect(pad, pad, w, h, r);
  ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.88)' : 'rgba(11, 19, 38, 0.86)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = isLight ? 'rgba(148, 163, 184, 0.55)' : 'rgba(56, 189, 248, 0.42)';
  ctx.stroke();

  // Left vertical accent pill
  ctx.beginPath();
  ctx.roundRect(pad + 18, pad + 24, 10, h - 48, 5);
  ctx.fillStyle = accent;
  ctx.fill();

  const fontStack = '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';

  // Directory name
  const rawTitle = labels?.title ?? district.name;
  const title = rawTitle.length > 22 ? `${rawTitle.slice(0, 20)}…` : rawTitle;
  ctx.fillStyle = isLight ? '#0f172a' : '#f1f5f9';
  ctx.font = `700 40px ${fontStack}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(title, pad + 46, pad + 48);

  // Sub-metrics line
  const stats =
    labels?.stats ?? `${district.fileCount} files  ·  ${district.totalLines.toLocaleString()} lines`;
  ctx.fillStyle = isLight ? '#475569' : '#94a3b8';
  ctx.font = `500 26px ${fontStack}`;
  ctx.fillText(stats, pad + 46, pad + 95);

  return configureTexture(c, true, false);
}

export function createDistrictSignSprite(district, theme, labels = null) {
  const tex = createDistrictSignTexture(district, theme, labels);
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    depthTest: true,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.userData.district = district;
  const worldW = Math.max(4.6, Math.min(8.6, district.width * 0.68));
  sprite.scale.set(worldW, worldW * (148 / 640), 1);
  return sprite;
}

export function createCloudDome() {
  const geo = new THREE.SphereGeometry(275, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = rot * p * 2.02;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        if (vDir.y <= 0.03) discard;
        vec2 uv = (vDir.xz / (vDir.y + 0.18)) * 1.15;
        uv += vec2(uTime * 0.012, uTime * 0.006);
        float n = fbm(uv);
        float cloud = smoothstep(0.48, 0.78, n);
        float horizonFade = smoothstep(0.04, 0.28, vDir.y);
        float alpha = cloud * horizonFade * 0.52;
        vec3 col = mix(vec3(0.76, 0.86, 0.96), vec3(0.98, 0.99, 1.0), smoothstep(0.50, 0.82, n));
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const dome = new THREE.Mesh(geo, mat);
  dome.renderOrder = -9;
  return dome;
}

export function createSkyDome(theme) {
  const isLight = theme === 'light';
  const geo = new THREE.SphereGeometry(290, 32, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(isLight ? 0x4f8fd8 : 0x030712) },
      uMidColor: { value: new THREE.Color(isLight ? 0xbcd8f4 : 0x0b1633) },
      uHorizonColor: { value: new THREE.Color(isLight ? 0xedf3fa : 0x162b4d) },
      uSunDir: { value: new THREE.Vector3(0.5, 0.45, 0.35).normalize() },
      uSunColor: { value: new THREE.Color(isLight ? 0xfff4d6 : 0x1e3a8a) },
      uIsLight: { value: isLight ? 1.0 : 0.0 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uIsLight;
      varying vec3 vWorldDir;

      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.22, 0.85, h));

        float sunAmt = max(dot(normalize(vWorldDir), uSunDir), 0.0);
        col += uSunColor * pow(sunAmt, uIsLight > 0.5 ? 24.0 : 10.0) * (uIsLight > 0.5 ? 0.38 : 0.16);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(geo, mat);
  dome.renderOrder = -10;
  return dome;
}
