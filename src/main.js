import './style.css';
import { HandTracker } from './vision/handTracker.js';
import { GestureEngine } from './input/gestureEngine.js';
import { StageManager } from './game/stageManager.js';
import { KEYS } from './game/stages.js';
import { AudioSynth } from './game/audioSynth.js';
import { StageRenderer } from './ui/stageRenderer.js';
import { ForestExpeditionScene } from './scene/forestExpedition.js';

function makeFootprintSvg(label) {
  return `
    <svg viewBox="0 0 64 108" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M32 6C45 6 52 16 51 29C50 40 44 48 44 58C44 68 48 77 45 89C42 98 35 102 28 101C20 100 15 92 16 80C17 69 22 62 21 52C20 42 13 35 13 24C13 13 20 6 32 6Z"
        stroke="#6ee7b7" stroke-width="3" stroke-linejoin="round" fill="rgba(16, 64, 48, 0.22)"/>
      <path d="M16 33H24M41 33H49M18 45H25M40 45H46M20 71H28M37 71H45M19 84H27M37 84H44"
        stroke="#6ee7b7" stroke-width="2" stroke-linecap="round" opacity="0.65"/>
      <text x="32" y="59" text-anchor="middle" fill="#ecfdf5" font-family="Consolas, monospace" font-size="14" font-weight="700">${label}</text>
    </svg>
  `;
}

