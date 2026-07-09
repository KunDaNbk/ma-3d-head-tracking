import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { HeadTracker } from './tracker.js';
import { createRenderer, createScene, createCamera, createCalibrationScene, createMainScene, getMeshObjects, createImportedGroup, clearImportedGroup, addImportedModel } from './scene.js';
import { computeOffAxisProjection, DEPTH_MODES, getDepthModeConfig } from './projection.js';
import { createParams, setupUI, drawWebcamOverlay, showStatus, populateCameraSelect, updatePermStatus, setImportStatus } from './ui.js';
import { loadModel, isSupported, disposeGaussianViewer } from './loader.js';
import { showGaussianViewer, hideGaussianViewer, resizeGaussianViewer, getActiveViewer, setGaussianCameraPreset } from './gaussian-viewer.js';

const container = document.getElementById('threeContainer');
const statusEl = document.getElementById('appStatus');
const webcamCanvas = document.getElementById('webcamCanvas');
const webcamCtx = webcamCanvas.getContext('2d');
const trackerInfo = document.getElementById('trackerInfo');
const hintsEl = document.getElementById('shortcuts');
const importStatusEl = document.getElementById('importStatus');

const params = createParams();
const renderer = createRenderer(container);
const scene = createScene();
const camera = createCamera();

const sharedAmbient = new THREE.AmbientLight(0x8899aa, 2.8);
const sharedKeyLight = new THREE.DirectionalLight(0xffffff, 3.5);
sharedKeyLight.position.set(3, 6, 4);
sharedKeyLight.castShadow = true;
sharedKeyLight.shadow.mapSize.set(2048, 2048);
sharedKeyLight.shadow.camera.near = 0.1;
sharedKeyLight.shadow.camera.far = 50;
sharedKeyLight.shadow.camera.left = -10;
sharedKeyLight.shadow.camera.right = 10;
sharedKeyLight.shadow.camera.top = 10;
sharedKeyLight.shadow.camera.bottom = -10;
sharedKeyLight.shadow.bias = -0.00015;
sharedKeyLight.shadow.normalBias = 0.02;
const sharedFillLight = new THREE.DirectionalLight(0xaaccff, 1.0);
sharedFillLight.position.set(-2, 2, -2);

scene.add(sharedAmbient);
scene.add(sharedKeyLight);
scene.add(sharedFillLight);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.target.set(0, -0.5, -3);
controls.enabled = false;

const calibrationGroup = createCalibrationScene();
const mainGroup = createMainScene();
const importedGroup = createImportedGroup();

scene.add(calibrationGroup);
scene.add(mainGroup);
scene.add(importedGroup);

let meshObjects = getMeshObjects(mainGroup);

const tracker = new HeadTracker();

let smoothedEyeX = 0;
let smoothedEyeY = 0;
let smoothedIPD = 100;
let currentDepthMode = 'standard';
let showImportedOnly = false;
let hasImportedModel = false;
let hasGaussianModel = false;
let immersiveActive = false;
let cameraMode = 'tracking';
let lockedCamPos = new THREE.Vector3(0, 0, 8);
let lockedCamTarget = new THREE.Vector3(0, 0, 0);

let trackingConfidence = 0;
let prevRawEyeX = 0;
let prevRawEyeY = 0;
let lastFrameTime = performance.now();
let gaussianWasVisible = false;

const keys = { w: false, a: false, s: false, d: false, q: false, e: false, shift: false };

