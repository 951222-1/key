import './style.css';
import { HandTracker } from './vision/handTracker.js';
import { GestureEngine } from './input/gestureEngine.js';
import { StageManager } from './game/stageManager.js';
import { AudioSynth } from './game/audioSynth.js';
import { StageRenderer } from './ui/stageRenderer.js';

const app = document.querySelector('#app');
app.innerHTML = `
  <canvas id="stageCanvas"></canvas>
  <div class="scanlines"></div>

  <div class="hud">
    <!-- Top-Left Terminal -->
    <section class="terminal-box interactive">
      <div class="terminal-head">
        <span><span class="dot"></span><span id="termSector">SYLVA-AI // INITIALIZING</span></span>
        <span id="termSig">SIG 42dB</span>
      </div>
      <div class="terminal-body">
        <div id="termBriefing"></div>
        <div class="terminal-hint">&gt; <span id="termHint">等待系統啟動…</span><span class="cursor-block"></span></div>
      </div>
    </section>

    <!-- Top-Right Compact Controls -->
    <div class="top-actions">
      <button class="icon-btn" id="btnHub" title="回到破關主介面">主頁</button>
      <button class="icon-btn" id="btnReset" title="重置本關">重置</button>
      <button class="icon-btn" id="btnInputMode" title="切換鏡頭 / 滑鼠模擬">鏡頭</button>
      <button class="icon-btn" id="btnMute" title="音效開關">音效</button>
    </div>

    <!-- Bottom-Left PULSE Button -->
    <div class="bottom-left">
      <button class="pulse-btn" id="btnPulse" title="森林脈衝掃描（顯示提示）">✦</button>
      <span class="pulse-label" id="pulseLabel">PULSE</span>
      <div class="cleared-counter">
        <span class="diamond">◆</span>
        <span id="clearedText">0 / 7</span>
      </div>
    </div>

    <!-- Bottom-Right Hand Cam PiP + Telemetry -->
    <section class="handcam-widget interactive" id="handcamWidget">
      <div class="handcam-head">
        <span><span class="live-dot"></span><span id="camModeLabel">HAND CAM · STANDBY</span></span>
        <button class="mini-btn" id="btnToggleCam" title="收合/展開鏡頭">−</button>
      </div>
      <div class="handcam-viewport">
        <video id="webcam" autoplay playsinline muted></video>
        <canvas id="camCanvas"></canvas>
        <div class="cam-placeholder" id="camPlaceholder">點擊啟動 Webcam<br/>或使用滑鼠模擬測試</div>
      </div>
      <div class="telemetry-row">
        <span class="telemetry-label">TNS</span>
        <div class="seg-bar" id="tensionBar">
          ${'<span></span>'.repeat(10)}
        </div>
      </div>
      <div class="telemetry-row">
        <span class="telemetry-label">RES</span>
        <canvas id="waveCanvas"></canvas>
      </div>
    </section>

    <!-- Bottom Telemetry Strip -->
    <footer class="status-strip">
      <span id="stripStage">STAGE <strong>T1</strong></span>
      <span id="stripMode">MODE <strong>1-HAND</strong></span>
      <span id="stripHands">HANDS <strong>L:-- R:--</strong></span>
      <span id="stripTime">TIME <strong>00:00</strong></span>
    </footer>
  </div>

  <!-- Linear Stage Progression Hub (Main Screen) -->
  <div class="hub-screen" id="hubScreen">
    <div class="hub-panel">
      <div class="hub-header">
        <div>
          <p class="hub-eyebrow">SYLVA // OVERGROWN MECHANICAL LOCK EXPEDITION</p>
          <h1 class="hub-title">森林機械開鎖遠征</h1>
          <p class="hub-subtitle" id="hubProgressText">沿著路線一關一關破解機關（已破解 0 / 7 關）</p>
        </div>
        <div class="hub-mode-bar">
          <button class="hub-pill active" id="hubBtnCam">📷 Webcam 手勢模式</button>
          <button class="hub-pill" id="hubBtnMouse">🖱️ 滑鼠模擬</button>
          <button class="hub-pill danger" id="hubBtnResetProgress">重置進度</button>
        </div>
      </div>

      <div class="linear-track-wrap">
        <div class="linear-track" id="linearTrack"></div>
      </div>

      <div class="hub-footer">
        <div class="hub-next-info" id="hubNextInfo">下一關：<strong>T1 · 單手教學：螢光滑軌鎖</strong></div>
        <div class="modal-actions">
          <button class="btn-primary" id="hubBtnContinue">開始挑戰 →</button>
        </div>
      </div>
    </div>
  </div>

  <!-- Stage Clear Modal -->
  <div class="modal-backdrop" id="modalBackdrop" hidden>
    <div class="modal-card">
      <p class="modal-eyebrow" id="modalEyebrow">UNLOCKED</p>
      <h1 id="modalTitle">解鎖成功</h1>
      <p id="modalDesc"></p>
      <div class="modal-actions" id="modalActions"></div>
    </div>
  </div>
`;

