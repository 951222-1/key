function dist2D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function createEmptyHand(side) {
  return {
    side,
    present: false,
    landmarks: null,
    cursor: { x: 0.5, y: 0.5 },
    palmCenter: { x: 0.5, y: 0.5 },
    pinch: false,
    pinchJustStarted: false,
    pinchStrength: 0,
    fist: false,
    openPalm: false,
    angle: 0,
    gestureLabel: 'NONE',
    tapJustTriggered: false,
    _prevTipY: null,
    _prevRelY: null,
    _tapCooldown: 0,
    _fistFrames: 0,
    _palmFrames: 0,
    _lostFrames: 99,
  };
}

export class GestureEngine {
  constructor() {
    this.hands = {
      left: createEmptyHand('left'),
      right: createEmptyHand('right'),
    };
    this.smoothAlpha = 0.38;
  }

  reset() {
    this.hands.left = createEmptyHand('left');
    this.hands.right = createEmptyHand('right');
  }

  updateFromLandmarks(detection, dt = 0.033) {
    this._updateSingle(this.hands.left, detection.left, dt);
    this._updateSingle(this.hands.right, detection.right, dt);
    return this.getSnapshot();
  }

  updateFromMouse(mouseState) {
    // Convenient fallback / test mode:
    // Mouse controls Right hand (Left-click = pinch). Holding Space simulates Left hand fist at left side.
    const right = this.hands.right;
    const prevPinch = right.pinch;
    right.present = true;
    right.landmarks = null;
    right.cursor.x = lerp(right.cursor.x, mouseState.x, 0.55);
    right.cursor.y = lerp(right.cursor.y, mouseState.y, 0.55);
    right.palmCenter.x = right.cursor.x;
    right.palmCenter.y = right.cursor.y;
    right.pinch = mouseState.down;
    right.pinchJustStarted = right.pinch && !prevPinch;
    right.pinchStrength = right.pinch ? 1 : 0;
    right.fist = mouseState.rightDown;
    right.openPalm = !right.pinch && !right.fist;
    right.angle = Math.atan2(mouseState.y - 0.5, mouseState.x - 0.5);
    right.gestureLabel = right.pinch ? 'PINCH' : right.fist ? 'FIST' : 'POINT';

    const left = this.hands.left;
    const prevLeftPinch = left.pinch;
    if (mouseState.leftSimActive) {
      left.present = true;
      left.landmarks = null;
      left.cursor.x = mouseState.leftX;
      left.cursor.y = mouseState.leftY;
      left.palmCenter.x = mouseState.leftX;
      left.palmCenter.y = mouseState.leftY;
      left.fist = mouseState.leftFist;
      left.pinch = mouseState.leftPinch;
      left.pinchJustStarted = left.pinch && !prevLeftPinch;
      left.pinchStrength = left.pinch ? 1 : 0;
      left.openPalm = !left.fist && !left.pinch;
      left.gestureLabel = left.fist ? 'FIST' : left.pinch ? 'PINCH' : 'PALM';
    } else {
      left.present = false;
      left.pinch = false;
      left.pinchJustStarted = false;
      left.fist = false;
      left.openPalm = false;
      left.gestureLabel = 'NONE';
    }

    return this.getSnapshot();
  }

