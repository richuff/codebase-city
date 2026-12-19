import * as THREE from 'three';

const MAX_PULSES = 120;

export function buildDependencyNetwork(edges, buildingMap, theme) {
  const isLight = theme === 'light';
  const group = new THREE.Group();
  const cableEntries = [];

  // Limit to 220 cables for silky-smooth rendering
  const limitedEdges = (edges || []).slice(0, 220);

  for (const edge of limitedEdges) {
    const src = buildingMap.get(edge.from);
    const dst = buildingMap.get(edge.to);
    if (!src || !dst) continue;

    const start = new THREE.Vector3(src.building.x, Math.max(1.5, src.topWorldY - 0.15), src.building.z);
    const end = new THREE.Vector3(dst.building.x, Math.max(1.5, dst.topWorldY - 0.15), dst.building.z);
    const dist = start.distanceTo(end);
    const apex = Math.max(start.y, end.y) + Math.min(18, Math.max(2.6, dist * 0.32));

    const ctrl1 = start.clone().lerp(end, 0.28);
    ctrl1.y = apex;
    const ctrl2 = start.clone().lerp(end, 0.72);
    ctrl2.y = apex;

    const curve = new THREE.CubicBezierCurve3(start, ctrl1, ctrl2, end);
    const tubeGeo = new THREE.TubeGeometry(curve, 24, isLight ? 0.078 : 0.05, 6, false);
    const tubeMat = new THREE.MeshBasicMaterial({
      color: isLight ? 0xea580c : 0x38bdf8,
      transparent: true,
      opacity: isLight ? 0.48 : 0.24,
      depthWrite: false,
      blending: isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
    });

    const mesh = new THREE.Mesh(tubeGeo, tubeMat);
    group.add(mesh);
    cableEntries.push({
      from: edge.from,
      to: edge.to,
      curve,
      mesh,
      material: tubeMat,
    });
  }

  // Reusable instanced glowing data flow pulses traveling along active curves
  const pulseGeo = new THREE.SphereGeometry(isLight ? 0.21 : 0.16, 10, 10);
  const pulseMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.98,
    depthWrite: false,
    blending: isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
  });
  const pulseInst = new THREE.InstancedMesh(pulseGeo, pulseMat, MAX_PULSES);
  pulseInst.count = 0;
  group.add(pulseInst);

  let activeFlows = [];
  const dummy = new THREE.Object3D();
  const pt = new THREE.Vector3();
  const colorObj = new THREE.Color();

  function setSelected(selectedId) {
    activeFlows = [];
    const outColor = isLight ? 0xea580c : 0x38bdf8;
    const outPulseColor = isLight ? 0xfbbf24 : 0x7dd3fc;
    const inColor = isLight ? 0xc026d3 : 0xf472b6;
    const inPulseColor = isLight ? 0xf472b6 : 0xfbcfe8;
    const idleColor = isLight ? 0xd97706 : 0x38bdf8;
    const idlePulseColor = isLight ? 0xfef08a : 0xbae6fd;

    for (let i = 0; i < cableEntries.length; i++) {
      const c = cableEntries[i];
      if (selectedId) {
        if (c.from === selectedId) {
          // Outgoing dependency: I import this file
          c.material.color.setHex(outColor);
          c.material.opacity = isLight ? 0.94 : 0.92;
          activeFlows.push({ curve: c.curve, color: outPulseColor, speed: 0.44, count: 3 });
        } else if (c.to === selectedId) {
          // Incoming dependent: This file imports me
          c.material.color.setHex(inColor);
          c.material.opacity = isLight ? 0.94 : 0.92;
          activeFlows.push({ curve: c.curve, color: inPulseColor, speed: 0.44, count: 3 });
        } else {
          c.material.color.setHex(idleColor);
          c.material.opacity = isLight ? 0.06 : 0.035;
        }
      } else {
        c.material.color.setHex(idleColor);
        c.material.opacity = isLight ? 0.48 : 0.24;
      }
    }

    // When idle, animate subtle ambient data pulses across up to 16 cables
    if (!selectedId && cableEntries.length > 0) {
      const step = Math.max(1, Math.floor(cableEntries.length / 16));
      for (let i = 0; i < cableEntries.length && activeFlows.length < 16; i += step) {
        activeFlows.push({
          curve: cableEntries[i].curve,
          color: idlePulseColor,
          speed: 0.28,
          count: 1,
        });
      }
    }
  }

  function update(time) {
    let idx = 0;
    for (let f = 0; f < activeFlows.length && idx < MAX_PULSES; f++) {
      const flow = activeFlows[f];
      colorObj.setHex(flow.color);
      for (let k = 0; k < flow.count && idx < MAX_PULSES; k++) {
        const phase = (time * flow.speed + k / flow.count + f * 0.13) % 1;
        flow.curve.getPoint(phase, pt);
        // Smooth fade scale near endpoints
        const edgeFade = Math.sin(phase * Math.PI);
        const s = 0.6 + edgeFade * 0.9;
        dummy.position.copy(pt);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        pulseInst.setMatrixAt(idx, dummy.matrix);
        pulseInst.setColorAt(idx, colorObj);
        idx++;
      }
    }
    pulseInst.count = idx;
    if (idx > 0) {
      pulseInst.instanceMatrix.needsUpdate = true;
      if (pulseInst.instanceColor) pulseInst.instanceColor.needsUpdate = true;
    }
  }

  setSelected(null);

  return {
    group,
    cableEntries,
    setSelected,
    update,
  };
}
