const IRIS_LEFT = 468;
const IRIS_RIGHT = 473;
const IRIS_BOUNDARY_MARGIN = 0.03;
const DEFAULT_IPD = 100;

function dist2d(a, b) {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

function isIrisValid(iris) {
  if (!iris) return false;
  if (iris.x === 0 && iris.y === 0) return false;
  if (iris.x < IRIS_BOUNDARY_MARGIN || iris.x > 1 - IRIS_BOUNDARY_MARGIN) return false;
  if (iris.y < IRIS_BOUNDARY_MARGIN || iris.y > 1 - IRIS_BOUNDARY_MARGIN) return false;
  return true;
}

export class HeadTracker {
  constructor() {
    this.ipd = DEFAULT_IPD;
    this.centralPupil = [0, 0];
    this.faceDetected = false;
    this.ready = false;
    this.permissionState = 'prompt';
    this._onReady = null;
    this._video = null;
    this._faceMesh = null;
    this._onStatus = null;
    this._stream = null;
    this._selectedDeviceId = null;
    this._lastValidIPD = DEFAULT_IPD;
    this._eyeMode = 'none';
  }

  async init(onStatus, deviceId = null) {
    this._onStatus = onStatus;
    this._selectedDeviceId = deviceId;
    try {
      await this._checkPermission();
      this._onStatus?.('正在初始化摄像头...');
      this._video = await this._setupCamera(deviceId);
      this._onStatus?.('正在加载人脸模型...');
      this._faceMesh = await this._setupFaceMesh();
      this.ready = true;
      this._onStatus?.('就绪');
      this._onReady?.(this._video);
      this._processLoop();
    } catch (err) {
      this._onStatus?.(`初始化失败: ${err.message}`);
      throw err;
    }
  }

  onReady(cb) {
    this._onReady = cb;
    if (this.ready && this._video) cb(this._video);
  }

  async requestPermission() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: 'user' },
      });
      stream.getTracks().forEach((t) => t.stop());
      this.permissionState = 'granted';
      return true;
    } catch (err) {
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        this.permissionState = 'denied';
      }
      throw err;
    }
  }

  async enumerateCameras() {
    await this._ensurePermissionForEnumeration();
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'videoinput')
      .map((d) => ({ deviceId: d.deviceId, label: d.label || `摄像头 ${d.deviceId.slice(0, 8)}` }));
  }

  async switchCamera(deviceId) {
    if (!this._stream) return;
    this._selectedDeviceId = deviceId;
    this._stream.getTracks().forEach((t) => t.stop());
    this._stream = await navigator.mediaDevices.getUserMedia({
      video: { width: 640, height: 480, deviceId: { exact: deviceId } },
    });
    this._video.srcObject = this._stream;
    await this._video.play();
  }

  async _ensurePermissionForEnumeration() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach((t) => t.stop());
    } catch (_) {}
  }

  async _checkPermission() {
    if (navigator.permissions) {
      try {
        const status = await navigator.permissions.query({ name: 'camera' });
        this.permissionState = status.state;
        status.onchange = () => {
          this.permissionState = status.state;
        };
      } catch (_) {}
    }
  }

  async _setupCamera(deviceId) {
    const constraints = {
      video: { width: 640, height: 480 },
    };
    if (deviceId) {
      constraints.video.deviceId = { exact: deviceId };
    } else {
      constraints.video.facingMode = 'user';
    }

    this._stream = await navigator.mediaDevices.getUserMedia(constraints);
    const video = document.createElement('video');
    video.setAttribute('playsinline', '');
    video.srcObject = this._stream;
    await video.play();
    return video;
  }

  async _setupFaceMesh() {
    return new Promise((resolve) => {
      const fm = new FaceMesh({
        locateFile: (file) => `/mediapipe/${file}`,
      });
      fm.setOptions({
        maxNumFaces: 1,
        refineLandmarks: true,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      fm.onResults((results) => this._onResults(results));
      resolve(fm);
    });
  }

  _onResults(results) {
    if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
      const lm = results.multiFaceLandmarks[0];
      this.lastLandmarks = lm;

      const leftIris = lm[IRIS_LEFT];
      const rightIris = lm[IRIS_RIGHT];
      const leftValid = isIrisValid(leftIris);
      const rightValid = isIrisValid(rightIris);

      if (!leftValid && !rightValid) {
        this._enterLost();
        return;
      }

      this.faceDetected = true;

      if (leftValid && rightValid) {
        const rawIPD = dist2d(leftIris, rightIris) * 100;
        this.ipd = rawIPD;
        this._lastValidIPD = rawIPD;
        this._eyeMode = 'both';

        const rawX = ((leftIris.x + rightIris.x) / 2) * 2 - 1;
        const rawY = ((leftIris.y + rightIris.y) / 2) * 2 - 1;
        this.centralPupil[0] = rawX;
        this.centralPupil[1] = rawY;
      } else {
        this._eyeMode = leftValid ? 'left' : 'right';
        const iris = leftValid ? leftIris : rightIris;

        this.ipd = this._lastValidIPD;

        const rawX = iris.x * 2 - 1;
        const rawY = iris.y * 2 - 1;
        this.centralPupil[0] = rawX;
        this.centralPupil[1] = rawY;
      }
    } else {
      this._enterLost();
    }
  }

  _enterLost() {
    this.faceDetected = false;
    this._eyeMode = 'none';
    if (this.lastLandmarks) {
      this.lastLandmarks = null;
    }
  }

  async _processLoop() {
    if (this._video && this._video.readyState >= 2 && this._faceMesh) {
      await this._faceMesh.send({ image: this._video });
    }
    requestAnimationFrame(() => this._processLoop());
  }

  getVideo() {
    return this._video;
  }

  getSmoothed(smoothPos, smoothIPD) {
    return {
      eyeX: this.centralPupil[0],
      eyeY: this.centralPupil[1],
      ipd: this.ipd,
      faceDetected: this.faceDetected,
    };
  }
}