const app = document.querySelector('#app');
app.innerHTML = `
  <canvas id="expeditionCanvas"></canvas>
  <canvas id="stageCanvas" class="hidden"></canvas>
  <div class="scanlines"></div>

  <!-- 3D-Projected Expedition Markers (Compact L/R Alternating TAP Footprints + Gate Badges) -->
  <div class="expedition-overlay" id="expeditionOverlay">
    <button class="footprint-btn left-foot active" id="btnFootLeft" title="左手食指對空氣輕點 / 滑鼠左鍵跨出左步">${makeFootprintSvg('L')}</button>
    <button class="footprint-btn right-foot" id="btnFootRight" title="右手食指對空氣輕點 / 滑鼠右鍵跨出右步">${makeFootprintSvg('R')}</button>
    <div id="gateBadgesLayer"></div>
  </div>

  <!-- Compact Floating Linear Stage Progression Dock + Air-Tap Walk Prompt -->
  <div class="expedition-dock" id="expeditionDock">
    <div class="walk-guide" id="walkGuide">
      <span class="finger-ind lit" id="indLeft">👈 左食指 / 左鍵</span>
      <span class="walk-guide-text" id="walkGuideText">左右手食指輪流對空氣輕點，或滑鼠左右鍵往前走</span>
      <span class="finger-ind" id="indRight">右食指 / 右鍵 👉</span>
    </div>
    <div class="dock-bar">
      <div class="dock-top">
        <span id="dockTitle">FOREST EXPEDITION // 沿著路線一關一關破解</span>
        <div class="dock-controls">
          <button class="mini-pill active" id="dockBtnCam">📷 鏡頭</button>
          <button class="mini-pill" id="dockBtnMouse">🖱️ 滑鼠</button>
          <button class="mini-pill danger" id="dockBtnReset">重置進度</button>
        </div>
      </div>
      <div class="dock-line" id="dockLine"></div>
    </div>
  </div>

  <div class="hud">
    <!-- Top-Left Terminal -->
    <section class="terminal-box interactive">
      <div class="terminal-head">
        <span><span class="dot"></span><span id="termSector">SYLVA-AI // BURIED FOREST RIDGE</span></span>
        <span id="termSig">SIG 42dB</span>
      </div>
      <div class="terminal-body">
        <div id="termBriefing"></div>
        <div class="terminal-hint">&gt; <span id="termHint">提燈冒險家已就位，點擊發光足印（TAP）或前方閘門開始開鎖。</span><span class="cursor-block"></span></div>
      </div>
    </section>

    <!-- Top-Right Compact Controls -->
    <div class="top-actions">
      <button class="icon-btn" id="btnHub" title="回到 3D 森林探險主介面">探險</button>
      <button class="icon-btn" id="btnReset" title="重置本關">重置</button>
      <button class="icon-btn" id="btnInputMode" title="切換鏡頭 / 滑鼠模擬">鏡頭</button>
      <button class="icon-btn" id="btnMute" title="音效開關">音效</button>
    </div>

    <!-- Bottom-Left FLARE / PULSE Button + Key Pouch -->
    <div class="bottom-left">
      <button class="pulse-btn" id="btnPulse" title="施放森林照明彈 / 脈衝掃描">✦</button>
      <span class="pulse-label" id="pulseLabel">FLARE</span>
      <div class="cleared-counter">
        <span class="diamond">◆</span>
        <span id="clearedText">0 / 15</span>
      </div>
      <div class="key-pouch" id="keyPouch"></div>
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
        <div class="cam-placeholder" id="camPlaceholder">進入開鎖時自動啟動 Webcam<br/>或點擊切換滑鼠模擬</div>
      </div>
      <div class="telemetry-row">
        <span class="telemetry-label" id="tnsLabel">TNS</span>
        <div class="seg-bar" id="tensionBar">
          ${'<span></span>'.repeat(10)}
        </div>
      </div>
      <div class="telemetry-row">
        <span class="telemetry-label" id="resLabel">RES</span>
        <canvas id="waveCanvas"></canvas>
      </div>
    </section>

    <!-- Bottom Telemetry Strip (matching screenshot!) -->
    <footer class="status-strip">
      <span id="stripStage">SYLVA RIDGE <strong>T1</strong></span>
      <span id="stripMode">STEPS <strong>0</strong></span>
      <span id="stripHands">DEPTH <strong>10m</strong></span>
      <span id="stripTime">CLEARED <strong>0 / 15</strong></span>
    </footer>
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

const expeditionCanvas = document.querySelector('#expeditionCanvas');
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
const keyPouch = document.querySelector('#keyPouch');
const btnPulse = document.querySelector('#btnPulse');
const pulseLabel = document.querySelector('#pulseLabel');
const btnHub = document.querySelector('#btnHub');
const btnReset = document.querySelector('#btnReset');
const btnInputMode = document.querySelector('#btnInputMode');
const btnMute = document.querySelector('#btnMute');
const btnToggleCam = document.querySelector('#btnToggleCam');
const expeditionOverlay = document.querySelector('#expeditionOverlay');
const expeditionDock = document.querySelector('#expeditionDock');
const btnFootLeft = document.querySelector('#btnFootLeft');
const btnFootRight = document.querySelector('#btnFootRight');
const walkGuideText = document.querySelector('#walkGuideText');
const indLeft = document.querySelector('#indLeft');
const indRight = document.querySelector('#indRight');
const gateBadgesLayer = document.querySelector('#gateBadgesLayer');
const dockLine = document.querySelector('#dockLine');
const dockTitle = document.querySelector('#dockTitle');
const dockBtnCam = document.querySelector('#dockBtnCam');
const dockBtnMouse = document.querySelector('#dockBtnMouse');
const dockBtnReset = document.querySelector('#dockBtnReset');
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
const expedition = new ForestExpeditionScene(expeditionCanvas, stageManager.stages);

let preferredMode = 'camera'; // 'camera' | 'mouse'
let inputMode = 'idle'; // 'idle' | 'camera' | 'mouse'
let inHub = true;
let lastFrameTime = performance.now();
let lastStageState = 'playing';
let flareCooldown = 0;
let nextFoot = 'left'; // 'left' | 'right' alternating desk-tap walking!
let pendingAutoEnterIdx = null;
let autoEnterTimer = null;

// Create floating 3D-tracked badge button for each gate
const gateBadgeButtons = stageManager.stages.map((st, idx) => {
  const btn = document.createElement('button');
  btn.className = 'gate-badge';
  btn.dataset.index = String(idx);
  btn.addEventListener('click', () => {
    if (!stageManager.isStageUnlocked(idx)) return;
    walkAndOpenStage(idx);
  });
  gateBadgesLayer.appendChild(btn);
  return btn;
});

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

function renderKeyPouch() {
  const allKeys = Object.values(KEYS);
  keyPouch.innerHTML = allKeys
    .map((k) => {
      const owned = stageManager.collectedKeys.has(k.id);
      return `<span class="key-chip ${owned ? 'owned' : ''}" title="${k.desc}">🗝️ ${owned ? k.name : '未取得'}</span>`;
    })
    .join('');
}

function renderExpeditionDock() {
  const clearedCount = stageManager.clearedIds.size;
  const total = stageManager.stages.length;
  const nextIdx = stageManager.getNextPlayableIndex();
  const nextSt = stageManager.stages[nextIdx];
  const allCleared = clearedCount >= total;

  dockTitle.textContent = allCleared
    ? `LABYRINTH CLEARED // 翡翠齒輪迷宮全數征服（${total} / ${total}）`
    : `${nextSt.act} // 進度 ${clearedCount} / ${total} · 鑰匙 ${stageManager.collectedKeys.size} / 3`;

  dockBtnCam.classList.toggle('active', preferredMode === 'camera');
  dockBtnMouse.classList.toggle('active', preferredMode === 'mouse');

  dockLine.innerHTML = stageManager.stages
    .map((st, idx) => {
      const cleared = stageManager.clearedIds.has(st.id);
      const unlocked = stageManager.isStageUnlocked(idx);
      const isNext = !allCleared && idx === nextIdx;
      const kindCls = st.kind === 'chest' ? 'chest' : st.kind === 'boss' ? 'boss' : '';
      const cls = cleared ? 'cleared' : isNext ? 'current' : unlocked ? '' : 'locked';
      const icon = cleared
        ? '✓'
        : !unlocked
          ? (st.kind === 'chest' ? '🎁' : st.kind === 'boss' ? '🏛️' : '🔒')
          : st.kind === 'chest'
            ? '🎁'
            : st.kind === 'boss'
              ? '🗝️'
              : st.id;
      return `
        <div class="dock-node-wrap ${cls}">
          <button
            class="dock-node ${kindCls} ${cls}"
            data-index="${idx}"
            ${unlocked ? '' : 'disabled'}
            title="${st.act}｜${st.name}"
          >
            ${icon}
          </button>
          <span class="dock-node-label">${st.id}</span>
        </div>
      `;
    })
    .join('');

  dockLine.querySelectorAll('.dock-node:not(:disabled)').forEach((btn) => {
    btn.addEventListener('click', () => {
      walkAndOpenStage(Number(btn.dataset.index));
    });
  });

  // Update floating 3D gate/chest badge labels
  gateBadgeButtons.forEach((btn, idx) => {
    const st = stageManager.stages[idx];
    const cleared = stageManager.clearedIds.has(st.id);
    const unlocked = stageManager.isStageUnlocked(idx);
    const isNext = !allCleared && idx === nextIdx;
    btn.disabled = !unlocked;
    btn.className = `gate-badge ${cleared ? 'cleared' : isNext ? 'current' : unlocked ? '' : 'locked'}`;
    const shortName = st.name.replace(/^[^：]+：/, '');
    const prefix = st.kind === 'chest' ? '🎁' : st.kind === 'boss' ? '🏛️' : '◈';
    btn.textContent = cleared
      ? `✓ ${st.id} ${shortName}`
      : isNext
        ? `${prefix} ${st.id} ${shortName}`
        : `🔒 ${st.id}`;
  });

  renderKeyPouch();
}