const stageCanvas = document.querySelector('#stageCanvas');
const camCanvas = document.querySelector('#camCanvas');
const waveCanvas = document.querySelector('#waveCanvas');
const videoEl = document.querySelector('#webcam');
const camPlaceholder = document.querySelector('#camPlaceholder');
const camModeLabel = document.querySelector('#camModeLabel');
const handcamWidget = document.querySelector('#handcamWidget');
const termSector = document.querySelector('#termSector');
const termBriefing = document.querySelector('#termBriefing');
const termHint = document.querySelector('#termHint');
const tensionSegments = Array.from(document.querySelectorAll('#tensionBar span'));
const stripStage = document.querySelector('#stripStage');
const stripMode = document.querySelector('#stripMode');
const stripHands = document.querySelector('#stripHands');
const stripTime = document.querySelector('#stripTime');
const clearedText = document.querySelector('#clearedText');
const btnPulse = document.querySelector('#btnPulse');
const pulseLabel = document.querySelector('#pulseLabel');
const btnHub = document.querySelector('#btnHub');
const btnReset = document.querySelector('#btnReset');
const btnInputMode = document.querySelector('#btnInputMode');
const btnMute = document.querySelector('#btnMute');
const btnToggleCam = document.querySelector('#btnToggleCam');
const hubScreen = document.querySelector('#hubScreen');
const hubProgressText = document.querySelector('#hubProgressText');
const linearTrack = document.querySelector('#linearTrack');
const hubNextInfo = document.querySelector('#hubNextInfo');
const hubBtnCam = document.querySelector('#hubBtnCam');
const hubBtnMouse = document.querySelector('#hubBtnMouse');
const hubBtnResetProgress = document.querySelector('#hubBtnResetProgress');
const hubBtnContinue = document.querySelector('#hubBtnContinue');
const modalBackdrop = document.querySelector('#modalBackdrop');
const modalEyebrow = document.querySelector('#modalEyebrow');
const modalTitle = document.querySelector('#modalTitle');
const modalDesc = document.querySelector('#modalDesc');
const modalActions = document.querySelector('#modalActions');

const tracker = new HandTracker();
const gestureEngine = new GestureEngine();
const stageManager = new StageManager();
const audio = new AudioSynth();
const renderer = new StageRenderer(stageCanvas, camCanvas, waveCanvas);

let preferredMode = 'camera'; // 'camera' | 'mouse'
let inputMode = 'idle'; // 'idle' | 'camera' | 'mouse'
let inHub = true;
let lastFrameTime = performance.now();
let lastStageState = 'playing';

