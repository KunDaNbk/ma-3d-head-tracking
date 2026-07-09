export const DEFAULT_PARAMS = {
  headTrack: true,
  calibrationMode: false,
  offsetX: 0,
  offsetY: 0,
  scaleX: 1,
  scaleY: 1,
  scaleZ: 1,
  smoothPos: 0.94,
  smoothIPD: 0.94,
  depthStrength: 1.0,
  deadZone: 0.006,
  trackingResponse: 3,
};

const KEYS = {
  KEY_H: 'KeyH', KEY_C: 'KeyC', KEY_F: 'KeyF', KEY_R: 'KeyR',
  KEY_I: 'KeyI', KEY_O: 'KeyO', KEY_T: 'KeyT', KEY_M: 'KeyM',
  DIGIT_1: 'Digit1', DIGIT_2: 'Digit2', DIGIT_3: 'Digit3', DIGIT_4: 'Digit4',
  ESCAPE: 'Escape',
};

const DEPTH_MODE_KEYS = {
  Digit1: 'standard', Digit2: 'window', Digit3: 'deep', Digit4: 'anaglyph',
};

export function createParams() {
  return { ...DEFAULT_PARAMS };
}

export function setupUI(params, callbacks = {}) {
  const $ = (id) => document.getElementById(id);

  const shortcuts = document.getElementById('shortcuts');
  const depthQuick = document.querySelector('.depth-quick');

  if (shortcuts) {
    shortcuts.innerHTML = `<kbd>H</kbd>追踪 <kbd>1-4</kbd>景深 <kbd>F</kbd>全屏 <kbd>O</kbd>导入 <kbd>T</kbd>切换 <kbd>M</kbd>沉浸 <kbd>R</kbd>重置 <kbd>I</kbd>面板`;
  }

  const settingsPanel = $('settingsPanel');
  const btnSettings = $('btnSettings');
  const btnCloseSettings = $('btnCloseSettings');

  function openSettings() {
    settingsPanel?.classList.remove('closed');
  }
  function closeSettings() {
    settingsPanel?.classList.add('closed');
  }
  function toggleSettings() {
    settingsPanel?.classList.toggle('closed');
  }

  btnSettings?.addEventListener('click', toggleSettings);
  btnCloseSettings?.addEventListener('click', closeSettings);

  document.querySelectorAll('.sp-section-hd[data-section]').forEach((hd) => {
    hd.addEventListener('click', () => {
      const section = hd.parentElement;
      const arrow = hd.querySelector('.sp-arrow');
      section.classList.toggle('collapsed');
      if (arrow) arrow.textContent = section.classList.contains('collapsed') ? '▸' : '▾';
    });
  });

  function syncAllDepthButtons(mode) {
    document.querySelectorAll('.depth-mode-btn[data-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === mode);
    });
    document.querySelectorAll('.dq-btn[data-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === mode);
    });
  }

  document.querySelectorAll('.depth-mode-btn[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mode;
      syncAllDepthButtons(mode);
      callbacks.onDepthModeChange?.(mode);
    });
  });

  document.querySelectorAll('.dq-btn[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mode;
      syncAllDepthButtons(mode);
      callbacks.onDepthModeChange?.(mode);
    });
  });

  const headTrack = $('headTrack');
  const calibrationMode = $('calibrationMode');

  headTrack?.addEventListener('change', () => {
    params.headTrack = headTrack.checked;
    callbacks.onParamChange?.();
  });

  calibrationMode?.addEventListener('change', () => {
    params.calibrationMode = calibrationMode.checked;
    callbacks.onParamChange?.();
  });

  bindSlider('offsetX', 'offsetX', 'offsetXVal', params);
  bindSlider('offsetY', 'offsetY', 'offsetYVal', params);
  bindSlider('scaleX', 'scaleX', 'scaleXVal', params);
  bindSlider('scaleY', 'scaleY', 'scaleYVal', params);
  bindSlider('scaleZ', 'scaleZ', 'scaleZVal', params);
  bindSlider('smoothPos', 'smoothPos', 'smoothPosVal', params);
  bindSlider('smoothIPD', 'smoothIPD', 'smoothIPDVal', params);
  bindSlider('deadZone', 'deadZone', 'deadZoneVal', params, (v) => {
    params.deadZone = v;
  });
  bindSlider('trackingResponse', 'trackingResponse', 'trackingResponseVal', params, (v) => {
    params.trackingResponse = v;
  });
  bindSlider('depthStrength', 'depthStrength', 'depthStrengthVal', params, (v) => {
    params.depthStrength = v;
    callbacks.onDepthStrengthChange?.(v);
  });

  const permBtn = $('btnRequestPermission');
  const permStatus = $('cameraPermStatus');
  const camSelect = $('cameraSelect');
  const refreshCamBtn = $('btnRefreshCameras');

  permBtn?.addEventListener('click', async () => {
    permBtn.disabled = true;
    permBtn.textContent = '请求中...';
    try {
      await callbacks.onRequestPermission?.();
      updatePermStatus(permStatus, 'granted');
    } catch (err) {
      updatePermStatus(permStatus, 'denied', err.message);
    } finally {
      permBtn.disabled = false;
      permBtn.textContent = '申请权限';
    }
  });

  refreshCamBtn?.addEventListener('click', async () => {
    if (!callbacks.onRefreshCameras) return;
    const cameras = await callbacks.onRefreshCameras();
    populateCameraSelect(camSelect, cameras);
    callbacks.onCameraListReady?.(cameras);
  });

  camSelect?.addEventListener('change', () => {
    const deviceId = camSelect.value;
    if (deviceId) callbacks.onSwitchCamera?.(deviceId);
  });

  const importBtn = $('btnImportModel');
  const importBtnTop = $('btnImportModelTop');
  const fileInput = $('fileInput');
  const clearImportBtn = $('btnClearImport');
  const importStatus = $('importStatus');
  const dropZone = $('dropZone');

  function triggerImport() { fileInput?.click(); }

  importBtn?.addEventListener('click', triggerImport);
  importBtnTop?.addEventListener('click', triggerImport);

  fileInput?.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
      callbacks.onImportFile?.(file);
      fileInput.value = '';
    }
  });

  clearImportBtn?.addEventListener('click', () => {
    callbacks.onClearImport?.();
    setImportStatus(importStatus, '', '');
  });

  dropZone?.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('dragover');
  });
  dropZone?.addEventListener('dragleave', () => {
    dropZone.classList.remove('dragover');
  });
  dropZone?.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    const file = e.dataTransfer.files[0];
    if (file) callbacks.onImportFile?.(file);
  });

  const fullscreenBtn = $('btnFullscreenTop');
  fullscreenBtn?.addEventListener('click', () => {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      document.body.requestFullscreen();
    }
  });

  const toggleSceneBtn = $('btnToggleScene');
  toggleSceneBtn?.addEventListener('click', () => {
    callbacks.onToggleScene?.();
  });

  const immersiveBtn = $('btnImmersive');
  immersiveBtn?.addEventListener('click', () => {
    callbacks.onImmersiveToggle?.();
  });

  const immersiveBack = $('btnImmersiveBack');
  immersiveBack?.addEventListener('click', () => {
    callbacks.onImmersiveToggle?.();
  });

  const resetBtn = $('btnResetAll');
  resetBtn?.addEventListener('click', () => {
    resetParams(params);
    callbacks.onParamChange?.();
  });

  document.addEventListener('keydown', (e) => {
    if (
      e.target.tagName === 'INPUT' &&
      e.target.type !== 'checkbox' &&
      e.target.type !== 'file' &&
      e.target.type !== 'range'
    ) return;

    switch (e.code) {
      case KEYS.KEY_H:
        params.headTrack = !params.headTrack;
        if (headTrack) headTrack.checked = params.headTrack;
        callbacks.onParamChange?.();
        break;
      case KEYS.KEY_C:
        params.calibrationMode = !params.calibrationMode;
        if (calibrationMode) calibrationMode.checked = params.calibrationMode;
        callbacks.onParamChange?.();
        break;
      case KEYS.KEY_F:
        if (document.fullscreenElement) {
          document.exitFullscreen();
        } else {
          document.body.requestFullscreen();
        }
        break;
      case KEYS.KEY_R:
        resetParams(params);
        callbacks.onParamChange?.();
        break;
      case KEYS.KEY_I:
        toggleSettings();
        break;
      case KEYS.KEY_O:
        triggerImport();
        break;
      case KEYS.KEY_T:
        callbacks.onToggleScene?.();
        break;
      case KEYS.KEY_M:
        callbacks.onImmersiveToggle?.();
        break;
      case KEYS.ESCAPE:
        closeSettings();
        break;
      case KEYS.DIGIT_1: case KEYS.DIGIT_2:
      case KEYS.DIGIT_3: case KEYS.DIGIT_4:
        const mode = DEPTH_MODE_KEYS[e.code];
        if (mode) {
          syncAllDepthButtons(mode);
          callbacks.onDepthModeChange?.(mode);
        }
        break;
    }
  });
}