function updateWalkGuideUI() {
  const nextIdx = stageManager.getNextPlayableIndex();
  const nextStage = stageManager.stages[nextIdx];
  const allCleared = stageManager.clearedIds.size >= stageManager.stages.length;
  const remaining = expedition.getRemainingStepsToGate(nextIdx);
  const atGate = remaining === 0;

  btnFootLeft.classList.toggle('active', !atGate && nextFoot === 'left');
  btnFootRight.classList.toggle('active', !atGate && nextFoot === 'right');
  indLeft.classList.toggle('lit', !atGate && nextFoot === 'left');
  indRight.classList.toggle('lit', !atGate && nextFoot === 'right');

  if (allCleared) {
    walkGuideText.innerHTML = '全部古林閘門已開啟！點擊任一節點重玩';
    indLeft.classList.remove('lit');
    indRight.classList.remove('lit');
    return;
  }

  if (atGate) {
    btnFootLeft.classList.add('active');
    btnFootRight.classList.add('active');
    indLeft.classList.add('lit');
    indRight.classList.add('lit');
    walkGuideText.innerHTML = `已抵達 <strong>${nextStage.id}</strong>！食指對空氣輕點或點滑鼠 <strong>進入開鎖</strong>`;
    return;
  }

  const fingerPrompt = nextFoot === 'left'
    ? '<strong>左食指 / 滑鼠左鍵</strong>'
    : '<strong>右食指 / 滑鼠右鍵</strong>';
  walkGuideText.innerHTML = `輪流按 ${fingerPrompt} 往前跨出一步（距離 ${nextStage.id} 剩 ${remaining} 步）`;
}

