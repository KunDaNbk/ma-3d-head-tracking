import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';
import { createGaussianViewer, loadGaussianFile, disposeGaussianViewer, getActiveViewer } from './gaussian-viewer.js';

const GAUSSIAN_EXTENSIONS = ['.splat', '.ksplat', '.spz'];

const SUPPORTED_EXTENSIONS = [
  '.glb', '.gltf', '.obj', '.fbx', '.stl', '.ply',
  ...GAUSSIAN_EXTENSIONS,
];

export function isSupported(filename) {
  const lower = filename.toLowerCase();
  return SUPPORTED_EXTENSIONS.some(ext => lower.endsWith(ext));
}

export function isGaussianFormat(filename) {
  const lower = filename.toLowerCase();
  return GAUSSIAN_EXTENSIONS.some(ext => lower.endsWith(ext));
}

function getExtension(filename) {
  const idx = filename.lastIndexOf('.');
  if (idx === -1) return '';
  return filename.substring(idx).toLowerCase();
}

function centerAndScale(object3D) {
  const box = new THREE.Box3().setFromObject(object3D);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  const maxDim = Math.max(size.x, size.y, size.z);
  if (maxDim > 10 || maxDim < 1) {
    const targetScale = 3 / Math.max(maxDim, 0.001);
    object3D.scale.setScalar(targetScale);
  }

  object3D.position.x -= center.x * (object3D.scale.x || 1);
  object3D.position.y -= center.y * (object3D.scale.y || 1);
  object3D.position.z -= center.z * (object3D.scale.z || 1);
}

function loadSTL(url) {
  return new Promise((resolve, reject) => {
    const loader = new STLLoader();
    loader.load(
      url,
      (geometry) => {
        const material = new THREE.MeshStandardMaterial({
          color: 0xcccccc,
          roughness: 0.5,
          metalness: 0.1,
        });
        const mesh = new THREE.Mesh(geometry, material);
        centerAndScale(mesh);
        const group = new THREE.Group();
        group.add(mesh);
        resolve(group);
      },
      undefined,
      reject,
    );
  });
}

function loadGLTF(url) {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.load(
      url,
      (gltf) => {
        const scene = gltf.scene || gltf.scenes?.[0];
        centerAndScale(scene);
        resolve(scene);
      },
      undefined,
      reject,
    );
  });
}

function loadOBJ(url) {
  return new Promise((resolve, reject) => {
    const loader = new OBJLoader();
    loader.load(
      url,
      (object) => {
        centerAndScale(object);
        resolve(object);
      },
      undefined,
      reject,
    );
  });
}

function loadFBX(url) {
  return new Promise((resolve, reject) => {
    const loader = new FBXLoader();
    loader.load(
      url,
      (object) => {
        centerAndScale(object);
        resolve(object);
      },
      undefined,
      reject,
    );
  });
}

async function detectPlyType(file) {
  const headerBlob = file.slice(0, 8192);
  const headerText = await headerBlob.text();
  const hasFdc0 = /\bf_dc_[0-2]\b/.test(headerText);
  const hasOpacity = /\bopacity\b/.test(headerText);
  return hasFdc0 && hasOpacity;
}

function loadPLY(url) {
  return new Promise((resolve, reject) => {
    const loader = new PLYLoader();
    loader.load(
      url,
      (geometry) => {
        geometry.computeVertexNormals();
        geometry.normalizeNormals();
        const hasColors = geometry.hasAttribute('color');
        const material = new THREE.MeshStandardMaterial({
          color: hasColors ? 0xffffff : 0xcccccc,
          roughness: 0.45,
          metalness: 0.05,
          vertexColors: hasColors,
          flatShading: false,
        });
        const mesh = new THREE.Mesh(geometry, material);
        centerAndScale(mesh);
        const group = new THREE.Group();
        group.add(mesh);
        resolve(group);
      },
      undefined,
      reject,
    );
  });
}

async function loadStandardModel(file, onProgress) {
  const url = URL.createObjectURL(file);
  const ext = getExtension(file.name);

  try {
    let model;
    switch (ext) {
      case '.glb':
      case '.gltf':
        model = await loadGLTF(url);
        break;
      case '.obj':
        model = await loadOBJ(url);
        break;
      case '.fbx':
        model = await loadFBX(url);
        break;
      case '.stl':
        model = await loadSTL(url);
        break;
      case '.ply':
        model = await loadPLY(url);
        break;
      default:
        throw new Error(`不支持的格式: ${ext}`);
    }

    model.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        if (child.material && !child.material.color) {
          child.material.color = new THREE.Color(0xcccccc);
        }
        if (child.material && child.material.roughness === undefined) {
          child.material.roughness = 0.5;
          child.material.metalness = 0.1;
        }
      }
    });

    return { model, isGaussian: false };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function loadGaussian(file, onProgress) {
  const container = document.getElementById('threeContainer');
  const viewer = createGaussianViewer(container);
  await loadGaussianFile(viewer, file, onProgress);
  return { model: viewer, isGaussian: true };
}

export async function loadModel(file, onProgress) {
  const ext = getExtension(file.name);

  if (ext === '.ply') {
    const isGaussianPly = await detectPlyType(file);
    if (isGaussianPly) {
      return await loadGaussian(file, onProgress);
    }
    return await loadStandardModel(file, onProgress);
  }

  if (isGaussianFormat(file.name)) {
    return await loadGaussian(file, onProgress);
  }
  return await loadStandardModel(file, onProgress);
}

export { disposeGaussianViewer, getActiveViewer };