  _updateSingle(state, landmarks, dt = 0.033) {
    state.tapJustTriggered = false;
    if (state._tapCooldown > 0) state._tapCooldown = Math.max(0, state._tapCooldown - dt);

    if (!landmarks) {
      state._lostFrames += 1;
      // Short grace period (4 frames) to prevent flicker on brief occlusions
      if (state._lostFrames > 4) {
        state.present = false;
        state.landmarks = null;
        state.pinch = false;
        state.pinchJustStarted = false;
        state.pinchStrength = 0;
        state.fist = false;
        state.openPalm = false;
        state.gestureLabel = 'NONE';
        state._prevTipY = null;
        state._prevRelY = null;
        state._fistFrames = 0;
        state._palmFrames = 0;
      }
      return;
    }

    const wasPresent = state.present;
    state._lostFrames = 0;
    state.present = true;
    state.landmarks = landmarks;

    const wrist = landmarks[0];
    const thumbTip = landmarks[4];
    const indexMcp = landmarks[5];
    const indexTip = landmarks[8];
    const middleMcp = landmarks[9];
    const middleTip = landmarks[12];
    const ringMcp = landmarks[13];
    const ringTip = landmarks[16];
    const pinkyMcp = landmarks[17];
    const pinkyTip = landmarks[20];

    const palmSize = Math.max(0.05, dist2D(wrist, middleMcp));
    const palmX = (wrist.x + indexMcp.x + middleMcp.x + ringMcp.x + pinkyMcp.x) / 5;
    const palmY = (wrist.y + indexMcp.y + middleMcp.y + ringMcp.y + pinkyMcp.y) / 5;

    // Pinch ratio normalized by palm size (distance-invariant)
    const pinchRatio = dist2D(thumbTip, indexTip) / palmSize;
    const prevPinch = state.pinch;
    const nextPinch = prevPinch ? pinchRatio < 0.56 : pinchRatio < 0.42;
    state.pinch = nextPinch;
    state.pinchJustStarted = nextPinch && !prevPinch;
    state.pinchStrength = Math.max(0, Math.min(1, (0.75 - pinchRatio) / 0.45));

    // Cursor: midpoint of thumb+index while pinching for steady grip, otherwise index tip
    const rawCursorX = nextPinch ? (thumbTip.x + indexTip.x) * 0.5 : indexTip.x;
    const rawCursorY = nextPinch ? (thumbTip.y + indexTip.y) * 0.5 : indexTip.y;

    const alpha = wasPresent ? this.smoothAlpha : 1;
    state.cursor.x = lerp(state.cursor.x, rawCursorX, alpha);
    state.cursor.y = lerp(state.cursor.y, rawCursorY, alpha);
    state.palmCenter.x = lerp(state.palmCenter.x, palmX, alpha);
    state.palmCenter.y = lerp(state.palmCenter.y, palmY, alpha);

    // Fist detection: all 4 fingertips curled near palm center
    const tipDistances = [indexTip, middleTip, ringTip, pinkyTip].map(
      (tip) => dist2D(tip, { x: palmX, y: palmY }) / palmSize,
    );
    const avgTipDist = tipDistances.reduce((a, b) => a + b, 0) / 4;
    const isFistRaw = avgTipDist < 0.92 && tipDistances.every((d) => d < 1.12);
    state._fistFrames = isFistRaw ? Math.min(5, state._fistFrames + 1) : 0;
    state.fist = state._fistFrames >= 2;

    // Open palm: fingers extended away from palm
    const isPalmRaw = avgTipDist > 1.32 && !nextPinch;
    state._palmFrames = isPalmRaw ? Math.min(5, state._palmFrames + 1) : 0;
    state.openPalm = state._palmFrames >= 2;

    // Index-finger downward desk-tap detector:
    // Detects quick downward strike of index tip (8) relative to screen Y and knuckle (5)
    const relTipY = (indexTip.y - indexMcp.y) / palmSize;
    if (state._prevTipY !== null && state._prevRelY !== null) {
      const dyScreen = indexTip.y - state._prevTipY;
      const dRel = relTipY - state._prevRelY;
      const downwardTap = dyScreen > 0.017 || dRel > 0.13;
      if ((downwardTap || state.pinchJustStarted) && state._tapCooldown <= 0) {
        state.tapJustTriggered = true;
        state._tapCooldown = 0.28;
      }
    }
    state._prevTipY = indexTip.y;
    state._prevRelY = relTipY;

    // Wrist-to-middle orientation angle
    const rawAngle = Math.atan2(middleMcp.y - wrist.y, middleMcp.x - wrist.x);
    state.angle = rawAngle;

    if (state.pinch && !state.fist) state.gestureLabel = 'PINCH';
    else if (state.fist) state.gestureLabel = 'FIST';
    else if (state.pinch) state.gestureLabel = 'PINCH';
    else if (state.openPalm) state.gestureLabel = 'PALM';
    else state.gestureLabel = 'POINT';
  }

  getSnapshot() {
    const left = this.hands.left;
    const right = this.hands.right;
    // For 1-hand stages: prefer whichever hand is pinching, else right, else left
    let primary = null;
    if (right.present && left.present) {
      primary = left.pinch && !right.pinch ? left : right;
    } else {
      primary = right.present ? right : left.present ? left : null;
    }
    return {
      left,
      right,
      primary,
      count: (left.present ? 1 : 0) + (right.present ? 1 : 0),
    };
  }
}