function applyDepthMode(mode) {
  currentDepthMode = mode;
  const config = getDepthModeConfig(mode);
  params.depthStrength = config.depthMult;

  if (mode === 'deep') {
    scene.fog = new THREE.Fog(0x1e2035, 1.5, 12);
  } else if (mode === 'window') {
    scene.fog = new THREE.Fog(0x1e2035, 2, 16);
  } else if (mode === 'anaglyph') {
    scene.fog = new THREE.Fog(0x1e2035, 2.5, 18);
  } else {
    scene.fog = new THREE.Fog(0x1e2035, 5, 25);
  }

  const depthStrengthSlider = document.getElementById('depthStrength');
  const depthStrengthVal = document.getElementById('depthStrengthVal');
  if (depthStrengthSlider) {
    depthStrengthSlider.value = config.depthMult;
    params.depthStrength = config.depthMult;
  }
  if (depthStrengthVal) {
    depthStrengthVal.textContent = config.depthMult.toFixed(1);
  }

  const anaglyphHint = document.getElementById('anaglyphHint');
  if (anaglyphHint) {
    anaglyphHint.style.display = mode === 'anaglyph' ? 'block' : 'none';
  }
}

function setCameraMode(mode) {
  cameraMode = mode;

  if (mode === 'free') {
    controls.enabled = true;
    controls.target.copy(lockedCamTarget);
    controls.update();
  } else if (mode === 'locked') {
    controls.enabled = false;
    lockedCamPos.copy(camera.position);
    lockedCamTarget.copy(controls.target);
  } else {
    controls.enabled = false;
    camera.position.set(0, 0, 8);
    camera.lookAt(0, 0, 0);
    lockedCamPos.set(0, 0, 8);
    lockedCamTarget.set(0, 0, 0);
  }

  updateCamButtons();
}

function updateCamButtons() {
  const btnMode = document.getElementById('btnCamMode');
  const btnLock = document.getElementById('btnCamLock');
  const btnReset = document.getElementById('btnCamReset');

  if (!btnMode) return;

  if (cameraMode === 'tracking') {
    btnMode.textContent = '追踪';
    btnMode.classList.remove('active');
    if (btnLock) btnLock.style.display = 'none';
    if (btnReset) btnReset.style.display = 'none';
  } else if (cameraMode === 'free') {
    btnMode.textContent = '自由';
    btnMode.classList.add('active');
    if (btnLock) { btnLock.style.display = ''; btnLock.textContent = '锁定'; }
    if (btnReset) btnReset.style.display = '';
  } else if (cameraMode === 'locked') {
    btnMode.textContent = '锁定';
    btnMode.classList.add('active');
    if (btnLock) { btnLock.style.display = ''; btnLock.textContent = '解锁'; }
    if (btnReset) btnReset.style.display = '';
  }

  const statusMsg = {
    tracking: '👁 头部追踪模式 — 摄像机跟随头部移动',
    free: '🎥 自由视角 — 拖拽旋转 | 滚轮缩放 | WASD移动 | 右键平移',
    locked: '🔒 视角锁定 — 头部追踪已锁定在当前角度',
  };
  showStatus(statusEl, statusMsg[cameraMode] || '', 'info');
}

function resetCamera() {
  setCameraMode('tracking');
}

