import * as THREE from 'three';
import {
  createDistrictSignSprite,
  getDistrictDeckTexture,
  getGroundTextures,
  getScannerRingTexture,
  LANG_HEX,
} from './textures.js';

export const DECK_TOP_Y = 0.28;

export function buildUrbanEnvironment(cityData, theme, options = {}) {
  const isLight = theme === 'light';
  const envGroup = new THREE.Group();
  const districtSigns = [];
  const bounds = cityData.bounds || { minX: -20, maxX: 20, minZ: -20, maxZ: 20 };
  const span = Math.max(
    60,
    Math.abs(bounds.maxX - bounds.minX) + 40,
    Math.abs(bounds.maxZ - bounds.minZ) + 40
  );

  // 1. Textured urban asphalt/stone ground plane
  const groundSize = Math.max(280, span * 2.6);
  const groundTex = getGroundTextures(theme);
  const groundGeo = new THREE.PlaneGeometry(groundSize, groundSize);
  const groundMat = new THREE.MeshStandardMaterial({
    map: groundTex.map,
    roughnessMap: groundTex.roughnessMap,
    roughness: isLight ? 0.88 : 0.62,
    metalness: isLight ? 0.05 : 0.28,
    envMapIntensity: isLight ? 0.45 : 0.75,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  ground.receiveShadow = true;
  envGroup.add(ground);

  // 2. District layered platforms + collect streetlight & road dash transforms
  const deckTex = getDistrictDeckTexture(theme);
  const curbMat = new THREE.MeshStandardMaterial({
    color: isLight ? 0x475569 : 0x162238,
    roughness: 0.78,
    metalness: isLight ? 0.14 : 0.35,
  });

  const lampPositions = [];
  const dashMatrices = [];
  const dummy = new THREE.Object3D();

  for (const d of cityData.districts) {
    const accentHex = LANG_HEX[d.dominantLang] || 0x38bdf8;

    // Outer sidewalk curb
    const curbGeo = new THREE.BoxGeometry(d.width + 1.15, 0.14, d.depth + 1.15);
    const curb = new THREE.Mesh(curbGeo, curbMat);
    curb.position.set(d.x, 0.07, d.z);
    curb.receiveShadow = true;
    envGroup.add(curb);

    // Inner plaza deck
    const deckGeo = new THREE.BoxGeometry(d.width, 0.14, d.depth);
    const dTex = deckTex.clone();
    dTex.userData = { disposable: true };
    dTex.needsUpdate = true;
    dTex.repeat.set(Math.max(1, d.width / 4), Math.max(1, d.depth / 4));
    const deckMat = new THREE.MeshStandardMaterial({
      map: dTex,
      color: isLight ? 0xe2e8f0 : 0xdbeafe,
      roughness: isLight ? 0.76 : 0.52,
      metalness: isLight ? 0.08 : 0.3,
    });
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.set(d.x, 0.21, d.z);
    deck.receiveShadow = true;
    envGroup.add(deck);

    // Luminous district perimeter border
    const borderGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(d.width + 0.04, 0.04, d.depth + 0.04));
    const borderMat = new THREE.LineBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: isLight ? 0.6 : 0.85,
    });
    const border = new THREE.LineSegments(borderGeo, borderMat);
    border.position.set(d.x, DECK_TOP_Y + 0.01, d.z);
    envGroup.add(border);

    // Streetlamps at corners + mid-edges of large districts
    const hw = d.width / 2 + 0.34;
    const hd = d.depth / 2 + 0.34;
    lampPositions.push(
      { x: d.x - hw, z: d.z - hd, color: accentHex },
      { x: d.x + hw, z: d.z - hd, color: accentHex },
      { x: d.x - hw, z: d.z + hd, color: accentHex },
      { x: d.x + hw, z: d.z + hd, color: accentHex }
    );
    if (d.width > 12) {
      lampPositions.push(
        { x: d.x, z: d.z - hd, color: accentHex },
        { x: d.x, z: d.z + hd, color: accentHex }
      );
    }
    if (d.depth > 12) {
      lampPositions.push(
        { x: d.x - hw, z: d.z, color: accentHex },
        { x: d.x + hw, z: d.z, color: accentHex }
      );
    }

    // Road lane dashes framing the avenue around this district
    const roadOffset = 2.6;
    const stepX = 3.2;
    for (let rx = d.x - d.width / 2; rx <= d.x + d.width / 2; rx += stepX) {
      dummy.position.set(rx, 0.02, d.z + d.depth / 2 + roadOffset);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1.2, 1, 0.14);
      dummy.updateMatrix();
      dashMatrices.push(dummy.matrix.clone());

      dummy.position.set(rx, 0.02, d.z - d.depth / 2 - roadOffset);
      dummy.updateMatrix();
      dashMatrices.push(dummy.matrix.clone());
    }
    for (let rz = d.z - d.depth / 2; rz <= d.z + d.depth / 2; rz += stepX) {
      dummy.position.set(d.x + d.width / 2 + roadOffset, 0.02, rz);
      dummy.rotation.set(0, Math.PI / 2, 0);
      dummy.scale.set(1.2, 1, 0.14);
      dummy.updateMatrix();
      dashMatrices.push(dummy.matrix.clone());

      dummy.position.set(d.x - d.width / 2 - roadOffset, 0.02, rz);
      dummy.updateMatrix();
      dashMatrices.push(dummy.matrix.clone());
    }

    // Floating glass district nameplate
    const signLabels = options.getDistrictSignLabels ? options.getDistrictSignLabels(d) : null;
    const sign = createDistrictSignSprite(d, theme, signLabels);
    sign.position.set(d.x, 1.05, d.z + d.depth / 2 + 1.3);
    envGroup.add(sign);
    districtSigns.push(sign);
  }
  envGroup.userData.districtSigns = districtSigns;

  // 3. Instanced Streetlamps (only 2 draw calls for the whole city!)
  if (lampPositions.length > 0) {
    const poleGeo = new THREE.CylinderGeometry(0.035, 0.055, 1.35, 6);
    const poleMat = new THREE.MeshStandardMaterial({
      color: isLight ? 0x64748b : 0x334155,
      metalness: 0.7,
      roughness: 0.35,
    });
    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampPositions.length);

    const bulbGeo = new THREE.SphereGeometry(0.11, 8, 8);
    const bulbMat = new THREE.MeshBasicMaterial({
      color: isLight ? 0xf8fafc : 0xe0f2fe,
    });
    const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, lampPositions.length);

    const colorObj = new THREE.Color();
    lampPositions.forEach((lp, i) => {
      dummy.position.set(lp.x, 0.14 + 0.675, lp.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lp.x, 0.14 + 1.38, lp.z);
      dummy.updateMatrix();
      bulbInst.setMatrixAt(i, dummy.matrix);
      if (!isLight) {
        colorObj.setHex(lp.color).lerp(new THREE.Color(0xffffff), 0.55);
        bulbInst.setColorAt(i, colorObj);
      }
    });
    poleInst.instanceMatrix.needsUpdate = true;
    bulbInst.instanceMatrix.needsUpdate = true;
    if (bulbInst.instanceColor) bulbInst.instanceColor.needsUpdate = true;
    envGroup.add(poleInst, bulbInst);
  }

  // 4. Instanced Road Dashes (1 draw call!)
  if (dashMatrices.length > 0) {
    const dashGeo = new THREE.BoxGeometry(1, 0.02, 1);
    const dashMat = new THREE.MeshBasicMaterial({
      color: isLight ? 0xe2e8f0 : 0x38bdf8,
      transparent: true,
      opacity: isLight ? 0.55 : 0.28,
    });
    const dashInst = new THREE.InstancedMesh(dashGeo, dashMat, dashMatrices.length);
    dashMatrices.forEach((m, i) => dashInst.setMatrixAt(i, m));
    dashInst.instanceMatrix.needsUpdate = true;
    envGroup.add(dashInst);
  }

  // 5. Night ambient skyline stars / floating cyber motes
  if (!isLight) {
    const count = 320;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 45 + Math.random() * 140;
      const theta = Math.random() * Math.PI * 2;
      const y = 18 + Math.random() * 110;
      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(theta) * r;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xbae6fd,
      size: 0.75,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    });
    const stars = new THREE.Points(pGeo, pMat);
    envGroup.add(stars);
  }

  return envGroup;
}