function bindSlider(id, key, valId, params, onChange) {
  const slider = document.getElementById(id);
  if (!slider) return;
  slider.addEventListener('input', () => {
    const val = parseFloat(slider.value);
    params[key] = val;
    const valEl = document.getElementById(valId);
    if (valEl) valEl.textContent = (key === 'deadZone' || key === 'trackingResponse') ? (key === 'trackingResponse' ? val.toFixed(1) : val.toFixed(3)) : val.toFixed(2);
    onChange?.(val);
  });
}

function resetParams(params) {
  Object.assign(params, DEFAULT_PARAMS);
  const defaults = DEFAULT_PARAMS;
  const mappings = {
    offsetX: 'offsetXVal', offsetY: 'offsetYVal',
    scaleX: 'scaleXVal', scaleY: 'scaleYVal', scaleZ: 'scaleZVal',
    smoothPos: 'smoothPosVal', smoothIPD: 'smoothIPDVal',
    depthStrength: 'depthStrengthVal',
    deadZone: 'deadZoneVal',
    trackingResponse: 'trackingResponseVal',
  };
  for (const [key, valId] of Object.entries(mappings)) {
    const slider = document.getElementById(key);
    const valEl = document.getElementById(valId);
    if (slider) slider.value = defaults[key];
    if (valEl) {
      if (key === 'deadZone') {
        valEl.textContent = defaults[key].toFixed(3);
      } else if (key === 'trackingResponse') {
        valEl.textContent = defaults[key].toFixed(1);
      } else {
        valEl.textContent = defaults[key].toFixed(2);
      }
    }
  }
  const headTrack = document.getElementById('headTrack');
  const calibrationMode = document.getElementById('calibrationMode');
  if (headTrack) headTrack.checked = defaults.headTrack;
  if (calibrationMode) calibrationMode.checked = defaults.calibrationMode;

  const dqBtns = document.querySelectorAll('.dq-btn[data-mode]');
  const dmBtns = document.querySelectorAll('.depth-mode-btn[data-mode]');
  dqBtns.forEach((b) => b.classList.toggle('active', b.dataset.mode === 'standard'));
  dmBtns.forEach((b) => b.classList.toggle('active', b.dataset.mode === 'standard'));
}

