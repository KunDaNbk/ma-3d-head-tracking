import { WebGLRenderer, Scene, Camera, PLYLoader, SplatvLoader, Vector3 } from 'gsplat';
import { OrbitControls } from 'gsplat';

let activeViewer = null;
let gaussianDPR = 1;

function startRenderLoop(viewer) {
  let running = true;

  function tick() {
    if (!running) return;
    viewer.controls.update();
    viewer.renderer.render(viewer.scene, viewer.camera);
    requestAnimationFrame(tick);
  }

  tick();

  return () => { running = false; };
}

export function createGaussianViewer(container) {
  if (activeViewer) {
    disposeGaussianViewer();
  }

  gaussianDPR = Math.min(window.devicePixelRatio, 2);

  const canvas = document.createElement('canvas');
  canvas.id = 'gaussianCanvas';
  canvas.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;display:none;z-index:2;';
  container.appendChild(canvas);

  const w = container.clientWidth * gaussianDPR;
  const h = container.clientHeight * gaussianDPR;

  const renderer = new WebGLRenderer(canvas);
  renderer.setSize(w, h);

  const scene = new Scene();
  const camera = new Camera();

  camera.position = new Vector3(0, 0.5, 3);

  const controls = new OrbitControls(camera, canvas, 0, 0, 3);
  controls.minZoom = 0.1;
  controls.maxZoom = 50;
  controls.orbitSpeed = 1.0;
  controls.panSpeed = 1.0;
  controls.zoomSpeed = 1.5;
  controls.dampening = 0.08;

  const stopLoop = startRenderLoop({ renderer, scene, camera, controls });

  activeViewer = {
    canvas,
    renderer,
    scene,
    camera,
    controls,
    _stopLoop: stopLoop,
    _active: true,
  };

  return activeViewer;
}

async function readFileHeader(file, bytes) {
  const blob = file.slice(0, bytes);
  const buffer = await blob.arrayBuffer();
  return new Uint8Array(buffer);
}

function hasPlyHeader(header) {
  if (header.length < 3) return false;
  return header[0] === 0x70 && header[1] === 0x6c && header[2] === 0x79;
}

function isGzipCompressed(header) {
  if (header.length < 2) return false;
  return header[0] === 0x1f && header[1] === 0x8b;
}

async function decompressGzip(file) {
  const ds = new DecompressionStream('gzip');
  const decompressedStream = file.stream().pipeThrough(ds);
  return await new Response(decompressedStream).arrayBuffer();
}

async function loadPly(viewer, file, onProgress) {
  await PLYLoader.LoadFromFileAsync(file, viewer.scene, (pct) => {
    if (onProgress) onProgress(Math.round(pct * 100));
  });
}

async function loadSplat(viewer, file, onProgress) {
  await SplatvLoader.LoadFromFileAsync(file, viewer.scene, viewer.camera, (pct) => {
    if (onProgress) onProgress(Math.round(pct * 100));
  });
}

async function loadKSplat(viewer, file, onProgress) {
  if (onProgress) onProgress(10);
  const decompressed = await decompressGzip(file);
  if (onProgress) onProgress(50);

  const decompressedFile = new File([decompressed], file.name.replace(/\.ksplat$/i, '.ply'), {
    type: 'application/octet-stream',
  });

  await PLYLoader.LoadFromFileAsync(decompressedFile, viewer.scene, (pct) => {
    if (onProgress) onProgress(50 + Math.round(pct * 0.5));
  });
}

export async function loadGaussianFile(viewer, file, onProgress) {
  if (!viewer) throw new Error('No gaussian viewer created');

  viewer.scene.reset();

  const ext = file.name.toLowerCase().split('.').pop();
  const header = await readFileHeader(file, 4);

  try {
    if (ext === 'ply' || hasPlyHeader(header)) {
      await loadPly(viewer, file, onProgress);
    } else if (ext === 'splat') {
      await loadSplat(viewer, file, onProgress);
    } else if (ext === 'ksplat' || (ext !== 'spz' && isGzipCompressed(header))) {
      await loadKSplat(viewer, file, onProgress);
    } else if (ext === 'spz') {
      throw new Error('SPZ 格式暂不支持（需要 SPZ v3 解码器）。请使用 SuperSplat 等工具将 .spz 转换为 .ply 或 .splat 格式后再导入。');
    } else {
      await loadPly(viewer, file, onProgress);
    }
  } catch (err) {
    viewer.scene.reset();
    throw new Error(`高斯文件加载失败: ${err.message || '格式不兼容'}`);
  }

  viewer.camera.position = new Vector3(0, 0.5, 3);
  viewer.controls.setCameraTarget(new Vector3(0, 0, 0));
}

export function showGaussianViewer(viewer) {
  if (!viewer) return;
  const container = viewer.canvas.parentElement;
  if (container) {
    const dpr = Math.min(window.devicePixelRatio, 2);
    viewer.renderer.setSize(container.clientWidth * dpr, container.clientHeight * dpr);
  }
  viewer.canvas.style.display = '';
  if (!viewer._active) {
    viewer._stopLoop = startRenderLoop(viewer);
    viewer._active = true;
  }
}

export function hideGaussianViewer(viewer) {
  if (!viewer) return;
  if (viewer._active) {
    viewer._stopLoop();
    viewer._active = false;
  }
  viewer.canvas.style.display = 'none';
}

export function resizeGaussianViewer(viewer) {
  if (!viewer) return;
  const container = viewer.canvas.parentElement;
  if (container) {
    const dpr = Math.min(window.devicePixelRatio, 2);
    viewer.renderer.setSize(container.clientWidth * dpr, container.clientHeight * dpr);
  }
}

export function disposeGaussianViewer() {
  if (!activeViewer) return;
  if (activeViewer._active) {
    activeViewer._stopLoop();
  }
  activeViewer.renderer.dispose();
  if (activeViewer.canvas.parentNode) {
    activeViewer.canvas.parentNode.removeChild(activeViewer.canvas);
  }
  activeViewer = null;
}

export function getActiveViewer() {
  return activeViewer;
}

export function setGaussianCameraPreset(viewer, preset) {
  if (!viewer) return;

  const dist = 4;
  const target = new Vector3(0, 0, 0);
  let pos;

  switch (preset) {
    case 'front':  pos = new Vector3(0, 0, dist); break;
    case 'back':   pos = new Vector3(0, 0, -dist); break;
    case 'left':   pos = new Vector3(-dist, 0, 0); break;
    case 'right':  pos = new Vector3(dist, 0, 0); break;
    case 'top':    pos = new Vector3(0, dist, 0); break;
    case 'bottom': pos = new Vector3(0, -dist, 0); break;
    case 'reset':
    default:       pos = new Vector3(0, 0.5, dist); break;
  }

  viewer.camera.position = pos;
  viewer.controls.setCameraTarget(target);
}