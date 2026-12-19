import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getFacadeTextures, LANG_HEX } from './textures.js';

export const ARCHETYPE_LABELS = {
  landmark: 'Landmark Tower',
  tower: 'Office Tower',
  studio: 'Glass Studio',
  datacenter: 'Data Center',
  pavilion: 'Doc Pavilion',
};

function prepGeo(geo) {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
  if (!nonIndexed.attributes.normal) nonIndexed.computeVertexNormals();
  // Ensure only position, normal, uv exist so mergeGeometries never fails
  for (const key of Object.keys(nonIndexed.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      nonIndexed.deleteAttribute(key);
    }
  }
  return nonIndexed;
}

function makeFacadeBox(w, h, d, x, y, z, uvScaleW = 3.0, uvScaleH = 4.2) {
  const geo = prepGeo(new THREE.BoxGeometry(w, h, d));
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const u = uv.getX(i);
    const v = uv.getY(i);

    if (ny > 0.5) {
      // Roof/floor cap: map to subtle neutral corner
      uv.setXY(i, u * 0.12, v * 0.12);
    } else if (nx > 0.5) {
      uv.setXY(i, u * Math.max(0.35, d / uvScaleW), v * Math.max(0.35, h / uvScaleH));
    } else {
      uv.setXY(i, u * Math.max(0.35, w / uvScaleW), v * Math.max(0.35, h / uvScaleH));
    }
  }
  geo.translate(x, y, z);
  return geo;
}

function makeTrimBox(w, h, d, x, y, z) {
  const geo = prepGeo(new THREE.BoxGeometry(w, h, d));
  geo.translate(x, y, z);
  return geo;
}

function makeCylinder(rt, rb, h, segs, x, y, z) {
  const geo = prepGeo(new THREE.CylinderGeometry(rt, rb, h, segs));
  geo.translate(x, y, z);
  return geo;
}

function makePitchedRoof(w, h, d, x, y, z) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0);
  shape.lineTo(w / 2, 0);
  shape.lineTo(0, h);
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: false,
  });
  extrude.translate(0, 0, -d / 2);
  const geo = prepGeo(extrude);
  geo.translate(x, y, z);
  return geo;
}

function makeCrownFrame(w, d, y, thickness, height) {
  const parts = [
    makeTrimBox(w, height, thickness, 0, y, d / 2 - thickness / 2),
    makeTrimBox(w, height, thickness, 0, y, -d / 2 + thickness / 2),
    makeTrimBox(thickness, height, d - thickness * 2, w / 2 - thickness / 2, y, 0),
    makeTrimBox(thickness, height, d - thickness * 2, -w / 2 + thickness / 2, y, 0),
  ];
  return parts;
}

export function heatToHex(heat) {
  // Cool steel blue -> amber -> vivid coral red
  const c = new THREE.Color();
  if (heat < 0.45) {
    c.lerpColors(new THREE.Color(0x334155), new THREE.Color(0x38bdf8), heat / 0.45);
  } else if (heat < 0.78) {
    c.lerpColors(new THREE.Color(0x38bdf8), new THREE.Color(0xf59e0b), (heat - 0.45) / 0.33);
  } else {
    c.lerpColors(new THREE.Color(0xf59e0b), new THREE.Color(0xf43f5e), (heat - 0.78) / 0.22);
  }
  return c.getHex();
}