export function populateCameraSelect(selectEl, cameras) {
  if (!selectEl) return;
  selectEl.innerHTML = '<option value="">默认摄像头</option>';
  for (const cam of cameras) {
    const opt = document.createElement('option');
    opt.value = cam.deviceId;
    opt.textContent = cam.label;
    selectEl.appendChild(opt);
  }
}

export function updatePermStatus(el, state, msg = '') {
  if (!el) return;
  const colors = { granted: '#3fb950', denied: '#f85149', prompt: '#d29922' };
  const labels = { granted: '已授权', denied: msg || '已拒绝', prompt: '未请求' };
  el.style.backgroundColor = colors[state] || colors.prompt;

  const style = document.createElement('style');
  style.textContent = `.perm-dot::after { content: '${labels[state] || labels.prompt}'; }`;
  const old = document.querySelector('style[data-perm]');
  if (old) old.remove();
  style.setAttribute('data-perm', '');
  document.head.appendChild(style);
}

export function setImportStatus(el, text, type = '') {
  if (!el) return;
  const colors = { error: '#f85149', success: '#3fb950' };
  el.textContent = text;
  el.style.color = colors[type] || 'var(--text-dim)';
}

export function drawWebcamOverlay(canvas, ctx, video, landmarks) {
  const w = canvas.width;
  const h = canvas.height;

  ctx.save();
  ctx.setTransform(-1, 0, 0, 1, w, 0);
  ctx.drawImage(video, 0, 0, w, h);
  ctx.restore();

  if (!landmarks) return;

  const leftIris = landmarks[468];
  const rightIris = landmarks[473];
  const leftValid = leftIris && !(leftIris.x === 0 && leftIris.y === 0);
  const rightValid = rightIris && !(rightIris.x === 0 && rightIris.y === 0);

  if (leftValid) {
    const lx = w - leftIris.x * w;
    const ly = leftIris.y * h;
    ctx.strokeStyle = leftValid && rightValid ? '#58a6ff' : '#f0883e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(lx, ly, 8, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (rightValid) {
    const rx = w - rightIris.x * w;
    const ry = rightIris.y * h;
    ctx.strokeStyle = leftValid && rightValid ? '#58a6ff' : '#f0883e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(rx, ry, 8, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (leftValid || rightValid) {
    let cx, cy;
    if (leftValid && rightValid) {
      cx = w - ((leftIris.x + rightIris.x) / 2) * w;
      cy = ((leftIris.y + rightIris.y) / 2) * h;
    } else if (leftValid) {
      cx = w - leftIris.x * w;
      cy = leftIris.y * h;
    } else {
      cx = w - rightIris.x * w;
      cy = rightIris.y * h;
    }

    ctx.fillStyle = '#f85149';
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
}

export function showStatus(element, text, type = 'info') {
  if (!element) return;
  const colors = { info: '#8b949e', warn: '#d29922', error: '#f85149', success: '#3fb950' };
  element.textContent = text;
  element.style.color = colors[type] || colors.info;
}