// Mouse fallback state (Right hand = mouse; hold Space = Left hand fist; hold Shift = Left hand mirror pinch)
const mouseState = {
  x: 0.5,
  y: 0.5,
  down: false,
  rightDown: false,
  leftSimActive: false,
  leftX: 0.23,
  leftY: 0.5,
  leftFist: false,
  leftPinch: false,
};

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function renderHub() {
  const clearedCount = stageManager.clearedIds.size;
  const total = stageManager.stages.length;
  const nextIdx = stageManager.getNextPlayableIndex();
  const allCleared = clearedCount >= total;

  hubProgressText.textContent = allCleared
    ? `全數通關！已破解全部 ${total} 道森林機械鎖，可點擊任意關卡重玩。`
    : `沿著路線一關一關破解機關（已破解 ${clearedCount} / ${total} 關）`;

  hubBtnCam.classList.toggle('active', preferredMode === 'camera');
  hubBtnMouse.classList.toggle('active', preferredMode === 'mouse');

  linearTrack.innerHTML = stageManager.stages
    .map((st, idx) => {
      const cleared = stageManager.clearedIds.has(st.id);
      const unlocked = stageManager.isStageUnlocked(idx);
      const isNext = !allCleared && idx === nextIdx;
      const stateClass = cleared ? 'cleared' : isNext ? 'current' : unlocked ? '' : 'locked';
      const subText = cleared ? '✓ CLEAR' : isNext ? 'NEXT' : unlocked ? 'OPEN' : '🔒';
      const shortName = st.name.replace(/^[^：]+：/, '');
      return `
        <div class="track-node-wrap ${stateClass}">
          <button
            class="track-node ${stateClass}"
            data-index="${idx}"
            ${unlocked ? '' : 'disabled'}
            title="${st.name}"
          >
            <span>${st.id}</span>
            <span class="node-sub">${subText}</span>
          </button>
          <div class="node-meta">
            <div class="node-name">${shortName}</div>
            <span class="node-tag ${st.requiredHands === 2 ? 'two-hand' : ''}">
              ${st.requiredHands === 1 ? '單手' : '雙手'} · ${st.modules.length}層
            </span>
          </div>
        </div>
      `;
    })
    .join('');

  linearTrack.querySelectorAll('.track-node:not(:disabled)').forEach((btn) => {
    btn.addEventListener('click', () => {
      enterStage(Number(btn.dataset.index));
    });
  });

  const targetStage = stageManager.stages[allCleared ? 0 : nextIdx];
  hubNextInfo.innerHTML = allCleared
    ? `全部機關已解鎖！點擊任意節點重玩，或從第 1 關重新挑戰。`
    : `目前進度：<strong>${targetStage.id} · ${targetStage.name}</strong>`;
  hubBtnContinue.textContent = allCleared
    ? '從第 1 關重玩 →'
    : clearedCount === 0
      ? `開始第 1 關（${targetStage.id}）→`
      : `繼續下一關（${targetStage.id}）→`;
}

function openHub() {
  inHub = true;
  modalBackdrop.hidden = true;
  renderHub();
  hubScreen.hidden = false;
}

async function enterStage(index) {
  stageManager.loadStage(index);
  lastStageState = 'playing';
  syncStageUI();
  modalBackdrop.hidden = true;

  if (preferredMode === 'camera' && inputMode !== 'camera') {
    hubBtnContinue.disabled = true;
    hubBtnContinue.textContent = '啟動 Webcam 與手部模型中…';
    const ok = await startCameraMode();
    hubBtnContinue.disabled = false;
    if (!ok) {
      renderHub();
      return;
    }
  } else if (preferredMode === 'mouse' && inputMode !== 'mouse') {
    startMouseMode();
  }

  inHub = false;
  hubScreen.hidden = true;
  renderer.resize();
}

function syncStageUI() {
  const st = stageManager.currentStage;
  termSector.textContent = `SYLVA-AI // ${st.sector}`;
  termBriefing.textContent = st.briefing;
  stripStage.innerHTML = `STAGE <strong>${st.id} · ${st.name}</strong>`;
  stripMode.innerHTML = `MODE <strong>${st.requiredHands === 1 ? '1-HAND' : '2-HANDS'}</strong>`;
  clearedText.textContent = `${stageManager.clearedIds.size} / ${stageManager.stages.length}`;
}

