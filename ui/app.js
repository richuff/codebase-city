import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import { z } from 'zod';
import { createCloudDome, createSkyDome } from './textures.js';
import { ARCHETYPE_LABELS, buildProceduralBuilding } from './architecture.js';
import { buildUrbanEnvironment, createSelectionFX, DECK_TOP_Y } from './environment.js';
import { buildDependencyNetwork } from './cables.js';

const app = new App({ name: 'Codebase City 3D', version: '2.0.0' }, {});

// DOM bindings
const canvas = document.getElementById('cityCanvas');
const pathForm = document.getElementById('pathForm');
const pathInput = document.getElementById('pathInput');
const searchInput = document.getElementById('searchInput');
const projectTitle = document.getElementById('projectTitle');
const statFiles = document.getElementById('statFiles');
const statDistricts = document.getElementById('statDistricts');
const statLines = document.getElementById('statLines');
const statEdges = document.getElementById('statEdges');
const hoverTooltip = document.getElementById('hoverTooltip');
const inspectorPanel = document.getElementById('inspectorPanel');
const statusOverlay = document.getElementById('statusOverlay');
const statusText = document.getElementById('statusText');

const inspName = document.getElementById('inspName');
const inspArchetype = document.getElementById('inspArchetype');
const inspPath = document.getElementById('inspPath');
const inspLines = document.getElementById('inspLines');
const inspSize = document.getElementById('inspSize');
const inspCommits = document.getElementById('inspCommits');
const inspIO = document.getElementById('inspIO');
const inspEdgeCount = document.getElementById('inspEdgeCount');
const inspDeps = document.getElementById('inspDeps');
const inspCode = document.getElementById('inspCode');

const btnResetView = document.getElementById('btnResetView');
const btnTopView = document.getElementById('btnTopView');
const btnAutoRotate = document.getElementById('btnAutoRotate');
const btnHeatmap = document.getElementById('btnHeatmap');
const btnBloom = document.getElementById('btnBloom');
const btnThemeToggle = document.getElementById('btnThemeToggle');
const btnSnapshot = document.getElementById('btnSnapshot');
const btnCloseInspector = document.getElementById('btnCloseInspector');
const btnFocusBuilding = document.getElementById('btnFocusBuilding');
const btnOpenFile = document.getElementById('btnOpenFile');
const btnAskAi = document.getElementById('btnAskAi');
const legendBar = document.getElementById('legendBar');
const heatmapLegend = document.getElementById('heatmapLegend');

// Renderer setup with cinematic ACES Filmic tone mapping
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();

function createDaySkyMesh() {
  const sky = new Sky();
  sky.scale.setScalar(600);
  const uniforms = sky.material.uniforms;
  uniforms['turbidity'].value = 2.2;
  uniforms['rayleigh'].value = 1.35;
  uniforms['mieCoefficient'].value = 0.004;
  uniforms['mieDirectionalG'].value = 0.78;
  const sun = new THREE.Vector3();
  const phi = THREE.MathUtils.degToRad(90 - 36);
  const theta = THREE.MathUtils.degToRad(135);
  sun.setFromSphericalCoords(1, phi, theta);
  uniforms['sunPosition'].value.copy(sun);
  return sky;
}

// Physical reflections: RoomEnvironment for night, baked Preetham Sky for daytime
const pmrem = new THREE.PMREMGenerator(renderer);
const darkEnvRT = pmrem.fromScene(new RoomEnvironment(), 0.04);

const skyEnvScene = new THREE.Scene();
skyEnvScene.add(createDaySkyMesh());
const lightEnvRT = pmrem.fromScene(skyEnvScene, 0.04);
pmrem.dispose();

scene.environment = darkEnvRT.texture;

const camera = new THREE.PerspectiveCamera(45, 1, 0.2, 650);
camera.position.set(34, 28, 38);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.maxPolarAngle = Math.PI / 2 - 0.04;
controls.minDistance = 4;
controls.maxDistance = 260;