setupUI(params, {
  onParamChange: () => {
    hintsEl.style.opacity = '0';
    setTimeout(() => { hintsEl.style.opacity = '1'; }, 3000);
  },

  onDepthModeChange(mode) {
    applyDepthMode(mode);
  },

  onDepthStrengthChange(strength) {
    params.depthStrength = strength;
    if (currentDepthMode === 'standard' && Math.abs(strength - 1.0) > 0.05) {
      currentDepthMode = 'custom';
    }
  },

  onImmersiveToggle() {
    immersiveActive = !immersiveActive;
    document.body.classList.toggle('immersive', immersiveActive);
    const btn = document.getElementById('btnImmersive');
    if (btn) btn.classList.toggle('active', immersiveActive);
  },

  onToggleScene() {
    if (!hasImportedModel) return;
    showImportedOnly = !showImportedOnly;
    updateSceneToggleUI();
  },

  async onRefreshCameras() {
    return await tracker.enumerateCameras();
  },

  onCameraListReady(cameras) {
    if (cameras.length === 0) {
      showStatus(statusEl, '未检测到摄像头设备', 'warn');
    } else {
      showStatus(statusEl, `检测到 ${cameras.length} 个摄像头`, 'success');
    }
  },

  async onSwitchCamera(deviceId) {
    try {
      await tracker.switchCamera(deviceId);
      showStatus(statusEl, '摄像头已切换', 'success');
    } catch (err) {
      showStatus(statusEl, `切换失败: ${err.message}`, 'error');
    }
  },

  async onImportFile(file) {
    if (!isSupported(file.name)) {
      setImportStatus(importStatusEl, `不支持的文件格式: ${file.name}`, 'error');
      return;
    }
    setImportStatus(importStatusEl, `加载中: ${file.name}...`, '');
    try {
      const result = await loadModel(file, (pct) => {
        setImportStatus(importStatusEl, `加载中: ${file.name} ${pct}%`, '');
      });

      const isGaussian = result.isGaussian;

      if (isGaussian) {
        clearImportedGroup(importedGroup);
        hasGaussianModel = true;
        const viewer = getActiveViewer();
        if (viewer) showGaussianViewer(viewer);
      } else {
        hasGaussianModel = false;
        clearImportedGroup(importedGroup);
        const oldViewer = getActiveViewer();
        if (oldViewer) {
          hideGaussianViewer(oldViewer);
          disposeGaussianViewer();
        }
        gaussianWasVisible = false;
        addImportedModel(importedGroup, result.model);
      }

      meshObjects.length = 0;
      meshObjects.push(...getMeshObjects(mainGroup));

      const modelType = isGaussian ? '高斯泼溅' : '3D模型';
      setImportStatus(importStatusEl, `${modelType}已导入: ${file.name}`, 'success');
      hasImportedModel = true;
      showImportedOnly = true;
      updateSceneToggleUI();
      updateViewPresetButtons();
    } catch (err) {
      setImportStatus(importStatusEl, `导入失败: ${err.message}`, 'error');
    }
  },

  onClearImport() {
    clearImportedGroup(importedGroup);
    const viewer = getActiveViewer();
    if (viewer) {
      hideGaussianViewer(viewer);
      disposeGaussianViewer();
    }
    hasGaussianModel = false;
    meshObjects.length = 0;
    meshObjects.push(...getMeshObjects(mainGroup));
    hasImportedModel = false;
    showImportedOnly = false;
    gaussianWasVisible = false;
    updateSceneToggleUI();
    updateViewPresetButtons();
    setImportStatus(importStatusEl, '', '');
  },
});