function showStageClearModal(allClear) {
  const st = stageManager.currentStage;
  modalEyebrow.textContent = allClear ? 'MISSION COMPLETE // ALL LOCKS BREACHED' : `UNLOCKED // ${st.sector}`;
  modalTitle.textContent = allClear ? '聖樹古鎖全數破解！' : `${st.name} 破關成功！`;
  modalDesc.innerHTML = allClear
    ? `太厲害了！你已沿線破解全部 ${stageManager.stages.length} 道森林機械鎖。<br/>可回到主介面檢視完整破關路線或重玩任意關卡。`
    : `通關時間：<strong>${formatTime(stageManager.stageElapsed)}</strong><br/>已解鎖下一關，要直接繼續還是先回到主介面？`;

  modalActions.innerHTML = allClear
    ? `<button class="btn-primary" id="btnBackToHub">回到主介面</button><button class="btn-secondary" id="btnReplayAll">從第 1 關重玩</button>`
    : `<button class="btn-primary" id="btnNextStage">繼續下一關 →</button><button class="btn-secondary" id="btnBackToHub">回到主介面</button><button class="btn-secondary" id="btnReplayStage">重玩本關</button>`;

  modalBackdrop.hidden = false;

  document.querySelector('#btnNextStage')?.addEventListener('click', () => {
    stageManager.nextStage();
    lastStageState = 'playing';
    syncStageUI();
    modalBackdrop.hidden = true;
  });
  document.querySelector('#btnBackToHub')?.addEventListener('click', () => {
    openHub();
  });
  document.querySelector('#btnReplayStage')?.addEventListener('click', () => {
    stageManager.resetCurrentStage();
    lastStageState = 'playing';
    syncStageUI();
    modalBackdrop.hidden = true;
  });
  document.querySelector('#btnReplayAll')?.addEventListener('click', () => {
    enterStage(0);
  });
}

async function startCameraMode() {
  camPlaceholder.textContent = '載入 MediaPipe HandLandmarker…';
  try {
    await tracker.startCamera(videoEl);
    inputMode = 'camera';
    preferredMode = 'camera';
    camPlaceholder.hidden = true;
    camModeLabel.textContent = 'HAND CAM · LIVE';
    btnInputMode.textContent = '鏡頭';
    btnInputMode.classList.remove('active');
    renderer.resize();
    return true;
  } catch (err) {
    console.error(err);
    camPlaceholder.hidden = false;
    camPlaceholder.innerHTML = `無法啟動鏡頭<br/>可切換滑鼠模擬`;
    alert(`無法啟動 Webcam：${err.message}\n你也可以在主介面切換「滑鼠模擬」試玩。`);
    return false;
  }
}

function startMouseMode() {
  tracker.stopCamera(videoEl);
  inputMode = 'mouse';
  preferredMode = 'mouse';
  camPlaceholder.hidden = false;
  camPlaceholder.innerHTML = '滑鼠模擬模式<br/>左鍵=右手捏合｜空白鍵=左手握拳<br/>Shift=左手鏡像捏合';
  camModeLabel.textContent = 'SIM MODE · MOUSE';
  btnInputMode.textContent = '滑鼠';
  btnInputMode.classList.add('active');
}

// Mouse & keyboard listeners for simulation mode
window.addEventListener('mousemove', (e) => {
  const bounds = renderer.getLockBounds();
  mouseState.x = (e.clientX - bounds.left) / bounds.width;
  mouseState.y = (e.clientY - bounds.top) / bounds.height;
  if (mouseState.leftPinch) {
    mouseState.leftX = 1 - mouseState.x;
    mouseState.leftY = mouseState.y;
  }
});
window.addEventListener('mousedown', (e) => {
  if (e.button === 0) mouseState.down = true;
  if (e.button === 2) mouseState.rightDown = true;
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) mouseState.down = false;
  if (e.button === 2) mouseState.rightDown = false;
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    mouseState.leftSimActive = true;
    mouseState.leftFist = true;
    mouseState.leftX = 0.23;
    mouseState.leftY = 0.5;
  }
  if (e.key === 'Shift') {
    mouseState.leftSimActive = true;
    mouseState.leftPinch = true;
    mouseState.leftX = 1 - mouseState.x;
    mouseState.leftY = mouseState.y;
  }
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') {
    mouseState.leftFist = false;
    if (!mouseState.leftPinch) mouseState.leftSimActive = false;
  }
  if (e.key === 'Shift') {
    mouseState.leftPinch = false;
    if (!mouseState.leftFist) mouseState.leftSimActive = false;
  }
});