// Post-processing composer (subtle selective-feeling UnrealBloomPass)
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);

const bloomPass = new UnrealBloomPass(new THREE.Vector2(800, 600), 0.42, 0.55, 0.72);
composer.addPass(bloomPass);

const outputPass = new OutputPass();
composer.addPass(outputPass);

// Layered Architectural Lighting Rig
const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.85);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xe0f2fe, 1.35);
sunLight.position.set(42, 66, 36);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.bias = -0.0004;
sunLight.shadow.normalBias = 0.03;
scene.add(sunLight);

const rimLight = new THREE.DirectionalLight(0x818cf8, 0.55);
rimLight.position.set(-40, 28, -32);
scene.add(rimLight);

// Scene containers
const cityGroup = new THREE.Group();
scene.add(cityGroup);

const selectionFX = createSelectionFX();
scene.add(selectionFX.group);

let skyDome = null;
let cloudDome = null;
let currentTheme = 'dark';
let currentCity = null;
let bloomEnabled = true;
let heatmapMode = false;

let buildingEntries = [];
let raycastTargets = [];
let buildingMap = new Map();
let hotspotBeacons = [];
let cableNetwork = null;

let selectedEntry = null;
let hoveredEntry = null;
let activeLangFilter = 'all';
let searchQuery = '';

// Smooth Camera Fly-to Animator
let cameraAnim = null;

function cancelCameraAnim() {
  cameraAnim = null;
}
controls.addEventListener('start', cancelCameraAnim);

function flyTo(targetPos, cameraPos, duration = 760) {
  cameraAnim = {
    startTime: performance.now(),
    duration,
    fromTarget: controls.target.clone(),
    toTarget: targetPos.clone(),
    fromPos: camera.position.clone(),
    toPos: cameraPos.clone(),
  };
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function applyThemeScene(theme) {
  currentTheme = theme === 'light' ? 'light' : 'dark';
  const isLight = currentTheme === 'light';
  document.documentElement.setAttribute('data-city-theme', currentTheme);

  const fogHex = isLight ? 0x9ec5e8 : 0x091326;
  scene.background = new THREE.Color(fogHex);
  scene.fog = new THREE.FogExp2(fogHex, isLight ? 0.0018 : 0.0038);
  scene.environment = isLight ? lightEnvRT.texture : darkEnvRT.texture;

  if (skyDome) {
    scene.remove(skyDome);
    skyDome.geometry.dispose();
    skyDome.material.dispose();
    skyDome = null;
  }
  if (cloudDome) {
    scene.remove(cloudDome);
    cloudDome.geometry.dispose();
    cloudDome.material.dispose();
    cloudDome = null;
  }

  if (isLight) {
    skyDome = createDaySkyMesh();
    scene.add(skyDome);
    cloudDome = createCloudDome();
    scene.add(cloudDome);

    hemiLight.color.setHex(0xbae6fd);
    hemiLight.groundColor.setHex(0x475569);
    hemiLight.intensity = 0.65;

    sunLight.color.setHex(0xfff3e0);
    sunLight.intensity = 1.32;

    rimLight.color.setHex(0x60a5fa);
    rimLight.intensity = 0.45;

    renderer.toneMappingExposure = 0.88;
    bloomPass.threshold = 0.96;
    bloomPass.strength = 0.05;
    bloomPass.radius = 0.25;
  } else {
    skyDome = createSkyDome(currentTheme);
    scene.add(skyDome);

    hemiLight.color.setHex(0x60a5fa);
    hemiLight.groundColor.setHex(0x0b1224);
    hemiLight.intensity = 0.85;

    sunLight.color.setHex(0xcbe8ff);
    sunLight.intensity = 1.25;

    rimLight.color.setHex(0x818cf8);
    rimLight.intensity = 0.65;

    renderer.toneMappingExposure = 1.14;
    bloomPass.threshold = 0.72;
    bloomPass.strength = 0.42;
    bloomPass.radius = 0.55;
  }
}

applyThemeScene('dark');

function showStatus(msg) {
  statusText.textContent = msg;
  statusOverlay.classList.remove('hidden');
}

function hideStatus() {
  statusOverlay.classList.add('hidden');
}

function resizeRenderer() {
  const width = canvas.clientWidth || window.innerWidth;
  const height = canvas.clientHeight || window.innerHeight;
  if (width <= 0 || height <= 0) return;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
  composer.setSize(width, height);
  bloomPass.resolution.set(width, height);
}

window.addEventListener('resize', resizeRenderer);
resizeRenderer();

function disposeCityGroup() {
  cityGroup.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        // Dispose unique sprite/cloned deck maps, preserve shared cached maps from textures.js
        if ((obj.isSprite || m.map?.userData?.disposable) && m.map) m.map.dispose();
        m.dispose();
      }
    }
  });
  while (cityGroup.children.length > 0) {
    cityGroup.remove(cityGroup.children[0]);
  }
}

