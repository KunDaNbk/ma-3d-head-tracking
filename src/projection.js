import * as THREE from 'three';

export function computeOffAxisProjection(camera, eyeX, eyeY, viewDist, params, stereoOffset = 0) {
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
  const offsetX = ((eyeX + params.offsetX) * params.scaleX + stereoOffset) * depthMult;
  const offsetY = (eyeY + params.offsetY) * params.scaleY * depthMult;
  const dist = viewDist * params.scaleZ;

  camera.position.set(-offsetX, -offsetY, dist);
  camera.lookAt(-offsetX, -offsetY, 0);

  const near = 0.1;
  const scale = near / dist;

  camera.projectionMatrix.makePerspective(
    (left + offsetX) * scale,
    (right + offsetX) * scale,
    (-bottom + offsetY) * scale,
    (-top + offsetY) * scale,
    near,
    100
  );

  return { offsetX, offsetY, dist };
}

export const DEPTH_MODES = {
  standard: { label: '标准透视', depthMult: 1.0, stereo: false, desc: '常规头部追踪透视' },
  window: { label: '景深模式', depthMult: 2.0, stereo: false, desc: '增强景深，空间层次分明' },
  deep: { label: '立体突出', depthMult: 3.0, stereo: false, desc: '强立体感，物体呼之欲出' },
  anaglyph: { label: '红蓝立体', depthMult: 2.0, stereo: true, desc: '需红蓝3D眼镜观看' },
};

export function getDepthModeConfig(mode) {
  return DEPTH_MODES[mode] || DEPTH_MODES.standard;
}