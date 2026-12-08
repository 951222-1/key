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
      <button class="icon-btn" id="btnStages" title="選擇關卡">關卡</button>
      <button class="icon-btn" id="btnReset" title="重置本關">重置</button>
      <button class="icon-btn" id="btnInputMode" title="切換鏡頭 / 滑鼠模擬">鏡頭</button>
      <button class="icon-btn" id="btnMute" title="音效開關">音效</button>
    </div>

    <!-- Stage Selector Drawer -->
    <aside class="stage-drawer interactive" id="stageDrawer" hidden>
      <div class="drawer-title">STAGE MATRIX // 教學 → 組合鎖</div>
      <div id="stageList"></div>
    </aside>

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

  <!-- Welcome / Stage Clear Modal -->
  <div class="modal-backdrop" id="modalBackdrop">
    <div class="modal-card">
      <p class="modal-eyebrow" id="modalEyebrow">SYLVA // BIOLUMINESCENT LOCK SYSTEM</p>
      <h1 id="modalTitle">森林全息開鎖終端</h1>
      <p id="modalDesc">
        使用 MediaPipe 雙手偵測破解古代森林全息鎖。<br/>
        從「單手教學關卡」開始，逐步解鎖雙手協作與複合排列組合機關！
      </p>
      <div class="modal-actions" id="modalActions">
        <button class="btn-primary" id="btnStartCam">啟動 Webcam 開鎖</button>
        <button class="btn-secondary" id="btnStartMouse">滑鼠模擬試玩</button>
      </div>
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
const btnStages = document.querySelector('#btnStages');
const btnReset = document.querySelector('#btnReset');
const btnInputMode = document.querySelector('#btnInputMode');
const btnMute = document.querySelector('#btnMute');
const btnToggleCam = document.querySelector('#btnToggleCam');
const stageDrawer = document.querySelector('#stageDrawer');
const stageList = document.querySelector('#stageList');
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

let inputMode = 'idle'; // 'idle' | 'camera' | 'mouse'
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

function renderStageDrawer() {
  stageList.innerHTML = stageManager.stages
    .map((st, idx) => {
      const isCur = idx === stageManager.stageIndex;
      const cleared = stageManager.clearedIds.has(st.id);
      return `
        <button class="stage-item ${isCur ? 'current' : ''}" data-index="${idx}">
          <div class="meta">
            <span>${st.id} · ${st.requiredHands === 1 ? '1-HAND' : '2-HANDS'} · ${st.modules.length}層</span>
            <span class="${cleared ? 'badge-clear' : ''}">${cleared ? '✓ CLEARED' : st.phase === 'tutorial' ? '教學' : '組合'}</span>
          </div>
          <div class="name">${st.name}</div>
        </button>
      `;
    })
    .join('');

  stageList.querySelectorAll('.stage-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.index);
      stageManager.loadStage(idx);
      lastStageState = 'playing';
      syncStageUI();
      stageDrawer.hidden = true;
      modalBackdrop.hidden = true;
    });
  });
}

function syncStageUI() {
  const st = stageManager.currentStage;
  termSector.textContent = `SYLVA-AI // ${st.sector}`;
  termBriefing.textContent = st.briefing;
  stripStage.innerHTML = `STAGE <strong>${st.id} · ${st.name}</strong>`;
  stripMode.innerHTML = `MODE <strong>${st.requiredHands === 1 ? '1-HAND' : '2-HANDS'}</strong>`;
  clearedText.textContent = `${stageManager.clearedIds.size} / ${stageManager.stages.length}`;
  renderStageDrawer();
}

function showStageClearModal(allClear) {
  const st = stageManager.currentStage;
  modalEyebrow.textContent = allClear ? 'MISSION COMPLETE // ALL LOCKS BREACHED' : `UNLOCKED // ${st.sector}`;
  modalTitle.textContent = allClear ? '聖樹古鎖全數破解！' : `${st.name} 解鎖成功`;
  modalDesc.innerHTML = allClear
    ? `太厲害了！你已完成全部 ${stageManager.stages.length} 道森林全息鎖關卡。<br/>可以從右上角「關卡」隨時重玩或挑戰任意組合鎖。`
    : `通關時間：<strong>${formatTime(stageManager.stageElapsed)}</strong><br/>準備進入下一道全息機關了嗎？`;

  modalActions.innerHTML = allClear
    ? `<button class="btn-primary" id="btnReplayAll">從第 1 關重玩</button><button class="btn-secondary" id="btnCloseModal">留在畫面</button>`
    : `<button class="btn-primary" id="btnNextStage">進入下一關 →</button><button class="btn-secondary" id="btnReplayStage">重玩本關</button>`;

  modalBackdrop.hidden = false;

  document.querySelector('#btnNextStage')?.addEventListener('click', () => {
    stageManager.nextStage();
    lastStageState = 'playing';
    syncStageUI();
    modalBackdrop.hidden = true;
  });
  document.querySelector('#btnReplayStage')?.addEventListener('click', () => {
    stageManager.resetCurrentStage();
    lastStageState = 'playing';
    syncStageUI();
    modalBackdrop.hidden = true;
  });
  document.querySelector('#btnReplayAll')?.addEventListener('click', () => {
    stageManager.loadStage(0);
    lastStageState = 'playing';
    syncStageUI();
    modalBackdrop.hidden = true;
  });
  document.querySelector('#btnCloseModal')?.addEventListener('click', () => {
    modalBackdrop.hidden = true;
  });
}

async function startCameraMode() {
  const startBtn = document.querySelector('#btnStartCam');
  if (startBtn) {
    startBtn.disabled = true;
    startBtn.textContent = '載入手部模型中…';
  }
  camPlaceholder.textContent = '載入 MediaPipe HandLandmarker…';
  try {
    await tracker.startCamera(videoEl);
    inputMode = 'camera';
    camPlaceholder.hidden = true;
    camModeLabel.textContent = 'HAND CAM · LIVE';
    btnInputMode.textContent = '鏡頭';
    btnInputMode.classList.remove('active');
    modalBackdrop.hidden = true;
    renderer.resize();
  } catch (err) {
    console.error(err);
    camPlaceholder.hidden = false;
    camPlaceholder.innerHTML = `無法啟動鏡頭<br/>已可切換滑鼠模擬`;
    if (startBtn) {
      startBtn.disabled = false;
      startBtn.textContent = '重試 Webcam';
    }
    alert(`無法啟動 Webcam：${err.message}\n你也可以先點「滑鼠模擬試玩」體驗所有關卡。`);
  }
}

function startMouseMode() {
  tracker.stopCamera(videoEl);
  inputMode = 'mouse';
  camPlaceholder.hidden = false;
  camPlaceholder.innerHTML = '滑鼠模擬模式<br/>左鍵=右手捏合｜空白鍵=左手握拳<br/>Shift=左手鏡像捏合';
  camModeLabel.textContent = 'SIM MODE · MOUSE';
  btnInputMode.textContent = '滑鼠';
  btnInputMode.classList.add('active');
  modalBackdrop.hidden = true;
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
document.querySelector('#btnStartCam').addEventListener('click', startCameraMode);
document.querySelector('#btnStartMouse').addEventListener('click', startMouseMode);

btnStages.addEventListener('click', () => {
  stageDrawer.hidden = !stageDrawer.hidden;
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

  const telemetry = stageManager.update(dt, hands);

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
requestAnimationFrame(tick);