function triggerFootStep(side) {
  if (!inHub) return;
  const nextIdx = stageManager.getNextPlayableIndex();
  const allCleared = stageManager.clearedIds.size >= stageManager.stages.length;

  // If already right in front of the locked gate, tapping enters the mechanical lock!
  if (!allCleared && expedition.getRemainingStepsToGate(nextIdx) === 0) {
    audio.play('snap');
    enterStage(nextIdx);
    return;
  }

  if (side !== nextFoot) {
    // Gentle reminder if player pressed the same side twice in a row (never walks backward!)
    termHint.textContent = `輪到【${nextFoot === 'left' ? '左手食指 / 滑鼠左鍵' : '右手食指 / 滑鼠右鍵'}】喔！（左右輪流往前走）`;
    return;
  }

  const moved = expedition.advanceOneStep(side, nextIdx);
  if (moved) {
    audio.play('step');
    nextFoot = side === 'left' ? 'right' : 'left';
    const footBtn = side === 'left' ? btnFootLeft : btnFootRight;
    footBtn.classList.add('stepped');
    setTimeout(() => footBtn.classList.remove('stepped'), 130);

    // If this step brings the adventurer right up to the gate/chest, auto-enter on arrival!
    if (!allCleared && expedition.targetT >= expedition.getStandT(nextIdx) - 0.004) {
      pendingAutoEnterIdx = nextIdx;
    }

    updateWalkGuideUI();
    updateExpeditionTerminal();
  }
}

function updateExpeditionTerminal() {
  const nextIdx = stageManager.getNextPlayableIndex();
  const nextStage = stageManager.stages[nextIdx];
  const allCleared = stageManager.clearedIds.size >= stageManager.stages.length;
  const remaining = expedition.getRemainingStepsToGate(nextIdx);

  termSector.textContent = `SYLVA-AI // ${nextStage.act}`;
  if (allCleared) {
    termBriefing.textContent = `【翡翠齒輪迷宮】全部考驗、寶箱與三座大關皆已解開！你可以點擊任一節點重溫。`;
    termHint.textContent = `點擊下方路線節點或 3D 閘門即可重玩任意關卡。`;
  } else if (remaining > 0) {
    termBriefing.textContent = nextStage.storyEnter;
    termHint.textContent = `距離【${nextStage.id}】剩 ${remaining} 步 — 左右手食指對空氣輕點（或滑鼠左→右鍵）往前走！（輪到：${nextFoot === 'left' ? '左食指/左鍵' : '右食指/右鍵'}）`;
  } else {
    termBriefing.textContent = nextStage.storyEnter;
    const actionWord = nextStage.kind === 'chest' ? '打開藤蔓寶箱' : nextStage.kind === 'boss' ? '插入鑰匙挑戰大關' : '開始開鎖考驗';
    termHint.textContent = `已抵達【${nextStage.name}】！食指輕點、點滑鼠左右鍵或點擊目標即可${actionWord}！`;
  }
  clearedText.textContent = `${stageManager.clearedIds.size} / ${stageManager.stages.length}`;
  renderKeyPouch();
  updateWalkGuideUI();
}

function openHub({ startFromClearedIndex = null } = {}) {
  inHub = true;
  pendingAutoEnterIdx = null;
  if (autoEnterTimer) {
    clearTimeout(autoEnterTimer);
    autoEnterTimer = null;
  }
  expedition.active = true;
  modalBackdrop.hidden = true;
  stageCanvas.classList.add('hidden');
  expeditionOverlay.hidden = false;
  expeditionDock.hidden = false;
  btnHub.classList.add('active');

  const nextIdx = stageManager.getNextPlayableIndex();
  expedition.syncProgress(stageManager.clearedIds, nextIdx, { startFromClearedIndex });
  renderExpeditionDock();
  updateExpeditionTerminal();
}