function fitShadowCamera(bounds) {
  const b = bounds || { minX: -25, maxX: 25, minZ: -25, maxZ: 25 };
  const half = Math.max(
    28,
    Math.abs(b.maxX - b.minX) * 0.75 + 10,
    Math.abs(b.maxZ - b.minZ) * 0.75 + 10
  );
  sunLight.shadow.camera.left = -half;
  sunLight.shadow.camera.right = half;
  sunLight.shadow.camera.top = half;
  sunLight.shadow.camera.bottom = -half;
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = half * 4 + 80;
  sunLight.shadow.camera.updateProjectionMatrix();
}

function buildCity(data, preserveCamera = false) {
  const prevSelectedId = preserveCamera ? selectedEntry?.building?.id : null;
  currentCity = data;

  disposeCityGroup();
  buildingEntries = [];
  raycastTargets = [];
  buildingMap = new Map();
  hotspotBeacons = [];
  cableNetwork = null;
  selectedEntry = null;
  hoveredEntry = null;
  selectionFX.attachTo(null);

  if (!preserveCamera) {
    inspectorPanel.classList.add('hidden');
  }

  pathInput.value = data.rootDir || '';
  projectTitle.textContent = data.projectName || 'Codebase City 3D';
  statFiles.textContent = `${data.summary.totalFiles} files`;
  statDistricts.textContent = `${data.summary.totalDistricts} districts`;
  statLines.textContent = `${data.summary.totalLines.toLocaleString()} lines`;
  statEdges.textContent = `${data.summary.totalEdges} edges`;

  fitShadowCamera(data.bounds);

  // 1. Urban environment (ground, curbs, decks, streetlamps, lane dashes, district signs, stars)
  const envGroup = buildUrbanEnvironment(data, currentTheme);
  cityGroup.add(envGroup);

  // 2. Procedural layered buildings
  for (const b of data.buildings) {
    const entry = buildProceduralBuilding(b, currentTheme, DECK_TOP_Y);
    cityGroup.add(entry.group);
    buildingEntries.push(entry);
    buildingMap.set(b.id, entry);
    raycastTargets.push(entry.facadeMesh, entry.trimMesh);
    if (entry.hotspotBeacon) {
      hotspotBeacons.push(entry.hotspotBeacon);
    }
  }

  // 3. Animated glowing TubeGeometry dependency cables & flowing data pulses
  cableNetwork = buildDependencyNetwork(data.edges, buildingMap, currentTheme);
  cityGroup.add(cableNetwork.group);

  if (prevSelectedId && buildingMap.has(prevSelectedId)) {
    selectedEntry = buildingMap.get(prevSelectedId);
    selectionFX.attachTo(selectedEntry);
    cableNetwork.setSelected(prevSelectedId);
  }

  applyVisualState();
  if (!preserveCamera) {
    resetCameraView(false);
  }
  hideStatus();
}