tracker.onReady(async (video) => {
  updatePermStatus(document.getElementById('cameraPermStatus'), tracker.permissionState);

  try {
    const cameras = await tracker.enumerateCameras();
    const camSelect = document.getElementById('cameraSelect');
    populateCameraSelect(camSelect, cameras);
  } catch (_) {}

  const processVisual = () => {
    const now = performance.now();
    const dt = Math.min((now - lastFrameTime) / 1000, 0.1);
    lastFrameTime = now;

    const raw = tracker.getSmoothed();

    const dx = raw.eyeX - prevRawEyeX;
    const dy = raw.eyeY - prevRawEyeY;
    const moveDist = Math.sqrt(dx * dx + dy * dy);

    if (tracker.faceDetected) {
      let effectiveX = raw.eyeX;
      let effectiveY = raw.eyeY;
      if (moveDist < params.deadZone) {
        effectiveX = prevRawEyeX;
        effectiveY = prevRawEyeY;
      }
      prevRawEyeX = effectiveX;
      prevRawEyeY = effectiveY;

      const baseLambda = params.trackingResponse * 0.5 + (1 - params.smoothPos) * 15;
      const alpha = Math.min(1 - Math.exp(-baseLambda * dt), 0.35);
      const targetX = smoothedEyeX + alpha * (effectiveX - smoothedEyeX);
      const targetY = smoothedEyeY + alpha * (effectiveY - smoothedEyeY);

      const maxStep = 0.025 * (params.trackingResponse / 5);
      const ddx = targetX - smoothedEyeX;
      const ddy = targetY - smoothedEyeY;
      smoothedEyeX += Math.sign(ddx) * Math.min(Math.abs(ddx), maxStep);
      smoothedEyeY += Math.sign(ddy) * Math.min(Math.abs(ddy), maxStep);

      const ipdLambda = 2 + (1 - params.smoothIPD) * 10;
      const ipdAlpha = Math.min(1 - Math.exp(-ipdLambda * dt), 0.25);
      smoothedIPD += ipdAlpha * (raw.ipd - smoothedIPD);

      const confSpeed = 2.5 * dt * 60;
      trackingConfidence = Math.min(1, trackingConfidence + confSpeed);
    } else {
      const confSpeed = 4.5 * dt * 60;
      trackingConfidence = Math.max(0, trackingConfidence - confSpeed);

      const decayLambda = 4;
      const decayAlpha = Math.min(1 - Math.exp(-decayLambda * dt), 1);
      smoothedEyeX -= decayAlpha * smoothedEyeX;
      smoothedEyeY -= decayAlpha * smoothedEyeY;
      smoothedIPD -= decayAlpha * 0.6 * (smoothedIPD - 100);

      if (Math.abs(smoothedEyeX) < 0.0001) smoothedEyeX = 0;
      if (Math.abs(smoothedEyeY) < 0.0001) smoothedEyeY = 0;

      prevRawEyeX = 0;
      prevRawEyeY = 0;
    }

    if (tracker.lastLandmarks) {
      drawWebcamOverlay(webcamCanvas, webcamCtx, video, tracker.lastLandmarks);
    }
    trackerInfo.innerHTML =
      `IPD: ${smoothedIPD.toFixed(1)}<br>` +
      `XY: (${smoothedEyeX.toFixed(3)}, ${smoothedEyeY.toFixed(3)})` +
      (tracker.faceDetected ? `<br>👁 ${tracker._eyeMode}` : '<br>⏻ 未检测');

    requestAnimationFrame(processVisual);
  };
  processVisual();
});

async function bootstrap() {
  showStatus(statusEl, '正在启动...', 'info');
  try {
    await tracker.init((msg) => showStatus(statusEl, msg, 'info'));
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) {
      overlay.style.opacity = '0';
      overlay.style.transition = 'opacity 0.4s';
      setTimeout(() => { overlay.style.display = 'none'; }, 400);
    }
    updatePermStatus(document.getElementById('cameraPermStatus'), tracker.permissionState);
    applyDepthMode('standard');
    showStatus(statusEl, '就绪 — H追踪 1-4景深 F全屏 R重置 I面板 O导入', 'success');
  } catch (err) {
    showStatus(statusEl, `启动失败: ${err.message}`, 'error');
    updatePermStatus(document.getElementById('cameraPermStatus'), tracker.permissionState, err.message);
  }
}

function updateSceneToggleUI() {
  const toggleBtn = document.getElementById('btnToggleScene');
  if (!toggleBtn) return;
  if (!hasImportedModel) {
    toggleBtn.style.display = 'none';
    return;
  }
  toggleBtn.style.display = '';
  toggleBtn.textContent = showImportedOnly ? '场景' : '导入';
  toggleBtn.classList.toggle('active', showImportedOnly);
}

function getEyeParams() {
  let eyeX = 0, eyeY = 0, viewDist = 8;
  if (params.headTrack && cameraMode !== 'free') {
    eyeX = smoothedEyeX * trackingConfidence;
    eyeY = smoothedEyeY * trackingConfidence;
    viewDist = 100 / Math.max(smoothedIPD, 1);
  }
  return { eyeX, eyeY, viewDist };
}