function walkAndOpenStage(index) {
  if (!stageManager.isStageUnlocked(index)) return;
  audio.play('tick');
  expedition.walkToStage(index, () => {
    enterStage(index);
  });
  if (inHub) updateExpeditionTerminal();
}

async function enterStage(index) {
  stageManager.loadStage(index);
  lastStageState = 'playing';
  syncStageUI();
  modalBackdrop.hidden = true;

  if (preferredMode === 'camera' && inputMode !== 'camera') {
    termHint.textContent = '正在啟動 Webcam 與 MediaPipe 手部模型…';
    const ok = await startCameraMode();
    if (!ok) {
      updateExpeditionTerminal();
      return;
    }
  } else if (preferredMode === 'mouse' && inputMode !== 'mouse') {
    startMouseMode();
  }

  inHub = false;
  // Pause 3D render loop while actively hand-tracking so MediaPipe GPU runs at maximum FPS
  expedition.active = false;
  stageCanvas.classList.remove('hidden');
  expeditionOverlay.hidden = true;
  expeditionDock.hidden = true;
  btnHub.classList.remove('active');
  renderer.resize();
}

function syncStageUI() {
  const st = stageManager.currentStage;
  termSector.textContent = `SYLVA-AI // ${st.sector}`;
  termBriefing.textContent = st.briefing;
  stripStage.innerHTML = `STAGE <strong>${st.id} · ${st.name}</strong>`;
  stripMode.innerHTML = `MODE <strong>${st.requiredHands === 1 ? '1-HAND' : '2-HANDS'}</strong>`;
  clearedText.textContent = `${stageManager.clearedIds.size} / ${stageManager.stages.length}`;
  renderKeyPouch();
}