export function buildProceduralBuilding(b, theme, deckTopY = 0.28) {
  const isLight = theme === 'light';
  const accentHex = LANG_HEX[b.lang] || LANG_HEX.other;
  const archetype = b.archetype || 'tower';
  const variant = (b.seed || 0) % 2;

  const facadeGeos = [];
  const trimGeos = [];
  const glowGeos = [];

  const w = b.w;
  const d = b.d;
  const h = b.h;
  let topY = 0;

  if (archetype === 'landmark') {
    // 1. Stepped monumental podium
    const podH = Math.min(1.3, Math.max(0.65, h * 0.08));
    trimGeos.push(makeTrimBox(w * 1.14, podH * 0.55, d * 1.14, 0, podH * 0.275, 0));
    facadeGeos.push(makeFacadeBox(w * 1.04, podH * 0.65, d * 1.04, 0, podH * 0.65, 0, 2.8, 3.6));
    trimGeos.push(makeTrimBox(w * 1.08, 0.12, d * 1.08, 0, podH + 0.06, 0));
    // Entrance luminous belt
    glowGeos.push(...makeCrownFrame(w * 1.09, d * 1.09, podH + 0.02, 0.05, 0.06));

    // 2. Three-tier setback tower
    const shaftH = Math.max(4.5, h - podH);
    const h1 = shaftH * 0.52;
    const h2 = shaftH * 0.30;
    const h3 = shaftH * 0.18;

    const y1 = podH + 0.12;
    facadeGeos.push(makeFacadeBox(w * 0.96, h1, d * 0.96, 0, y1 + h1 / 2, 0));
    // Corner pilasters on Tier 1
    const pilW = 0.12;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        trimGeos.push(makeTrimBox(pilW, h1 + 0.1, pilW, sx * (w * 0.48), y1 + h1 / 2, sz * (d * 0.48)));
      }
    }
    trimGeos.push(makeTrimBox(w * 1.0, 0.14, d * 1.0, 0, y1 + h1 + 0.07, 0));
    glowGeos.push(...makeCrownFrame(w * 1.01, d * 1.01, y1 + h1 + 0.07, 0.045, 0.06));

    const y2 = y1 + h1 + 0.14;
    facadeGeos.push(makeFacadeBox(w * 0.78, h2, d * 0.78, 0, y2 + h2 / 2, 0));
    trimGeos.push(makeTrimBox(w * 0.82, 0.12, d * 0.82, 0, y2 + h2 + 0.06, 0));

    const y3 = y2 + h2 + 0.12;
    facadeGeos.push(makeFacadeBox(w * 0.58, h3, d * 0.58, 0, y3 + h3 / 2, 0));

    // 3. Crown mechanical core + glowing crown frame + tapered spire
    const roofY = y3 + h3;
    const crownH = Math.max(0.45, w * 0.25);
    trimGeos.push(makeTrimBox(w * 0.44, crownH, d * 0.44, 0, roofY + crownH / 2, 0));
    glowGeos.push(...makeCrownFrame(w * 0.60, d * 0.60, roofY + 0.08, 0.06, 0.10));

    const spireH = Math.min(4.2, Math.max(1.8, h * 0.16));
    trimGeos.push(makeCylinder(0.02, 0.09, spireH, 8, 0, roofY + crownH + spireH / 2, 0));
    // Beacon bulb at spire apex
    glowGeos.push(makeCylinder(0.09, 0.09, 0.18, 8, 0, roofY + crownH + spireH + 0.08, 0));
    topY = roofY + crownH + spireH + 0.16;
  } else if (archetype === 'datacenter') {
    // Broad armored plinth + ribbed server hall + cooling tower array
    const plinthH = 0.34;
    trimGeos.push(makeTrimBox(w * 1.08, plinthH, d * 1.08, 0, plinthH / 2, 0));

    const bodyH = Math.max(1.1, h - plinthH);
    facadeGeos.push(makeFacadeBox(w * 0.98, bodyH, d * 0.98, 0, plinthH + bodyH / 2, 0, 2.6, 2.4));

    // Heavy corner structural buttresses
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        trimGeos.push(makeTrimBox(0.18, bodyH + 0.15, 0.18, sx * (w * 0.48), plinthH + bodyH / 2, sz * (d * 0.48)));
      }
    }

    const roofY = plinthH + bodyH;
    // Parapet walls
    trimGeos.push(...makeCrownFrame(w * 1.0, d * 1.0, roofY + 0.12, 0.10, 0.24));
    // Telemetry glowing bar along front & back parapet
    glowGeos.push(makeTrimBox(w * 0.72, 0.07, 0.07, 0, roofY + 0.18, d * 0.505));
    glowGeos.push(makeTrimBox(w * 0.72, 0.07, 0.07, 0, roofY + 0.18, -d * 0.505));

    // Rooftop cylindrical cooling towers
    const cols = w > 1.8 ? 2 : 1;
    const rad = Math.min(0.28, w * 0.16);
    for (let i = 0; i < cols; i++) {
      const ox = cols === 1 ? 0 : (i === 0 ? -w * 0.22 : w * 0.22);
      trimGeos.push(makeCylinder(rad, rad * 1.08, 0.42, 12, ox, roofY + 0.21, -d * 0.16));
      trimGeos.push(makeCylinder(rad * 0.72, rad * 0.72, 0.12, 12, ox, roofY + 0.44, -d * 0.16));
    }
    // Chiller unit box
    trimGeos.push(makeTrimBox(w * 0.46, 0.30, d * 0.26, 0, roofY + 0.15, d * 0.22));
    topY = roofY + 0.5;
  } else if (archetype === 'pavilion') {
    // Stepped gallery terrace + glass exhibition hall + pitched skylight roof
    const step1 = 0.22;
    const step2 = 0.18;
    trimGeos.push(makeTrimBox(w * 1.12, step1, d * 1.12, 0, step1 / 2, 0));
    trimGeos.push(makeTrimBox(w * 1.02, step2, d * 1.02, 0, step1 + step2 / 2, 0));

    const baseH = step1 + step2;
    const hallH = Math.max(1.1, h - baseH - 0.6);
    facadeGeos.push(makeFacadeBox(w * 0.92, hallH, d * 0.88, 0, baseH + hallH / 2, 0, 2.4, 2.8));

    // Exterior colonnade ribs
    const piers = 4;
    for (let i = 0; i < piers; i++) {
      const px = -w * 0.42 + (i / (piers - 1)) * (w * 0.84);
      trimGeos.push(makeTrimBox(0.09, hallH + 0.08, 0.11, px, baseH + hallH / 2, d * 0.45));
      trimGeos.push(makeTrimBox(0.09, hallH + 0.08, 0.11, px, baseH + hallH / 2, -d * 0.45));
    }

    const roofY = baseH + hallH;
    const ridgeH = Math.min(1.2, Math.max(0.55, w * 0.36));
    // Overhanging eaves + pitched prism roof
    trimGeos.push(makeTrimBox(w * 1.06, 0.12, d * 1.02, 0, roofY + 0.06, 0));
    trimGeos.push(makePitchedRoof(w * 1.02, ridgeH, d * 0.96, 0, roofY + 0.12, 0));
    // Glowing skylight ridge strip
    glowGeos.push(makeTrimBox(0.09, 0.09, d * 0.92, 0, roofY + 0.12 + ridgeH, 0));
    topY = roofY + 0.12 + ridgeH + 0.08;
  } else if (archetype === 'studio') {
    // Modern creative cantilevered / twin-offset glass architecture
    const podH = Math.min(0.6, h * 0.14);
    trimGeos.push(makeTrimBox(w * 0.86, podH, d * 0.86, 0, podH / 2, 0));

    const bodyH = Math.max(1.2, h - podH);
    const lowerH = bodyH * 0.56;
    const upperH = bodyH * 0.44;
    const shiftX = ((b.seed % 3) - 1) * w * 0.07;

    facadeGeos.push(makeFacadeBox(w * 0.92, lowerH, d * 0.92, 0, podH + lowerH / 2, 0, 2.8, 3.6));
    // Mid cantilever deck & neon ribbon
    const midY = podH + lowerH;
    trimGeos.push(makeTrimBox(w * 1.04, 0.14, d * 1.02, shiftX, midY + 0.07, 0));
    glowGeos.push(...makeCrownFrame(w * 1.05, d * 1.03, midY + 0.07, 0.05, 0.06));

    facadeGeos.push(makeFacadeBox(w * 0.98, upperH, d * 0.86, shiftX, midY + 0.14 + upperH / 2, 0, 2.8, 3.6));

    const roofY = midY + 0.14 + upperH;
    trimGeos.push(...makeCrownFrame(w * 1.0, d * 0.88, roofY + 0.09, 0.08, 0.18));
    // Glass atrium skylight box on roof
    glowGeos.push(makeTrimBox(w * 0.45, 0.22, d * 0.4, shiftX, roofY + 0.11, 0));
    topY = roofY + 0.28;
  } else {
    // Standard sleek 'tower' with podium, optional setback, HVAC boxes & roof frame
    const podH = Math.min(0.75, Math.max(0.32, h * 0.10));
    trimGeos.push(makeTrimBox(w * 1.07, podH, d * 1.07, 0, podH / 2, 0));
    trimGeos.push(makeTrimBox(w * 1.02, 0.08, d * 1.02, 0, podH + 0.04, 0));

    const shaftH = Math.max(1.0, h - podH);
    const yStart = podH + 0.08;
    let roofY = yStart + shaftH;

    if (h >= 6.0) {
      const h1 = shaftH * 0.65;
      const h2 = shaftH * 0.35;
      facadeGeos.push(makeFacadeBox(w * 0.94, h1, d * 0.94, 0, yStart + h1 / 2, 0));
      trimGeos.push(makeTrimBox(w * 0.98, 0.10, d * 0.98, 0, yStart + h1 + 0.05, 0));

      const y2 = yStart + h1 + 0.10;
      const w2 = w * 0.78;
      const d2 = d * 0.78;
      facadeGeos.push(makeFacadeBox(w2, h2, d2, 0, y2 + h2 / 2, 0));
      roofY = y2 + h2;

      trimGeos.push(...makeCrownFrame(w2 * 1.02, d2 * 1.02, roofY + 0.09, 0.07, 0.18));
      glowGeos.push(...makeCrownFrame(w2 * 1.03, d2 * 1.03, roofY + 0.17, 0.04, 0.05));
      // HVAC penthouse
      trimGeos.push(makeTrimBox(w2 * 0.46, 0.36, d2 * 0.42, -w2 * 0.12, roofY + 0.18, 0));
      if (h >= 9.0) {
        const mastH = Math.min(2.0, h * 0.12);
        trimGeos.push(makeCylinder(0.015, 0.04, mastH, 6, w2 * 0.18, roofY + mastH / 2, -d2 * 0.1));
        glowGeos.push(makeCylinder(0.05, 0.05, 0.10, 6, w2 * 0.18, roofY + mastH + 0.04, -d2 * 0.1));
        topY = roofY + mastH + 0.1;
      } else {
        topY = roofY + 0.38;
      }
    } else {
      facadeGeos.push(makeFacadeBox(w * 0.94, shaftH, d * 0.94, 0, yStart + shaftH / 2, 0));
      trimGeos.push(...makeCrownFrame(w * 0.96, d * 0.96, roofY + 0.07, 0.07, 0.14));
      trimGeos.push(makeTrimBox(w * 0.38, 0.22, d * 0.34, 0, roofY + 0.11, 0));
      glowGeos.push(makeTrimBox(w * 0.72, 0.05, 0.05, 0, roofY + 0.15, d * 0.47));
      topY = roofY + 0.25;
    }
  }

  // Merge each material bucket into a single lean BufferGeometry
  const facadeGeo = mergeGeometries(facadeGeos, false);
  const trimGeo = mergeGeometries(trimGeos, false);
  const glowGeo = glowGeos.length > 0 ? mergeGeometries(glowGeos, false) : null;
  facadeGeos.forEach((g) => g.dispose());
  trimGeos.forEach((g) => g.dispose());
  glowGeos.forEach((g) => g.dispose());

  const textures = getFacadeTextures(theme, archetype, b.lang, variant);

  const facadeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.map,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: textures.emissiveMap,
    emissiveIntensity: isLight ? 0.05 : 1.05,
    roughnessMap: textures.roughnessMap,
    roughness: isLight ? 0.65 : 0.72,
    metalness: isLight ? 0.28 : 0.45,
    envMapIntensity: isLight ? 1.15 : 0.95,
    transparent: true,
    opacity: 0.98,
  });

  const trimColor = isLight ? 0x94a3b8 : 0x1e293b;
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimColor,
    roughness: isLight ? 0.52 : 0.48,
    metalness: isLight ? 0.32 : 0.52,
    envMapIntensity: 0.85,
    transparent: true,
    opacity: 0.98,
  });

  const glowMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: isLight ? 0.45 : 1.65,
    roughness: 0.2,
    metalness: 0.1,
    transparent: true,
    opacity: 0.96,
  });

  const group = new THREE.Group();
  group.position.set(b.x, deckTopY, b.z);

  const facadeMesh = new THREE.Mesh(facadeGeo, facadeMat);
  facadeMesh.castShadow = true;
  facadeMesh.receiveShadow = true;
  facadeMesh.userData = { building: b };
  group.add(facadeMesh);

  const trimMesh = new THREE.Mesh(trimGeo, trimMat);
  trimMesh.castShadow = true;
  trimMesh.receiveShadow = true;
  trimMesh.userData = { building: b };
  group.add(trimMesh);

  let glowMesh = null;
  if (glowGeo) {
    glowMesh = new THREE.Mesh(glowGeo, glowMat);
    glowMesh.userData = { building: b };
    group.add(glowMesh);
  }

  // Optional Git Hotspot rooftop pulsing beacon
  let hotspotBeacon = null;
  if ((b.commits || 0) >= 3) {
    const bGroup = new THREE.Group();
    const orbGeo = new THREE.SphereGeometry(0.18, 12, 12);
    const orbMat = new THREE.MeshBasicMaterial({ color: 0xff4d6d });
    const orb = new THREE.Mesh(orbGeo, orbMat);
    orb.position.set(0, topY + 0.35, 0);
    bGroup.add(orb);

    const haloGeo = new THREE.RingGeometry(0.24, 0.38, 24);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.set(0, topY + 0.35, 0);
    bGroup.add(halo);

    group.add(bGroup);
    hotspotBeacon = { group: bGroup, halo, orb, phase: (b.seed % 100) * 0.1 };
  }

  return {
    building: b,
    group,
    facadeMesh,
    trimMesh,
    glowMesh,
    materials: { facadeMat, trimMat, glowMat },
    accentHex,
    heatHex: heatToHex(b.heat || 0),
    topWorldY: deckTopY + topY,
    hotspotBeacon,
  };
}