function rotateSceneObjects() {
  for (const mesh of meshObjects) {
    const geoType = mesh.geometry?.type;
    if (
      geoType === 'SphereGeometry' ||
      geoType === 'TorusGeometry' ||
      geoType === 'ConeGeometry'
    ) {
      mesh.rotation.y += 0.004;
      mesh.rotation.x += 0.002;
    } else if (geoType === 'BoxGeometry' || geoType === 'CylinderGeometry') {
      mesh.rotation.y += 0.005;
    }
  }
}

function renderStandard() {
  if (cameraMode === 'free') {
    renderer.clear();
    renderer.render(scene, camera);
    return;
  }

  const { eyeX, eyeY, viewDist } = getEyeParams();

  if (cameraMode === 'locked') {
    applyLockedProjection(eyeX, eyeY, viewDist);
  } else {
    computeOffAxisProjection(camera, eyeX, eyeY, viewDist, params);
  }

  renderer.clear();
  renderer.render(scene, camera);
}

function applyLockedProjection(eyeX, eyeY, viewDist) {
  const aspect = window.innerWidth / window.innerHeight;
  let left = -1;
  let right = 1;
  let bottom = -1;
  let top = 1;

  if (aspect > 1) {
    left = -aspect;
    right = aspect;
  } else {
    bottom = -1 / aspect;
    top = 1 / aspect;
  }

  const depthMult = params.depthStrength || 1;
  const offsetX = ((eyeX + params.offsetX) * params.scaleX) * depthMult * 0.3;
  const offsetY = (eyeY + params.offsetY) * params.scaleY * depthMult * 0.3;

  const dir = new THREE.Vector3();
  dir.subVectors(lockedCamTarget, lockedCamPos).normalize();
  const rightVec = new THREE.Vector3();
  rightVec.crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
  const upVec = new THREE.Vector3();
  upVec.crossVectors(rightVec, dir).normalize();

  const shiftX = rightVec.clone().multiplyScalar(offsetX);
  const shiftY = upVec.clone().multiplyScalar(-offsetY);
  const pos = lockedCamPos.clone().add(shiftX).add(shiftY);

  camera.position.copy(pos);
  const target = lockedCamTarget.clone().add(shiftX).add(shiftY);
  camera.lookAt(target);

  const near = 0.1;
  const dist = pos.distanceTo(target);
  const scale = near / Math.max(dist, 0.1);

  camera.projectionMatrix.makePerspective(
    (left + offsetX * 0.3) * scale,
    (right + offsetX * 0.3) * scale,
    (-bottom + offsetY * 0.3) * scale,
    (-top + offsetY * 0.3) * scale,
    near,
    100
  );
}

function renderAnaglyph() {
  if (cameraMode === 'free') {
    renderer.clear();
    renderer.render(scene, camera);
    return;
  }

  const { eyeX, eyeY, viewDist } = getEyeParams();
  const gl = renderer.getContext();
  const stereoOffset = 0.025;

  renderer.clear();

  gl.colorMask(true, false, false, true);
  if (cameraMode === 'locked') {
    applyLockedProjection(eyeX, eyeY, viewDist);
  } else {
    computeOffAxisProjection(camera, eyeX, eyeY, viewDist, params, -stereoOffset);
  }
  renderer.render(scene, camera);

  renderer.clearDepth();

  gl.colorMask(false, true, true, true);
  if (cameraMode === 'locked') {
    applyLockedProjection(eyeX + stereoOffset * 0.1, eyeY, viewDist);
  } else {
    computeOffAxisProjection(camera, eyeX, eyeY, viewDist, params, stereoOffset);
  }
  renderer.render(scene, camera);

  gl.colorMask(true, true, true, true);
}