function showStageClearModal(allClear) {
  const clearedIdx = stageManager.stageIndex;
  const st = stageManager.currentStage;
  const awardedKey = stageManager.lastAwardedKey;

  if (allClear) {
    modalEyebrow.textContent = 'EPILOGUE // SYLVA LABYRINTH CONQUERED';
    modalTitle.textContent = '聖樹核心甦醒・迷宮全破！';
  } else if (st.kind === 'chest') {
    modalEyebrow.textContent = `TREASURE OPENED // ${st.sector}`;
    modalTitle.textContent = `🎁 寶箱開啟！獲得秘鑰`;
  } else if (st.kind === 'boss') {
    modalEyebrow.textContent = `BOSS GATE BREACHED // ${st.sector}`;
    modalTitle.textContent = `🏛️ ${st.name} 突破成功！`;
  } else {
    modalEyebrow.textContent = `TRIAL PASSED // ${st.sector}`;
    modalTitle.textContent = `${st.name} 通過！`;
  }

  const keyBanner = awardedKey
    ? `<div class="reward-key-banner">🗝️ 獲得關鍵道具：【${awardedKey.name}】</div><br/>`
    : '';

  modalDesc.innerHTML = `${keyBanner}${st.storyClear}<br/><br/>通關時間：<strong>${formatTime(stageManager.stageElapsed)}</strong>`;

  modalActions.innerHTML = allClear
    ? `<button class="btn-primary" id="btnBackToHub">回到主介面</button><button class="btn-secondary" id="btnReplayAll">從頭再玩一次</button>`
    : `<button class="btn-primary" id="btnBackToHub">回到主介面</button><button class="btn-secondary" id="btnReplayStage">再玩一次</button>`;

  modalBackdrop.hidden = false;

  document.querySelector('#btnBackToHub')?.addEventListener('click', () => {
    openHub({ startFromClearedIndex: clearedIdx });
  });
  document.querySelector('#btnReplayStage')?.addEventListener('click', () => {
    stageManager.resetCurrentStage();
    lastStageState = 'playing';
    syncStageUI();
    modalBackdrop.hidden = true;
  });
  document.querySelector('#btnReplayAll')?.addEventListener('click', () => {
    stageManager.resetAllProgress();
    expedition.stepsCount = 0;
    const startT = Math.max(0.02, expedition.gateTs[0] - expedition.standOffsetT - expedition.stepStrideT * 2.5);
    expedition.currentT = startT;
    expedition.targetT = startT;
    nextFoot = 'left';
    openHub();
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
    renderExpeditionDock();
    if (inHub) updateWalkGuideUI();
    return true;
  } catch (err) {
    console.error(err);
    camPlaceholder.hidden = false;
    camPlaceholder.innerHTML = `無法啟動鏡頭<br/>可切換滑鼠模擬`;
    alert(`無法啟動 Webcam：${err.message}\n你也可以切換「滑鼠模擬」試玩所有關卡。`);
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
  renderExpeditionDock();
}

// 3D Expedition pointer hover & left/right mouse-button stepping (forward only, never backward!)
expeditionCanvas.addEventListener('mousemove', (e) => {
  if (!inHub) return;
  const hitIdx = expedition.setPointer(e.clientX, e.clientY);
  expeditionCanvas.style.cursor =
    hitIdx !== -1 && stageManager.isStageUnlocked(hitIdx) ? 'pointer' : 'default';
});

expeditionCanvas.addEventListener('contextmenu', (e) => {
  if (inHub) e.preventDefault();
});

expeditionCanvas.addEventListener('mousedown', (e) => {
  if (!inHub) return;
  if (e.button === 0) {
    // Left mouse button -> Left step forward (never steps backward)
    triggerFootStep('left');
  } else if (e.button === 2) {
    // Right mouse button -> Right step forward (never steps backward)
    e.preventDefault();
    triggerFootStep('right');
  }
});

btnFootLeft.addEventListener('contextmenu', (e) => e.preventDefault());
btnFootRight.addEventListener('contextmenu', (e) => e.preventDefault());
btnFootLeft.addEventListener('mousedown', (e) => {
  e.stopPropagation();
  if (e.button === 0) triggerFootStep('left');
  else if (e.button === 2) triggerFootStep('right');
});
btnFootRight.addEventListener('mousedown', (e) => {
  e.stopPropagation();
  if (e.button === 2 || e.button === 0) triggerFootStep('right');
});
camPlaceholder.addEventListener('click', () => {
  if (inputMode !== 'camera') startCameraMode();
});

// Mouse & keyboard listeners for lock simulation mode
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
  if (inHub && !e.repeat) {
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
      triggerFootStep('left');
      return;
    }
    if (e.code === 'KeyD' || e.code === 'ArrowRight') {
      triggerFootStep('right');
      return;
    }
  }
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
dockBtnCam.addEventListener('click', () => {
  preferredMode = 'camera';
  startCameraMode();
});

dockBtnMouse.addEventListener('click', () => {
  startMouseMode();
});

dockBtnReset.addEventListener('click', () => {
  if (confirm('確定要重置所有破關進度，讓冒險家回到起點嗎？')) {
    stageManager.resetAllProgress();
    expedition.stepsCount = 0;
    const startT = Math.max(0.02, expedition.gateTs[0] - expedition.standOffsetT - expedition.stepStrideT * 2.5);
    expedition.currentT = startT;
    expedition.targetT = startT;
    nextFoot = 'left';
    openHub();
  }
});

btnHub.addEventListener('click', () => {
  if (!inHub) openHub();
});

btnReset.addEventListener('click', () => {
  if (inHub) {
    expedition.fireFlare();
    audio.play('pulse');
    return;
  }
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
  if (inHub) {
    if (flareCooldown <= 0) {
      flareCooldown = 5.0;
      expedition.fireFlare();
      audio.play('pulse');
      termHint.textContent = '已施放森林照明彈！迷霧前方的古林閘門已暫時照亮。';
    }
    return;
  }
  if (stageManager.triggerPulse()) {
    audio.play('pulse');
    renderer.triggerPulseWave();
  }
});

window.addEventListener('resize', () => {
  renderer.resize();
  expedition.resize();
});

// Main Loop
function tick(now) {
  const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
  lastFrameTime = now;

  if (flareCooldown > 0) flareCooldown = Math.max(0, flareCooldown - dt);

  let hands = gestureEngine.getSnapshot();
  if (inputMode === 'camera') {
    const det = tracker.detect(videoEl, now);
    if (det.updated) {
      hands = gestureEngine.updateFromLandmarks(det, dt);
    }
  } else if (inputMode === 'mouse') {
    hands = gestureEngine.updateFromMouse(mouseState);
  }

  if (inHub) {
    // Desk-tapping walk controls with Left & Right index fingers!
    if (inputMode === 'camera') {
      if (hands.left.tapJustTriggered) triggerFootStep('left');
      else if (hands.right.tapJustTriggered) triggerFootStep('right');
    }

    const wasWalking = expedition.isWalking;
    expedition.update(dt);
    if (wasWalking && !expedition.isWalking) {
      updateExpeditionTerminal();
      if (pendingAutoEnterIdx !== null) {
        const idxToEnter = pendingAutoEnterIdx;
        pendingAutoEnterIdx = null;
        audio.play('snap');
        autoEnterTimer = setTimeout(() => {
          autoEnterTimer = null;
          if (inHub) enterStage(idxToEnter);
        }, 260);
      }
    }

    // Project 3D anchors onto compact side-by-side L / R footprints
    const anchors = expedition.getProjectedAnchors();
    const allCleared = stageManager.clearedIds.size >= stageManager.stages.length;
    if (anchors.footprint.visible && !allCleared) {
      btnFootLeft.style.display = 'block';
      btnFootLeft.style.left = `${anchors.footprint.x - 24}px`;
      btnFootLeft.style.top = `${anchors.footprint.y + 34}px`;

      btnFootRight.style.display = 'block';
      btnFootRight.style.left = `${anchors.footprint.x + 26}px`;
      btnFootRight.style.top = `${anchors.footprint.y + 44}px`;
    } else {
      btnFootLeft.style.display = 'none';
      btnFootRight.style.display = 'none';
    }

    anchors.gates.forEach((ga, idx) => {
      const btn = gateBadgeButtons[idx];
      // Show badge only for immediate nearby gate inside the clear viewport safe zone
      const distT = Math.abs(expedition.gateTs[idx] - expedition.currentT);
      const inSafeZone = ga.y > 145 && ga.y < window.innerHeight - 135;
      if (ga.visible && distT < 0.085 && inSafeZone) {
        btn.style.display = 'block';
        btn.style.left = `${ga.x}px`;
        btn.style.top = `${ga.y}px`;
      } else {
        btn.style.display = 'none';
      }
    });

    // Bottom status bar in Explorer style (matching screenshot!)
    const nextStage = stageManager.stages[stageManager.getNextPlayableIndex()];
    stripStage.innerHTML = `FOREST RIDGE <strong>${nextStage.id}</strong>`;
    stripMode.innerHTML = `STEPS <strong>${expedition.stepsCount}</strong>`;
    stripHands.innerHTML = `DEPTH <strong>${expedition.getDistanceMeters()}m</strong>`;
    stripTime.innerHTML = `CLEARED <strong>${stageManager.clearedIds.size} / ${stageManager.stages.length}</strong>`;

    // Telemetry bars show lantern energy / forest echo while exploring
    const litCount = Math.max(2, Math.round((stageManager.clearedIds.size / stageManager.stages.length) * 10));
    tensionSegments.forEach((seg, idx) => seg.classList.toggle('lit', idx < litCount));
    renderer.renderWaveform(expedition.isWalking ? 0.72 : 0.45, expedition.isWalking ? 0.6 : 0.2);
    if (inputMode === 'camera') renderer.renderHandCam(hands, true);

    if (flareCooldown > 0) {
      btnPulse.disabled = true;
      pulseLabel.textContent = `${Math.ceil(flareCooldown)}s`;
    } else {
      btnPulse.disabled = false;
      pulseLabel.textContent = 'FLARE';
    }
  } else {
    const telemetry = stageManager.update(dt, hands);

    for (const ev of telemetry.events ?? []) {
      audio.play(ev);
      if (ev === 'unlock') renderer.triggerBurst();
    }

    if (stageManager.stageState !== lastStageState) {
      lastStageState = stageManager.stageState;
      if (lastStageState === 'stage-clear' || lastStageState === 'all-clear') {
        syncStageUI();
        setTimeout(() => showStageClearModal(lastStageState === 'all-clear'), 650);
      }
    }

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

    renderer.renderMain(dt, stageManager, hands);
    if (inputMode === 'camera') renderer.renderHandCam(hands);
    renderer.renderWaveform(telemetry.resonance ?? 0.2, telemetry.tension ?? 0);
  }

  requestAnimationFrame(tick);
}

renderer.resize();
expedition.resize();
syncStageUI();
openHub();
requestAnimationFrame(tick);