function applyVisualState() {
  const q = searchQuery.trim().toLowerCase();
  const selectedId = selectedEntry?.building?.id || null;
  const isLight = currentTheme === 'light';

  for (const entry of buildingEntries) {
    const b = entry.building;
    const matchLang = heatmapMode || activeLangFilter === 'all' || b.lang === activeLangFilter;
    const matchQuery = !q || b.id.toLowerCase().includes(q) || b.name.toLowerCase().includes(q);
    const isMatch = matchLang && matchQuery;
    const isSelected = selectedId === b.id;

    const alpha = isMatch ? 0.98 : 0.14;
    entry.materials.facadeMat.opacity = alpha;
    entry.materials.trimMat.opacity = alpha;
    entry.materials.glowMat.opacity = isMatch ? 0.96 : 0.12;

    if (heatmapMode) {
      entry.materials.facadeMat.color.setHex(entry.heatHex);
      entry.materials.glowMat.color.setHex(entry.heatHex);
      entry.materials.glowMat.emissive.setHex(entry.heatHex);
    } else {
      entry.materials.facadeMat.color.setHex(0xffffff);
      entry.materials.glowMat.color.setHex(entry.accentHex);
      entry.materials.glowMat.emissive.setHex(entry.accentHex);
    }

    if (isSelected) {
      entry.materials.facadeMat.emissive.setHex(0x7dd3fc);
      entry.materials.facadeMat.emissiveIntensity = isLight ? 0.45 : 1.55;
      entry.materials.glowMat.emissiveIntensity = isLight ? 0.95 : 2.3;
    } else {
      entry.materials.facadeMat.emissive.setHex(0xffffff);
      entry.materials.facadeMat.emissiveIntensity = isLight ? 0.05 : 1.05;
      entry.materials.glowMat.emissiveIntensity = isLight ? 0.45 : 1.65;
    }
  }

  if (cableNetwork) {
    cableNetwork.setSelected(selectedId);
  }
}

function getCitySpan() {
  if (!currentCity || !currentCity.districts || currentCity.districts.length === 0) return 22;
  let maxSpan = 18;
  for (const d of currentCity.districts) {
    maxSpan = Math.max(maxSpan, Math.abs(d.x) + d.width / 2, Math.abs(d.z) + d.depth / 2);
  }
  return maxSpan;
}

function resetCameraView(animate = true) {
  const maxSpan = getCitySpan();
  const dist = Math.max(26, maxSpan * 1.55);
  const target = new THREE.Vector3(0, 2.2, 0);
  const pos = new THREE.Vector3(dist * 0.88, dist * 0.68, dist * 0.94);
  if (animate) {
    flyTo(target, pos, 780);
  } else {
    cancelCameraAnim();
    controls.target.copy(target);
    camera.position.copy(pos);
    controls.update();
  }
}

function focusEntry(entry, closeUp = true) {
  if (!entry) return;
  const b = entry.building;
  const lookY = Math.min(10, DECK_TOP_Y + b.h * 0.45);
  const target = new THREE.Vector3(b.x, lookY, b.z);

  if (closeUp) {
    const rad = Math.max(11, Math.min(26, b.h * 1.15 + 7));
    // Preserve current azimuth direction so camera glides naturally without whipping around
    const curDir = new THREE.Vector3().subVectors(camera.position, controls.target);
    curDir.y = 0;
    if (curDir.lengthSq() < 0.01) curDir.set(1, 0, 1);
    curDir.normalize();
    const pos = new THREE.Vector3(
      b.x + curDir.x * rad,
      Math.max(7.5, entry.topWorldY * 0.72 + 5.5),
      b.z + curDir.z * rad
    );
    flyTo(target, pos, 720);
  } else {
    // Gentle pan while keeping current offset if already near, otherwise smoothly zoom in
    const offset = new THREE.Vector3().subVectors(camera.position, controls.target);
    const dist = offset.length();
    if (dist > 44) {
      offset.setLength(28);
      offset.y = Math.max(12, offset.y);
    }
    const pos = target.clone().add(offset);
    flyTo(target, pos, 620);
  }
}