function updateFreeCameraMovement() {
  if (cameraMode !== 'free') return;

  const baseSpeed = 0.35;
  const speed = keys.shift ? baseSpeed * 3.5 : baseSpeed;
  let moved = false;

  const forward = new THREE.Vector3();
  camera.getWorldDirection(forward);

  if (keys.w) {
    camera.position.addScaledVector(forward, speed);
    moved = true;
  }
  if (keys.s) {
    camera.position.addScaledVector(forward, -speed);
    moved = true;
  }

  const right = new THREE.Vector3();
  right.crossVectors(forward, camera.up).normalize();

  if (keys.d) {
    camera.position.addScaledVector(right, speed);
    moved = true;
  }
  if (keys.a) {
    camera.position.addScaledVector(right, -speed);
    moved = true;
  }
  if (keys.e) {
    camera.position.y += speed;
    moved = true;
  }
  if (keys.q) {
    camera.position.y -= speed;
    moved = true;
  }

  if (moved) {
    const target = camera.position.clone().addScaledVector(forward, 5);
    controls.target.copy(target);
  }
}

function animate() {
  requestAnimationFrame(animate);

  if (cameraMode === 'free') {
    updateFreeCameraMovement();
    controls.update();
  }

  calibrationGroup.visible = params.calibrationMode && cameraMode !== 'free';
  mainGroup.visible = !params.calibrationMode && !showImportedOnly;
  importedGroup.visible = !params.calibrationMode && showImportedOnly && !hasGaussianModel;

  const gaussianShouldShow = !params.calibrationMode && showImportedOnly && hasGaussianModel;
  const viewer = getActiveViewer();

  if (viewer) {
    if (gaussianShouldShow) {
      if (!gaussianWasVisible) {
        gaussianWasVisible = true;
        showGaussianViewer(viewer);
        updateViewPresetButtons();
      }
    } else {
      if (gaussianWasVisible) {
        gaussianWasVisible = false;
        hideGaussianViewer(viewer);
        updateViewPresetButtons();
      }
    }
  }

  if (hasGaussianModel && showImportedOnly) {
    return;
  }

  rotateSceneObjects();

  if (currentDepthMode === 'anaglyph') {
    renderAnaglyph();
  } else {
    renderStandard();
  }
}

document.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (key === 'shift') {
    keys.shift = true;
    return;
  }
  if (cameraMode === 'free' && ['w', 'a', 's', 'd', 'q', 'e'].includes(key)) {
    if (!e.ctrlKey && !e.metaKey && document.activeElement === document.body) {
      keys[key] = true;
      e.preventDefault();
    }
  }
});

document.addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase();
  if (key === 'shift') {
    keys.shift = false;
    return;
  }
  if (key in keys) {
    keys[key] = false;
  }
});

const btnCamMode = document.getElementById('btnCamMode');
if (btnCamMode) {
  btnCamMode.addEventListener('click', () => {
    if (cameraMode === 'tracking') {
      setCameraMode('free');
    } else {
      setCameraMode('tracking');
    }
  });
}

const btnCamLock = document.getElementById('btnCamLock');
if (btnCamLock) {
  btnCamLock.addEventListener('click', () => {
    if (cameraMode === 'free') {
      setCameraMode('locked');
    } else if (cameraMode === 'locked') {
      setCameraMode('free');
    }
  });
}

const btnCamReset = document.getElementById('btnCamReset');
if (btnCamReset) {
  btnCamReset.addEventListener('click', () => {
    resetCamera();
  });
}

function updateViewPresetButtons() {
  const group = document.getElementById('viewPresetGroup');
  if (!group) return;
  const hasGaussian = hasGaussianModel && showImportedOnly;
  group.style.display = hasGaussian ? '' : 'none';
}

document.querySelectorAll('.view-preset-btn[data-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const preset = btn.dataset.preset;
    const viewer = getActiveViewer();
    if (viewer && hasGaussianModel) {
      setGaussianCameraPreset(viewer, preset);
    }
  });
});

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  resizeGaussianViewer(getActiveViewer());
});

bootstrap();
animate();