// UI Button wiring
hubBtnCam.addEventListener('click', () => {
  preferredMode = 'camera';
  renderHub();
});

hubBtnMouse.addEventListener('click', () => {
  preferredMode = 'mouse';
  renderHub();
});

hubBtnResetProgress.addEventListener('click', () => {
  if (confirm('確定要重置所有破關進度嗎？')) {
    stageManager.resetAllProgress();
    syncStageUI();
    renderHub();
  }
});

hubBtnContinue.addEventListener('click', () => {
  const allCleared = stageManager.clearedIds.size >= stageManager.stages.length;
  enterStage(allCleared ? 0 : stageManager.getNextPlayableIndex());
});

btnHub.addEventListener('click', () => {
  openHub();
});

btnReset.addEventListener('click', () => {
  stageManager.resetCurrentStage();
  lastStageState = 'playing';
  audio.play('tick');
  syncStageUI();
});

btnInputMode.addEventListener('click', () => {
  if (inputMode === 'camera') startMouseMode();
  else startCameraMode();
});

btnMute.addEventListener('click', () => {
  audio.muted = !audio.muted;
  btnMute.textContent = audio.muted ? '靜音' : '音效';
  btnMute.classList.toggle('active', audio.muted);
});

btnToggleCam.addEventListener('click', () => {
  const collapsed = handcamWidget.classList.toggle('collapsed');
  btnToggleCam.textContent = collapsed ? '+' : '−';
  if (!collapsed) renderer.resize();
});

btnPulse.addEventListener('click', () => {
  if (stageManager.triggerPulse()) {
    audio.play('pulse');
    renderer.triggerPulseWave();
  }
});

window.addEventListener('resize', () => renderer.resize());

// Main Loop
function tick(now) {
  const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
  lastFrameTime = now;

  let hands = gestureEngine.getSnapshot();
  if (inputMode === 'camera') {
    const det = tracker.detect(videoEl, now);
    if (det.updated) {
      hands = gestureEngine.updateFromLandmarks(det);
    }
  } else if (inputMode === 'mouse') {
    hands = gestureEngine.updateFromMouse(mouseState);
  }

  let telemetry = { progress: 0, tension: 0, resonance: 0.2, hint: '', events: [] };
  if (!inHub) {
    telemetry = stageManager.update(dt, hands);

    // Trigger audio & particle cues
    for (const ev of telemetry.events ?? []) {
      audio.play(ev);
      if (ev === 'unlock') renderer.triggerBurst();
    }

    // Stage transition detection
    if (stageManager.stageState !== lastStageState) {
      lastStageState = stageManager.stageState;
      if (lastStageState === 'stage-clear' || lastStageState === 'all-clear') {
        syncStageUI();
        setTimeout(() => showStageClearModal(lastStageState === 'all-clear'), 650);
      }
    }
  }

  // Update HUD text & bars
  if (telemetry.hint) termHint.textContent = telemetry.hint;
  const litCount = Math.round((telemetry.tension ?? 0) * 10);
  tensionSegments.forEach((seg, idx) => seg.classList.toggle('lit', idx < litCount));

  const lTag = hands.left.present ? hands.left.gestureLabel : '--';
  const rTag = hands.right.present ? hands.right.gestureLabel : '--';
  stripHands.innerHTML = `HANDS <strong>L:${lTag} R:${rTag}</strong>`;
  stripTime.innerHTML = `TIME <strong>${formatTime(stageManager.stageElapsed)}</strong>`;

  if (stageManager.pulseCooldown > 0) {
    btnPulse.disabled = true;
    pulseLabel.textContent = `${Math.ceil(stageManager.pulseCooldown)}s`;
  } else {
    btnPulse.disabled = false;
    pulseLabel.textContent = 'PULSE';
  }

  // Render canvases
  renderer.renderMain(dt, stageManager, hands);
  if (inputMode === 'camera') renderer.renderHandCam(hands);
  renderer.renderWaveform(telemetry.resonance ?? 0.2, telemetry.tension ?? 0);

  requestAnimationFrame(tick);
}

renderer.resize();
syncStageUI();
openHub();
requestAnimationFrame(tick);