async function selectBuilding(b, flyClose = false) {
  const entry = buildingMap.get(b.id);
  if (!entry) return;

  selectedEntry = entry;
  selectionFX.attachTo(entry);
  applyVisualState();
  focusEntry(entry, flyClose);

  inspName.textContent = b.name;
  inspArchetype.textContent = ARCHETYPE_LABELS[b.archetype] || 'Building';
  inspPath.textContent = b.id;
  inspLines.textContent = String(b.lines);
  inspSize.textContent = `${(b.bytes / 1024).toFixed(1)} KB`;
  inspCommits.textContent = String(b.commits || 0);
  inspIO.textContent = `${b.outDegree || 0} / ${b.inDegree || 0}`;

  const relatedEdges = (currentCity?.edges || []).filter((e) => e.from === b.id || e.to === b.id);
  inspEdgeCount.textContent = String(relatedEdges.length);
  inspDeps.innerHTML = '';

  if (relatedEdges.length === 0) {
    inspDeps.innerHTML = '<span class="metric-label">No static imports or dependents</span>';
  } else {
    for (const edge of relatedEdges.slice(0, 28)) {
      const isOut = edge.from === b.id;
      const targetId = isOut ? edge.to : edge.from;
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `dep-chip ${isOut ? 'dep-out' : 'dep-in'}`;
      chip.title = isOut ? `Imports ${targetId}` : `Imported by ${targetId}`;
      chip.textContent = `${isOut ? '→' : '←'} ${targetId}`;
      chip.addEventListener('click', () => {
        const target = buildingMap.get(targetId);
        if (target) {
          selectBuilding(target.building, true);
        }
      });
      inspDeps.appendChild(chip);
    }
  }

  const caps = app.getHostCapabilities();
  btnAskAi.classList.toggle('hidden', !caps?.message);

  inspCode.textContent = 'Loading preview...';
  inspectorPanel.classList.remove('hidden');

  try {
    const res = await app.callServerTool({
      name: 'inspect_file',
      arguments: { rootDir: currentCity.rootDir, relPath: b.id },
    });
    const details = res.structuredContent;
    inspCode.textContent = details?.preview || '(empty file)';
  } catch (err) {
    inspCode.textContent = `Preview failed: ${err?.message || err}`;
  }
}

// Pointer raycasting & double-click fly-to
canvas.addEventListener('pointermove', (ev) => {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(raycastTargets, false);
  if (hits.length > 0) {
    const b = hits[0].object.userData.building;
    hoveredEntry = buildingMap.get(b.id) || null;
    canvas.style.cursor = 'pointer';
    const archLabel = ARCHETYPE_LABELS[b.archetype] || 'Building';
    const depInfo =
      (b.outDegree || 0) + (b.inDegree || 0) > 0
        ? `<br/>Deps: →${b.outDegree || 0} · ←${b.inDegree || 0}`
        : '';
    hoverTooltip.innerHTML =
      `<div class="tt-head"><strong>${b.name}</strong><span class="tt-badge">${archLabel}</span></div>` +
      `<div class="tt-meta">District: ${b.district}</div>` +
      `<div class="tt-meta">${b.lines} lines · ${(b.bytes / 1024).toFixed(1)} KB${b.commits ? ` · ${b.commits} commits` : ''}${depInfo}</div>`;
    hoverTooltip.style.left = `${Math.min(rect.width - 250, ev.clientX - rect.left + 14)}px`;
    hoverTooltip.style.top = `${Math.min(rect.height - 105, ev.clientY - rect.top + 14)}px`;
    hoverTooltip.classList.remove('hidden');
  } else {
    hoveredEntry = null;
    canvas.style.cursor = 'grab';
    hoverTooltip.classList.add('hidden');
  }
});

