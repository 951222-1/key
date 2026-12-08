import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

const BASE = import.meta.env.BASE_URL || '/';
const MODEL_URL = new URL(`${BASE}models/hand_landmarker.task`, window.location.href).href;
const LOCAL_WASM_URL = new URL(`${BASE}wasm`, window.location.href).href;
const CDN_WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm';

export class HandTracker {
  constructor() {
    this.landmarker = null;
    this.stream = null;
    this.lastVideoTime = -1;
    this.isReady = false;
  }

  async init() {
    if (this.landmarker) return;
    let vision;
    try {
      vision = await FilesetResolver.forVisionTasks(LOCAL_WASM_URL);
    } catch {
      vision = await FilesetResolver.forVisionTasks(CDN_WASM_URL);
    }

    try {
      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.45,
        minHandPresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      });
    } catch {
      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.45,
        minHandPresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      });
    }
    this.isReady = true;
  }

  async startCamera(videoEl) {
    if (!this.landmarker) await this.init();
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: 'user',
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    });
    videoEl.srcObject = this.stream;
    await videoEl.play();
    this.lastVideoTime = -1;
  }

  stopCamera(videoEl) {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    if (videoEl) videoEl.srcObject = null;
    this.lastVideoTime = -1;
  }

  /**
   * Returns { left: landmarks|null, right: landmarks|null, updated: boolean }
   * Coordinates are already mirrored horizontally (x = 1 - rawX) so they match
   * the user's mirror view: physical Left hand on left, physical Right hand on right.
   */
  detect(videoEl, timestamp) {
    if (!this.landmarker || !videoEl || videoEl.readyState < 2) {
      return { left: null, right: null, updated: false };
    }
    if (videoEl.currentTime === this.lastVideoTime) {
      return { left: null, right: null, updated: false };
    }
    this.lastVideoTime = videoEl.currentTime;

    const result = this.landmarker.detectForVideo(videoEl, timestamp);
    const rawHands = result.landmarks ?? [];
    const rawHandedness = result.handedness ?? [];

    const parsed = rawHands.map((landmarks, idx) => {
      const mirrored = landmarks.map((pt) => ({
        x: 1 - pt.x,
        y: pt.y,
        z: pt.z,
      }));
      // MediaPipe HandLandmarker reports handedness assuming a mirrored (selfie) view,
      // so 'Left' corresponds to the user's physical left hand and 'Right' to the right hand.
      const cat = rawHandedness[idx]?.[0]?.categoryName ?? '';
      const physical = cat === 'Left' ? 'left' : cat === 'Right' ? 'right' : null;
      const centerX = mirrored[9].x;
      return { landmarks: mirrored, physical, centerX };
    });

    let left = null;
    let right = null;

    if (parsed.length === 1) {
      const h = parsed[0];
      if (h.physical === 'left') left = h.landmarks;
      else if (h.physical === 'right') right = h.landmarks;
      else if (h.centerX < 0.5) left = h.landmarks;
      else right = h.landmarks;
    } else if (parsed.length >= 2) {
      // If both have distinct physical labels, trust them; otherwise sort by screen X
      const [a, b] = parsed;
      if (a.physical && b.physical && a.physical !== b.physical) {
        left = a.physical === 'left' ? a.landmarks : b.landmarks;
        right = a.physical === 'right' ? a.landmarks : b.landmarks;
      } else {
        const sorted = [a, b].sort((p, q) => p.centerX - q.centerX);
        left = sorted[0].landmarks;
        right = sorted[1].landmarks;
      }
    }

    return { left, right, updated: true };
  }
}
