import * as GaussianSplats3D from '@mkkellogg/gaussian-splats-3d';

export const GAUSSIAN_EXTENSIONS = ['.ply', '.splat', '.ksplat', '.spz'];

const EXT_TO_FORMAT = {
  '.ply': GaussianSplats3D.SceneFormat.Ply,
  '.splat': GaussianSplats3D.SceneFormat.Splat,
  '.ksplat': GaussianSplats3D.SceneFormat.KSplat,
  '.spz': GaussianSplats3D.SceneFormat.Spz,
};

let activeViewer = null;
let storedRenderer = null;
let storedCamera = null;

export function setRenderContext(renderer, camera) {
  storedRenderer = renderer;
  storedCamera = camera;
}

export function createGaussianViewer() {
  const viewer = new GaussianSplats3D.DropInViewer({
    renderer: storedRenderer,
    camera: storedCamera,
    gpuAcceleratedSort: true,
    sharedMemoryForWorkers: true,
    integerBasedSort: true,
    halfPrecisionCovariancesOnGPU: true,
    sphericalHarmonicsDegree: 0,
    renderMode: GaussianSplats3D.RenderMode.Always,
    sceneRevealMode: GaussianSplats3D.SceneRevealMode.Instant,
    logLevel: GaussianSplats3D.LogLevel.None,
    dynamicScene: false,
    showLoadingUI: false,
  });

  return viewer;
}

export async function loadGaussianScene(viewer, path, fileExtension, onProgress) {
  const format = EXT_TO_FORMAT[fileExtension];

  await viewer.addSplatScene(path, {
    format,
    splatAlphaRemovalThreshold: 5,
    showLoadingUI: false,
    onProgress: (percent) => {
      if (onProgress) onProgress(Math.round(percent));
    },
  });

  activeViewer = viewer;
}

export function updateGaussianViewer(viewer, dt) {
  if (viewer && viewer.update) {
    viewer.update(dt);
  }
}

export function disposeGaussianViewer(viewer) {
  if (!viewer) return;

  viewer.dispose();
  if (activeViewer === viewer) {
    activeViewer = null;
  }
}

export function getActiveViewer() {
  return activeViewer;
}

export function clearActiveViewer() {
  activeViewer = null;
}