let pointerDownPos = { x: 0, y: 0 };
canvas.addEventListener('pointerdown', (ev) => {
  pointerDownPos = { x: ev.clientX, y: ev.clientY };
});

canvas.addEventListener('pointerup', (ev) => {
  const dist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
  if (dist > 5) return;
  if (hoveredEntry?.building) {
    selectBuilding(hoveredEntry.building, false);
  }
});

canvas.addEventListener('dblclick', () => {
  if (hoveredEntry?.building) {
    selectBuilding(hoveredEntry.building, true);
  }
});

// HUD Actions
pathForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const target = pathInput.value.trim();
  if (!target) return;
  showStatus(`Scanning ${target} ...`);
  try {
    const res = await app.callServerTool({
      name: 'scan_directory',
      arguments: { path: target },
    });
    if (res.structuredContent) {
      buildCity(res.structuredContent, false);
    } else {
      hideStatus();
    }
  } catch (err) {
    showStatus(`Scan failed: ${err?.message || err}`);
    setTimeout(hideStatus, 2200);
  }
});

searchInput.addEventListener('input', () => {
  searchQuery = searchInput.value;
  applyVisualState();
});

legendBar.addEventListener('click', (ev) => {
  const btn = ev.target.closest('.legend-item');
  if (!btn) return;
  legendBar.querySelectorAll('.legend-item').forEach((el) => el.classList.remove('active'));
  btn.classList.add('active');
  activeLangFilter = btn.dataset.lang || 'all';
  applyVisualState();
});

btnResetView.addEventListener('click', () => resetCameraView(true));

btnTopView.addEventListener('click', () => {
  const span = getCitySpan();
  flyTo(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, Math.max(52, span * 2.35), 0.15), 760);
});

btnAutoRotate.addEventListener('click', () => {
  controls.autoRotate = !controls.autoRotate;
  controls.autoRotateSpeed = 0.9;
  btnAutoRotate.classList.toggle('active', controls.autoRotate);
});

btnHeatmap.addEventListener('click', () => {
  heatmapMode = !heatmapMode;
  btnHeatmap.classList.toggle('active', heatmapMode);
  legendBar.classList.toggle('hidden', heatmapMode);
  heatmapLegend.classList.toggle('hidden', !heatmapMode);
  applyVisualState();
});

btnBloom.addEventListener('click', () => {
  bloomEnabled = !bloomEnabled;
  btnBloom.classList.toggle('active', bloomEnabled);
});
btnBloom.classList.add('active');

btnThemeToggle.addEventListener('click', () => {
  applyThemeScene(currentTheme === 'dark' ? 'light' : 'dark');
  if (currentCity) buildCity(currentCity, true);
});

btnSnapshot.addEventListener('click', () => {
  if (bloomEnabled) composer.render();
  else renderer.render(scene, camera);
  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = `codebase-city-${(currentCity?.projectName || 'view').replace(/[^\w-]+/g, '_')}.png`;
  a.click();
});

btnCloseInspector.addEventListener('click', () => {
  selectedEntry = null;
  selectionFX.attachTo(null);
  inspectorPanel.classList.add('hidden');
  applyVisualState();
});

btnFocusBuilding.addEventListener('click', () => {
  if (selectedEntry) focusEntry(selectedEntry, true);
});

btnOpenFile.addEventListener('click', async () => {
  if (!selectedEntry || !currentCity) return;
  const full = `${currentCity.rootDir.replace(/\\/g, '/')}/${selectedEntry.building.id}`.replace(/\/+/g, '/');
  const uri = full.startsWith('/') ? `file://${full}` : `file:///${full}`;
  try {
    await app.request(
      {
        method: 'com.google.antigravity/toggle-aux-pane',
        params: { tabType: 'fileView', uri },
      },
      z.object({ isError: z.boolean().optional() }).passthrough()
    );
  } catch {
    // Unsupported in global view
  }
});