export function createSelectionFX() {
  const group = new THREE.Group();
  group.visible = false;

  // Rotating holographic scanner reticle on the ground
  const ringGeo = new THREE.PlaneGeometry(1, 1);
  const ringMat = new THREE.MeshBasicMaterial({
    map: getScannerRingTexture(),
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const scannerRing = new THREE.Mesh(ringGeo, ringMat);
  scannerRing.rotation.x = -Math.PI / 2;
  scannerRing.position.y = 0.06;
  group.add(scannerRing);

  // Subtle vertical translucent sky beacon beam
  const beamGeo = new THREE.CylinderGeometry(0.14, 0.32, 16, 16, 1, true);
  beamGeo.translate(0, 8, 0);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  group.add(beam);

  return {
    group,
    scannerRing,
    beam,
    attachTo(entry) {
      if (!entry) {
        group.visible = false;
        return;
      }
      const b = entry.building;
      const ringScale = Math.max(b.w, b.d) * 2.15;
      group.position.set(b.x, DECK_TOP_Y, b.z);
      scannerRing.scale.set(ringScale, ringScale, 1);
      beam.position.set(0, Math.max(0.5, entry.topWorldY - DECK_TOP_Y), 0);
      group.visible = true;
    },
    update(time) {
      if (!group.visible) return;
      scannerRing.rotation.z = time * 0.75;
      beam.material.opacity = 0.18 + Math.sin(time * 3.2) * 0.08;
    },
  };
}