btnAskAi.addEventListener('click', async () => {
  if (!selectedEntry || !currentCity) return;
  const b = selectedEntry.building;
  const prevText = btnAskAi.textContent;
  btnAskAi.disabled = true;
  btnAskAi.textContent = 'Sending...';
  try {
    const result = await app.sendMessage({
      role: 'user',
      content: [
        {
          type: 'text',
          text: `Analyze \`${b.id}\` from Codebase City 3D (${ARCHETYPE_LABELS[b.archetype] || 'File'}, ${b.lines} lines, ${b.outDegree || 0} outgoing imports, ${b.inDegree || 0} incoming dependents): explain its core responsibilities, coupling risks, and refactoring opportunities.`,
        },
      ],
    });
    if (result?.isError) {
      btnAskAi.textContent = 'Rejected';
    } else {
      btnAskAi.textContent = 'Sent ✓';
    }
  } catch (err) {
    btnAskAi.textContent = 'Unsupported';
    console.warn('sendMessage failed:', err);
  } finally {
    setTimeout(() => {
      btnAskAi.disabled = false;
      btnAskAi.textContent = prevText;
    }, 1800);
  }
});

// Main animation loop
const clock = new THREE.Clock();
function animate(now) {
  requestAnimationFrame(animate);
  const elapsed = clock.getElapsedTime();

  // Smooth camera fly-to update
  if (cameraAnim) {
    const rawT = (now - cameraAnim.startTime) / cameraAnim.duration;
    if (rawT >= 1) {
      controls.target.copy(cameraAnim.toTarget);
      camera.position.copy(cameraAnim.toPos);
      cameraAnim = null;
    } else {
      const k = easeInOutCubic(Math.max(0, rawT));
      controls.target.lerpVectors(cameraAnim.fromTarget, cameraAnim.toTarget, k);
      camera.position.lerpVectors(cameraAnim.fromPos, cameraAnim.toPos, k);
    }
  }

  // Pulse Git hotspot beacons
  for (let i = 0; i < hotspotBeacons.length; i++) {
    const hb = hotspotBeacons[i];
    const wave = (Math.sin(elapsed * 3.4 + hb.phase) + 1) * 0.5;
    const ringScale = 0.85 + wave * 0.95;
    hb.halo.scale.set(ringScale, ringScale, 1);
    hb.halo.material.opacity = 0.85 - wave * 0.55;
    hb.orb.scale.setScalar(0.85 + wave * 0.35);
  }

  // Selection scanner ring & sky beacon
  selectionFX.update(elapsed);

  // Drifting procedural daytime clouds
  if (cloudDome) {
    cloudDome.material.uniforms.uTime.value = elapsed;
  }

  // Flowing dependency packets
  if (cableNetwork) {
    cableNetwork.update(elapsed);
  }

  controls.update();
  if (bloomEnabled) {
    composer.render();
  } else {
    renderer.render(scene, camera);
  }
}
requestAnimationFrame(animate);

// MCP App lifecycle
app.ontoolinput = ({ arguments: args }) => {
  showStatus(args?.path ? `Scanning ${args.path} ...` : 'Building 3D Codebase City...');
};

app.ontoolresult = (result) => {
  if (result?.structuredContent?.buildings) {
    buildCity(result.structuredContent, false);
  } else {
    hideStatus();
  }
};

app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) {
    applyDocumentTheme(ctx.theme);
    applyThemeScene(ctx.theme);
    if (currentCity) buildCity(currentCity, true);
  }
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

async function init() {
  await app.connect();
  const ctx = app.getHostContext();
  if (ctx?.theme) {
    applyDocumentTheme(ctx.theme);
    applyThemeScene(ctx.theme);
  }
  if (ctx?.styles?.variables) {
    applyHostStyleVariables(ctx.styles.variables);
  }
}

init().catch((err) => {
  showStatus(`Initialization failed: ${err?.message || err}`);
});
