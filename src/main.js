import './style.css';
import { HandTracker } from './vision/handTracker.js';
import { GestureEngine } from './input/gestureEngine.js';
import { MazeControlInterpreter } from './input/mazeControls.js';
import { StageManager } from './game/stageManager.js';
import { ITEMS, SYLVA_CHATTER } from './game/mazeGraph.js';
import { AudioSynth } from './game/audioSynth.js';
import { StoryAudio } from './game/storyAudio.js';
import { VoiceDirector } from './game/voiceDirector.js';
import { VOICE_BY_ID, VOICE_PROFILES } from './game/voiceScript.js';
import { StageRenderer } from './ui/stageRenderer.js';
import { MiniMapRenderer } from './ui/miniMap.js';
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
  <div class="proverb-banner" id="proverbBanner"></div>

  <!-- 3D-Projected Markers: Footprints + Junction Branch Signs + Node Badges -->
  <div class="expedition-overlay" id="expeditionOverlay">
    <button class="footprint-btn left-foot active" id="btnFootLeft" title="左食指 / 滑鼠左鍵">${makeFootprintSvg('L')}</button>
    <button class="footprint-btn right-foot" id="btnFootRight" title="右食指 / 滑鼠右鍵">${makeFootprintSvg('R')}</button>
    <button class="branch-sign" id="btnBranchLeft" style="display:none">
      <div class="dir-title" id="branchLeftTitle">👈 往左轉（左食指×2）</div>
      <div class="dir-clue" id="branchLeftClue"></div>
    </button>
    <button class="branch-sign" id="btnBranchRight" style="display:none">
      <div class="dir-title" id="branchRightTitle">往右轉（右食指×2）👉</div>
      <div class="dir-clue" id="branchRightClue"></div>
    </button>
    <div id="nodeBadgesLayer"></div>
  </div>

  <!-- Compact Floating Expedition Guide & Controls -->
  <div class="expedition-dock" id="expeditionDock">
    <div class="walk-guide" id="walkGuide">
      <span class="finger-ind lit" id="indLeft">👈 左食指/左鍵</span>
      <span class="walk-guide-text" id="walkGuideText">左右手食指輪流對空氣輕點往前走</span>
      <span class="finger-ind" id="indRight">右食指/右鍵 👉</span>
      <button class="turn-back-pill" id="btnTurnBack" title="雙手食指同時敲兩下 / 按 S 鍵折返" hidden>↺ 折返(雙指×2)</button>
    </div>
    <div class="dock-bar">
      <div class="dock-top">
        <span id="dockTitle">SYLVA // 翡翠齒輪迷宮</span>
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
    <!-- Top-Left Story & Mission Terminal -->
    <section class="terminal-box interactive">
      <div class="terminal-head">
        <span><span class="dot"></span><span id="termSector">SYLVA-AI // 序章 · 九試煉林道</span></span>
        <span id="termSig">SIG 42dB</span>
      </div>
      <div class="terminal-body">
        <div id="termBriefing"></div>
        <div class="terminal-hint">&gt; <span id="termHint">提燈冒險家已就位，準備出發…</span><span class="cursor-block"></span></div>
        <div class="voice-caption" id="voiceCaptionHub" role="status" aria-live="polite" hidden></div>
      </div>
    </section>

    <!-- Top-Right Unlockable Fog-of-War Mini-Map (Unlocked via Apprentice Chest C0!) -->
    <section class="minimap-widget interactive" id="miniMapWidget" hidden>
      <div class="minimap-head">
        <span>🗺️ 森之羅盤地圖</span>
        <button class="mini-btn" id="btnToggleMap" title="收合/展開小地圖">−</button>
      </div>
      <div class="minimap-body">
        <canvas id="miniMapCanvas"></canvas>
      </div>
    </section>

    <!-- Top-Right Compact Controls -->
    <div class="top-actions">
      <button class="icon-btn" id="btnHub" title="回到 3D 森林迷宮">探險</button>
      <button class="icon-btn" id="btnReset" title="重置本關">重置</button>
      <button class="icon-btn" id="btnInputMode" title="切換鏡頭 / 滑鼠模擬">鏡頭</button>
      <button class="icon-btn" id="btnMute" title="全部聲音開關：英文語音、配樂與音效" aria-pressed="false">聲音</button>
      <button class="icon-btn" id="btnReplayVoice" title="重播上一句英文台詞">重播</button>
    </div>

    <!-- Bottom-Left FLARE / PULSE Button + Adventure Inventory Pouch -->
    <div class="bottom-left">
      <button class="pulse-btn" id="btnPulse" title="施放森林照明彈 / 脈衝掃描">✦</button>
      <span class="pulse-label" id="pulseLabel">FLARE</span>
      <div class="cleared-counter">
        <span class="diamond">◆</span>
        <span id="clearedText">0 / 17</span>
      </div>
      <div class="key-pouch" id="inventoryPouch"></div>
    </div>

    <!-- Bottom Status Strip -->
    <footer class="status-strip">
      <span id="stripStage">SYLVA <strong>START</strong></span>
      <span id="stripMode">STEPS <strong>0</strong></span>
      <span id="stripHands">DEPTH <strong>0m</strong></span>
      <span id="stripTime">CHESTS <strong>0 / 7</strong></span>
    </footer>
  </div>

  <!-- Bottom-Right Hand Cam PiP + Telemetry (top-level so it floats visibly above Gesture Tutorial!) -->
  <section class="handcam-widget interactive" id="handcamWidget">
    <div class="handcam-head">
      <span><span class="live-dot"></span><span id="camModeLabel">HAND CAM · STANDBY</span></span>
      <button class="mini-btn" id="btnToggleCam" title="收合/展開鏡頭">−</button>
    </div>
    <div class="handcam-viewport">
      <video id="webcam" autoplay playsinline muted></video>
      <canvas id="camCanvas"></canvas>
      <div class="cam-placeholder" id="camPlaceholder">點此啟動 Webcam<br/>雙手食指對空氣輕點走路</div>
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

  <!-- Opening Prologue & Live 4-Step Gesture Tutorial Overlay -->
  <div class="intro-overlay" id="introOverlay" hidden>
    <div class="intro-card" id="introPrologueView">
      <p class="intro-eyebrow">PROLOGUE // 翡翠齒輪心臟：森之鎖匠的試煉</p>
      <h1 class="intro-title">序幕：沉寂的古林脈動</h1>
      <div class="prologue-story">
        <p>七天前，地底那道持續了數百年的低沉脈動，毫無預警地停了。</p>
        <p>那是「翡翠齒輪心臟」的聲音——整座古林與山腳村莊賴以維生的根源。自心臟停擺那刻起，地底迷宮被狂亂生長的野生藤蔓吞沒，森林邊緣的樹葉開始泛灰，村莊的工坊也陷入死寂。身為前代「森之鎖匠」的師父，當晚便獨自提著工具箱走入地底檢修，從此音訊全無。</p>
        <p>村長議會的人說，師父大概是老糊塗了，沒修好機器反倒把自己困死在裡面；他們正準備派施工隊直接炸開入口。你不信。你拎起師父留下的舊油燈，將巴掌大的 SYLVA 導航儀扣在腰間，趁著夜霧最濃的時候，獨自踏進了那座被青苔與黑影籠罩的地底迷宮。</p>
      </div>
      <div class="modal-actions">
        <button class="btn-primary" id="btnPrologueCam">📷 啟動鏡頭・進入動作教學 →</button>
        <button class="btn-secondary" id="btnPrologueMouse">🖱️ 滑鼠模擬・進入操作教學 →</button>
      </div>
    </div>

    <div class="intro-card" id="introTutorialView" hidden>
      <p class="intro-eyebrow">SYLVA CALIBRATION // 出發前動作校準</p>
      <h1 class="intro-title">跟著完成 4 個核心動作即可出發</h1>
      <div class="tut-steps-bar" id="tutStepsBar">
        <div class="tut-step-pill active" data-step="0">1. 踏步前進</div>
        <div class="tut-step-pill" data-step="1">2. 捏合抓取</div>
        <div class="tut-step-pill" data-step="2">3. 左手握拳</div>
        <div class="tut-step-pill" data-step="3">4. 分岔與折返</div>
      </div>
      <div class="tut-stage-box">
        <div class="tut-icon" id="tutIcon">👆</div>
        <h2 class="tut-heading" id="tutHeading">步驟 1：左右食指交替點空氣往前走</h2>
        <p class="tut-desc" id="tutDesc"></p>
        <div class="tut-pips" id="tutPips"></div>
        <div class="tut-meter" id="tutMeter" hidden><div class="tut-meter-fill" id="tutMeterFill"></div></div>
        <div class="tut-live-status" id="tutLiveStatus">等待動作中…</div>
      </div>
      <div class="voice-caption" id="voiceCaptionIntro" role="status" aria-live="polite" hidden></div>
      <div class="tut-foot-row">
        <button class="btn-secondary" id="btnTutBackStory" style="min-width:120px; padding:10px 16px; font-size:13px;">← 重看序幕</button>
        <div class="modal-actions" id="tutFinishActions" hidden>
          <button class="btn-primary" id="btnEnterLabyrinth">✨ 踏入地底迷宮 →</button>
        </div>
      </div>
    </div>
  </div>

  <!-- Stage Clear / Reward / Epilogue Modal -->
  <div class="modal-backdrop" id="modalBackdrop" hidden>
    <div class="modal-card">
      <p class="modal-eyebrow" id="modalEyebrow">UNLOCKED</p>
      <h1 id="modalTitle">解鎖成功</h1>
      <div id="modalRewards"></div>
      <div id="modalDesc"></div>
      <div class="voice-caption" id="voiceCaptionModal" role="status" aria-live="polite" hidden></div>
      <div class="modal-actions" id="modalActions"></div>
      <div class="modal-hand-tip" id="modalHandTip">👆 用手指對準按鈕並「對空氣點一下 / 輕捏」（或停留 0.9 秒）即可按下</div>
    </div>
  </div>

  <!-- Holographic Finger Cursor for Pressing Modal Buttons Hands-Free -->
  <div class="modal-hand-cursor" id="modalHandCursor">
    <svg class="dwell-ring" viewBox="0 0 56 56">
      <circle id="dwellCircle" cx="28" cy="28" r="24" stroke-dasharray="151" stroke-dashoffset="151" />
    </svg>
  </div>
`;

const expeditionCanvas = document.querySelector('#expeditionCanvas');
const stageCanvas = document.querySelector('#stageCanvas');
const camCanvas = document.querySelector('#camCanvas');
const waveCanvas = document.querySelector('#waveCanvas');
const miniMapCanvas = document.querySelector('#miniMapCanvas');
const miniMapWidget = document.querySelector('#miniMapWidget');
const btnToggleMap = document.querySelector('#btnToggleMap');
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
const inventoryPouch = document.querySelector('#inventoryPouch');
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
const btnBranchLeft = document.querySelector('#btnBranchLeft');
const btnBranchRight = document.querySelector('#btnBranchRight');
const branchLeftTitle = document.querySelector('#branchLeftTitle');
const branchLeftClue = document.querySelector('#branchLeftClue');
const branchRightTitle = document.querySelector('#branchRightTitle');
const branchRightClue = document.querySelector('#branchRightClue');
const btnTurnBack = document.querySelector('#btnTurnBack');
const walkGuideText = document.querySelector('#walkGuideText');
const indLeft = document.querySelector('#indLeft');
const indRight = document.querySelector('#indRight');
const nodeBadgesLayer = document.querySelector('#nodeBadgesLayer');
const dockLine = document.querySelector('#dockLine');
const dockTitle = document.querySelector('#dockTitle');
const dockBtnCam = document.querySelector('#dockBtnCam');
const dockBtnMouse = document.querySelector('#dockBtnMouse');
const dockBtnReset = document.querySelector('#dockBtnReset');
const modalBackdrop = document.querySelector('#modalBackdrop');
const modalEyebrow = document.querySelector('#modalEyebrow');
const modalTitle = document.querySelector('#modalTitle');
const modalRewards = document.querySelector('#modalRewards');
const modalDesc = document.querySelector('#modalDesc');
const modalActions = document.querySelector('#modalActions');
const modalHandCursor = document.querySelector('#modalHandCursor');
const dwellCircle = document.querySelector('#dwellCircle');
const proverbBanner = document.querySelector('#proverbBanner');
const introOverlay = document.querySelector('#introOverlay');
const introPrologueView = document.querySelector('#introPrologueView');
const introTutorialView = document.querySelector('#introTutorialView');
const btnPrologueCam = document.querySelector('#btnPrologueCam');
const btnPrologueMouse = document.querySelector('#btnPrologueMouse');
const btnTutBackStory = document.querySelector('#btnTutBackStory');
const tutStepsBar = document.querySelector('#tutStepsBar');
const tutIcon = document.querySelector('#tutIcon');
const tutHeading = document.querySelector('#tutHeading');
const tutDesc = document.querySelector('#tutDesc');
const tutPips = document.querySelector('#tutPips');
const tutMeter = document.querySelector('#tutMeter');
const tutMeterFill = document.querySelector('#tutMeterFill');
const tutLiveStatus = document.querySelector('#tutLiveStatus');
const tutFinishActions = document.querySelector('#tutFinishActions');
const btnEnterLabyrinth = document.querySelector('#btnEnterLabyrinth');

const tracker = new HandTracker();
const gestureEngine = new GestureEngine();
const mazeControls = new MazeControlInterpreter();
const stageManager = new StageManager();
const audio = new AudioSynth();
const storyAudio = new StoryAudio({
  catalogue: VOICE_BY_ID,
  baseUrl: import.meta.env.BASE_URL,
  cacheKey: Object.values(VOICE_PROFILES)
    .map(({ voice, rate, pitch }) => `${voice}:${rate}:${pitch}`)
    .join('|'),
  onSubtitle: renderVoiceCaption,
});
const voiceDirector = new VoiceDirector(storyAudio);
const renderer = new StageRenderer(stageCanvas, camCanvas, waveCanvas);
const miniMap = new MiniMapRenderer(miniMapCanvas);
const expedition = new ForestExpeditionScene(expeditionCanvas);

let preferredMode = 'camera'; // 'camera' | 'mouse'
let inputMode = 'idle'; // 'idle' | 'camera' | 'mouse'
let inHub = true;
let lastFrameTime = performance.now();
let lastStageState = 'playing';
let flareCooldown = 0;
let nextFoot = 'left';
let autoEnterTimer = null;
let proverbTimer = null;
let junctionIdleSec = 0;
let junctionHintShown = false;
let lastLockpickWarnShown = 0;
let modalOpenedAt = 0;
let modalHoverBtn = null;
let modalDwellSec = 0;

// Opening Prologue & Interactive 4-Step Gesture Tutorial State
let introPhase = 'none'; // 'none' | 'prologue' | 'tutorial' | 'ready'
let tutStep = 0; // 0: walk (4 alternating taps), 1: pinch hold, 2: left fist hold, 3: turn-back (LR x 2), 4: done
let tutWalkCount = 0;
let tutNextFoot = 'left';
let tutHoldSec = 0;
let tutBackCount = 0;
let tutLastTap = { left: -9999, right: -9999 };
let tutLastPairTime = -9999;

function toggleSound() {
  audio.setMuted(!audio.muted);
  storyAudio.setMuted(audio.muted);
  btnMute.textContent = audio.muted ? '靜音' : '聲音';
  btnMute.classList.toggle('active', audio.muted);
  btnMute.setAttribute('aria-pressed', String(audio.muted));
  if (storyAudio.current) renderVoiceCaption(storyAudio.current.line, 'playing');
}

function renderVoiceCaption(line, state) {
  const hosts = ['voiceCaptionHub', 'voiceCaptionModal', 'voiceCaptionIntro'].map((id) => document.getElementById(id));
  for (const host of hosts) {
    host.hidden = true;
    host.replaceChildren();
    delete host.dataset.voiceId;
  }
  audio.setDucked(Boolean(line));
  if (!line) return;
  const host = introPhase === 'tutorial' || introPhase === 'ready'
    ? hosts[2] : modalBackdrop.hidden ? hosts[0] : hosts[1];
  const heading = document.createElement('strong');
  heading.textContent = `${VOICE_PROFILES[line.speaker].label}｜英文配音${audio.muted ? '（已靜音）' : ''}`;
  const subtitle = document.createElement('p');
  subtitle.className = 'voice-caption-zh';
  subtitle.textContent = line.trigger === 'lore'
    ? '英文朗讀中，中文全文請見上方文件。'
    : line.zh.replace(/^SYLVA[：:]\s*/, '').replace(/^「|」$/g, '');
  const transcript = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = '查看英文台詞';
  const english = document.createElement('p');
  english.lang = 'en';
  english.textContent = line.en;
  transcript.append(summary, english);
  const controls = document.createElement('div');
  controls.className = 'voice-caption-controls';
  for (const [label, action] of [
    ['重播這句', () => storyAudio.replay()],
    ['停止朗讀', () => storyAudio.stop()],
    [audio.muted ? '開啟聲音' : '全部靜音', toggleSound],
  ]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', action);
    controls.appendChild(button);
  }
  host.append(heading, subtitle, transcript, controls);
  if (state === 'unavailable') {
    const status = document.createElement('p');
    status.className = 'voice-caption-note';
    status.textContent = '語音暫時無法播放，請閱讀字幕；遊戲可繼續。';
    host.appendChild(status);
    console.warn(`Voice unavailable: ${line.id}`);
  }
  host.dataset.voiceId = line.id;
  host.hidden = false;
}

function speakCurrentNode() {
  const node = stageManager.nodeMap[expedition.atNodeId];
  voiceDirector.enterNode(node, {
    missing: node ? stageManager.getMissingItems(node.id).length > 0 : false,
    cleared: node ? stageManager.clearedIds.has(node.id) : false,
  });
}

function unlockGameAudio() {
  if (storyAudio.unlocked) return;
  audio._ensure();
  storyAudio.unlock();
  if (introPhase === 'none') speakCurrentNode();
}

document.addEventListener('pointerdown', unlockGameAudio, { capture: true, once: true });
document.addEventListener('keydown', unlockGameAudio, { capture: true, once: true });
document.addEventListener('visibilitychange', () => storyAudio.setSuspended(document.hidden));
window.addEventListener('pagehide', () => storyAudio.dispose());

function openIntroPrologue() {
  storyAudio.setScene('prologue');
  introPhase = 'prologue';
  introOverlay.hidden = false;
  introPrologueView.hidden = false;
  introTutorialView.hidden = true;
}

function startInteractiveTutorial() {
  introPhase = 'tutorial';
  tutStep = 0;
  tutWalkCount = 0;
  tutNextFoot = 'left';
  tutHoldSec = 0;
  tutBackCount = 0;
  tutLastTap = { left: -9999, right: -9999 };
  tutLastPairTime = -9999;
  introOverlay.hidden = false;
  introPrologueView.hidden = true;
  introTutorialView.hidden = false;
  tutFinishActions.hidden = true;
  renderTutorialStepUI();
}

function finishIntroAndStartGame() {
  introPhase = 'none';
  introOverlay.hidden = true;
  stageManager.introCompleted = true;
  stageManager._save();
  audio.play('unlock');
  openHub();
  speakCurrentNode();
}

function renderTutorialStepUI() {
  const isCam = inputMode === 'camera';
  voiceDirector.tutorial(tutStep, isCam ? 'camera' : 'mouse');
  tutStepsBar.querySelectorAll('.tut-step-pill').forEach((el) => {
    const idx = Number(el.dataset.step);
    el.classList.toggle('done', idx < tutStep);
    el.classList.toggle('active', idx === tutStep);
  });

  if (tutStep === 0) {
    tutIcon.textContent = '👣';
    tutHeading.textContent = '步驟 1／4：往前走路（左右交替踏步）';
    tutDesc.textContent = isCam
      ? '舉起雙手對準右下角鏡頭，用「左手食指 → 右手食指」輪流對空氣輕點 4 下！'
      : '用滑鼠「左鍵 → 右鍵」輪流點擊畫面 4 下，練習往前踏步！';
    tutMeter.hidden = true;
    tutPips.hidden = false;
    const seq = ['👈 左', '👉 右', '👈 左', '👉 右'];
    tutPips.innerHTML = seq
      .map(
        (label, i) =>
          `<span class="tut-pip ${i < tutWalkCount ? 'done' : i === tutWalkCount ? 'current' : ''}">${i < tutWalkCount ? '✓ ' : ''}${label}</span>`,
      )
      .join('');
    tutLiveStatus.textContent = `目前進度：${tutWalkCount} / 4 步 — 請點【${tutNextFoot === 'left' ? (isCam ? '左手食指' : '滑鼠左鍵') : (isCam ? '右手食指' : '滑鼠右鍵')}】`;
  } else if (tutStep === 1) {
    tutIcon.textContent = '🤏';
    tutHeading.textContent = '步驟 2／4：捏合抓取（開鎖基本動作）';
    tutDesc.textContent = isCam
      ? '用任一隻手將「拇指與食指捏合」並維持半秒，這是抓住滑軌、轉盤與鑰匙的核心手勢！'
      : '按住「滑鼠左鍵」維持半秒，這是抓住滑軌、轉盤與鑰匙的操作！';
    tutPips.hidden = true;
    tutMeter.hidden = false;
    tutMeterFill.style.width = `${Math.round(Math.min(1, tutHoldSec / 0.45) * 100)}%`;
    tutLiveStatus.textContent = isCam ? '請將拇指與食指捏合在一起…' : '請按住滑鼠左鍵不放…';
  } else if (tutStep === 2) {
    tutIcon.textContent = '✊';
    tutHeading.textContent = '步驟 3／4：左手握拳施力（雙手鎖張力）';
    tutDesc.textContent = isCam
      ? '舉起「左手」並握緊拳頭維持半秒！後面撬鎖、彈子鎖與煞車齒輪都會用到左手握拳。'
      : '按住鍵盤「空白鍵（Space）」維持半秒！後面雙手鎖會用空白鍵模擬左手握拳。';
    tutPips.hidden = true;
    tutMeter.hidden = false;
    tutMeterFill.style.width = `${Math.round(Math.min(1, tutHoldSec / 0.5) * 100)}%`;
    tutLiveStatus.textContent = isCam ? '請舉起畫面左側的手並握拳…' : '請按住鍵盤空白鍵（Space）…';
  } else if (tutStep === 3) {
    tutIcon.textContent = '↺';
    tutHeading.textContent = '步驟 4／4：迷宮分岔轉向與折返';
    tutDesc.innerHTML = isCam
      ? '在迷宮岔路口：<strong>左食指連敲 2 下＝往左轉</strong>、<strong>右食指連敲 2 下＝往右轉</strong>。<br/>現在請試著「<strong>雙手食指同時敲 2 下</strong>」練習原地折返！'
      : '在迷宮岔路口：<strong>左鍵連點 2 下＝往左轉</strong>、<strong>右鍵連點 2 下＝往右轉</strong>。<br/>現在請按一下鍵盤「<strong>S 鍵</strong>」（或滑鼠中鍵）練習折返！';
    tutMeter.hidden = true;
    tutPips.hidden = false;
    tutPips.innerHTML = isCam
      ? `<span class="tut-pip ${tutBackCount >= 1 ? 'done' : 'current'}">${tutBackCount >= 1 ? '✓ ' : ''}雙指齊敲 1</span>
         <span class="tut-pip ${tutBackCount >= 2 ? 'done' : tutBackCount === 1 ? 'current' : ''}">${tutBackCount >= 2 ? '✓ ' : ''}雙指齊敲 2</span>`
      : `<span class="tut-pip current">按 S 鍵 / 中鍵 折返</span>`;
    tutLiveStatus.textContent = isCam
      ? `雙手食指一起往下輕點 2 次（目前 ${tutBackCount} / 2）`
      : '按下鍵盤 S 鍵或滑鼠中鍵即可完成！';
  } else {
    introPhase = 'ready';
    modalOpenedAt = performance.now();
    modalDwellSec = 0;
    tutIcon.textContent = '✨';
    tutHeading.textContent = '動作校準完成！SYLVA 已同步你的雙手';
    tutDesc.textContent = '你已經掌握了踏步、捏合、握拳與迷宮轉向折返。提好油燈，踏進翡翠齒輪迷宮吧！';
    tutPips.hidden = true;
    tutMeter.hidden = true;
    tutLiveStatus.textContent = inputMode === 'camera'
      ? '👆 可以直接用手指對準下方按鈕輕點／停留按下！'
      : '點擊下方按鈕正式開始冒險！';
    tutFinishActions.hidden = false;
  }
}

function advanceTutorialStep() {
  audio.play('snap');
  tutStep += 1;
  tutHoldSec = 0;
  if (tutStep >= 4) {
    audio.play('unlock');
  }
  renderTutorialStepUI();
}

function handleTutorialTap(side, now) {
  if (introPhase !== 'tutorial') return;

  if (tutStep === 0) {
    if (side === tutNextFoot) {
      audio.play('step');
      tutWalkCount += 1;
      tutNextFoot = side === 'left' ? 'right' : 'left';
      if (tutWalkCount >= 4) {
        advanceTutorialStep();
      } else {
        renderTutorialStepUI();
      }
    } else {
      tutLiveStatus.textContent = `換另一邊喔！請點【${tutNextFoot === 'left' ? (inputMode === 'camera' ? '左手食指' : '滑鼠左鍵') : (inputMode === 'camera' ? '右手食指' : '滑鼠右鍵')}】`;
    }
    return;
  }

  if (tutStep === 3) {
    if (side === 'both') {
      tutBackCount += 1;
      audio.play('tick');
      if (tutBackCount >= 2) advanceTutorialStep();
      else renderTutorialStepUI();
      return;
    }
    const other = side === 'left' ? 'right' : 'left';
    const dtOther = now - tutLastTap[other];
    tutLastTap[side] = now;
    if (dtOther <= 260 && now - tutLastPairTime > 260) {
      tutLastPairTime = now;
      tutBackCount += 1;
      audio.play('tick');
      if (tutBackCount >= 2) advanceTutorialStep();
      else renderTutorialStepUI();
    }
  }
}

function updateTutorialLoop(dt, hands, now) {
  if (introPhase === 'ready') {
    // Allow pressing the "踏入地底迷宮" button hands-free with finger!
    updateModalHandPointer(dt, hands, now, tutFinishActions);
    return;
  }
  if (introPhase !== 'tutorial') return;

  if (inputMode === 'camera') {
    const lTap = hands.left.tapJustTriggered;
    const rTap = hands.right.tapJustTriggered;
    if (lTap && rTap) handleTutorialTap('both', now);
    else if (lTap) handleTutorialTap('left', now);
    else if (rTap) handleTutorialTap('right', now);
  }

  if (tutStep === 1) {
    const pinching = inputMode === 'camera'
      ? Boolean(hands.left.pinch || hands.right.pinch)
      : mouseState.down;
    if (pinching) {
      tutHoldSec += dt;
      tutMeterFill.style.width = `${Math.round(Math.min(1, tutHoldSec / 0.45) * 100)}%`;
      tutLiveStatus.textContent = '偵測到捏合！保持住…';
      if (tutHoldSec >= 0.45) advanceTutorialStep();
    } else if (tutHoldSec > 0) {
      tutHoldSec = Math.max(0, tutHoldSec - dt * 1.5);
      tutMeterFill.style.width = `${Math.round(Math.min(1, tutHoldSec / 0.45) * 100)}%`;
    }
  } else if (tutStep === 2) {
    const fisting = inputMode === 'camera'
      ? Boolean(hands.left.present && hands.left.fist)
      : mouseState.leftFist;
    if (fisting) {
      tutHoldSec += dt;
      tutMeterFill.style.width = `${Math.round(Math.min(1, tutHoldSec / 0.5) * 100)}%`;
      tutLiveStatus.textContent = '左手握拳張力已啟動！保持住…';
      if (tutHoldSec >= 0.5) advanceTutorialStep();
    } else if (tutHoldSec > 0) {
      tutHoldSec = Math.max(0, tutHoldSec - dt * 1.5);
      tutMeterFill.style.width = `${Math.round(Math.min(1, tutHoldSec / 0.5) * 100)}%`;
    }
  }
}

function updateModalHandPointer(dt, hands, now, actionContainer = modalActions) {
  const modalOpen = !modalBackdrop.hidden || (introPhase === 'ready' && !introOverlay.hidden);
  const hand = hands.primary;

  if (!modalOpen || inputMode !== 'camera' || !hand?.present) {
    modalHandCursor.style.display = 'none';
    if (modalHoverBtn) {
      modalHoverBtn.classList.remove('hand-hover');
      modalHoverBtn = null;
    }
    modalDwellSec = 0;
    return;
  }

  // Map hand cursor smoothly across the full viewport
  const px = hand.cursor.x * window.innerWidth;
  const py = hand.cursor.y * window.innerHeight;
  modalHandCursor.style.display = 'grid';
  modalHandCursor.style.left = `${px}px`;
  modalHandCursor.style.top = `${py}px`;

  // Hit-test all visible buttons inside target container (with generous 14px padding!)
  const buttons = Array.from(actionContainer.querySelectorAll('button'));
  let hitBtn = null;
  for (const btn of buttons) {
    const r = btn.getBoundingClientRect();
    if (px >= r.left - 14 && px <= r.right + 14 && py >= r.top - 14 && py <= r.bottom + 14) {
      hitBtn = btn;
      break;
    }
  }

  if (modalHoverBtn && modalHoverBtn !== hitBtn) {
    modalHoverBtn.classList.remove('hand-hover');
    modalDwellSec = 0;
  }
  modalHoverBtn = hitBtn;

  const readyToClick = now - modalOpenedAt > 650; // brief grace period right after modal appears
  const pressed = hand.pinchJustStarted || hand.tapJustTriggered;

  modalHandCursor.classList.toggle('hovering', Boolean(hitBtn));
  modalHandCursor.classList.toggle('pressing', Boolean(hitBtn && (hand.pinch || pressed)));

  if (hitBtn) {
    hitBtn.classList.add('hand-hover');
    if (readyToClick) {
      modalDwellSec += dt;
      const dwellFrac = Math.min(1, modalDwellSec / 0.9);
      dwellCircle.style.strokeDashoffset = String(151 * (1 - dwellFrac));

      if (pressed || modalDwellSec >= 0.9) {
        audio.play('snap');
        modalDwellSec = 0;
        hitBtn.classList.remove('hand-hover');
        modalHoverBtn = null;
        modalHandCursor.style.display = 'none';
        hitBtn.click();
        return;
      }
    } else {
      dwellCircle.style.strokeDashoffset = '151';
    }
  } else {
    modalDwellSec = 0;
    dwellCircle.style.strokeDashoffset = '151';
  }
}

function showProverbFlash(text) {
  if (!text) return;
  proverbBanner.textContent = `✦ 鎖匠箴言 ${text}`;
  proverbBanner.classList.add('show');
  if (proverbTimer) clearTimeout(proverbTimer);
  proverbTimer = setTimeout(() => {
    proverbBanner.classList.remove('show');
  }, 4600);
}

function openLoreReader(itemId) {
  const item = ITEMS[itemId];
  if (!item || !item.fullText) return;
  proverbBanner.classList.remove('show');
  clearTimeout(proverbTimer);
  const returnToRewards = !inHub && ['stage-clear', 'all-clear'].includes(stageManager.stageState);
  modalEyebrow.textContent = 'ARCHIVE // 收集品檢視';
  modalTitle.textContent = `${item.icon} ${item.name}`;
  modalRewards.innerHTML = `
    <div class="letter-box story-letter">
      <div class="letter-sub">${item.subtitle ?? ''}</div>
      ${item.fullText}
    </div>
  `;
  modalDesc.textContent = '';
  modalActions.innerHTML = `<button class="btn-primary" id="btnCloseLore">收起文件</button><button class="btn-secondary" id="btnReadLore">重播英文朗讀</button>`;
  modalOpenedAt = performance.now();
  modalDwellSec = 0;
  modalBackdrop.hidden = false;
  voiceDirector.lore(itemId);
  document.querySelector('#btnReadLore')?.addEventListener('click', () => voiceDirector.lore(itemId));
  document.querySelector('#btnCloseLore')?.addEventListener('click', () => {
    storyAudio.stop();
    modalBackdrop.hidden = true;
    if (returnToRewards) showStageClearModal(stageManager.stageState === 'all-clear', false);
  });
}

// Floating 3D badges for nearby nodes
const nodeBadgeMap = new Map();
for (const node of stageManager.nodes) {
  if (node.kind === 'start') continue;
  const btn = document.createElement('button');
  btn.className = 'gate-badge';
  btn.style.display = 'none';
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!inHub) return;
    if (expedition.atNodeId === node.id && stageManager.isPlayablePuzzleNode(node.id)) {
      attemptEnterPuzzle(node.id);
    }
  });
  nodeBadgesLayer.appendChild(btn);
  nodeBadgeMap.set(node.id, btn);
}

// Mouse fallback state for lock puzzles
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

function renderInventoryPouch() {
  const displayOrder = [
    'forest-compass',
    'firefly-wick',
    'mithril-pick',
    'watch-rubbing',
    'resonance-wedge',
    'brass-gear',
    'emerald-crystal',
    'emerald-key',
    'gear-key',
    'sanctum-key',
    'old-watch',
    'master-letter-1',
    'diary-1',
    'diary-2',
    'diary-3',
  ];
  const ownedList = displayOrder.filter((id) => stageManager.hasItem(id)).map((id) => ITEMS[id]);

  if (ownedList.length === 0) {
    inventoryPouch.innerHTML = `<span class="key-chip">行囊：尚無道具</span>`;
  } else {
    inventoryPouch.innerHTML = ownedList
      .map((item) => {
        const readable = Boolean(item.fullText);
        return `<button class="key-chip ${readable ? 'readable' : 'owned'}" data-item="${item.id}" title="${item.desc}">${item.icon} ${item.name}${readable ? ' ▸' : ''}</button>`;
      })
      .join('');
    inventoryPouch.querySelectorAll('button.readable').forEach((btn) => {
      btn.addEventListener('click', () => openLoreReader(btn.dataset.item));
    });
  }

  // Unlock Fog-of-War Mini-Map as soon as Forest Compass is obtained!
  const hasCompass = stageManager.hasItem('forest-compass');
  miniMapWidget.hidden = !hasCompass || !inHub;
  if (hasCompass && inHub) miniMap.resize();
}

function renderDockAndBadges() {
  const curNode = stageManager.nodeMap[expedition.atNodeId] ?? stageManager.currentNode;
  const clearedCount = stageManager.clearedIds.size;
  const totalPuzzles = stageManager.getTotalPuzzleCount();

  dockTitle.textContent = stageManager.getGameCompleted()
    ? `EPILOGUE // 翡翠齒輪心臟已甦醒！已破 ${clearedCount}/${totalPuzzles}`
    : `${curNode.act} // 已破解 ${clearedCount}/${totalPuzzles} · 寶箱 ${stageManager.getOpenedChestCount()}/${stageManager.getTotalChestCount()}`;

  dockBtnCam.classList.toggle('active', preferredMode === 'camera');
  dockBtnMouse.classList.toggle('active', preferredMode === 'mouse');

  // Show major progression nodes cleanly along the compact dock bar
  const dockNodes = stageManager.nodes.filter((n) => n.kind !== 'start' && n.kind !== 'junction');
  dockLine.innerHTML = dockNodes
    .map((n) => {
      const cleared = stageManager.clearedIds.has(n.id);
      const visited = stageManager.visitedIds.has(n.id);
      const isHere = expedition.atNodeId === n.id || expedition.toNodeId === n.id;
      const kindCls = n.kind === 'chest' ? 'chest' : n.kind === 'boss' ? 'boss' : n.kind === 'repair' ? 'repair' : '';
      const stateCls = cleared ? 'cleared' : isHere ? 'current' : visited ? '' : 'locked';
      const icon = cleared
        ? '✓'
        : n.kind === 'chest'
          ? '🎁'
          : n.kind === 'repair'
            ? '🔧'
            : n.kind === 'boss'
              ? '🏛️'
              : n.id;
      return `
        <div class="dock-node-wrap ${stateCls}">
          <button
            class="dock-node ${kindCls} ${stateCls}"
            data-id="${n.id}"
            ${visited || cleared ? '' : 'disabled'}
            title="${n.act}｜${n.name}"
          >${icon}</button>
          <span class="dock-node-label">${n.id}</span>
        </div>
      `;
    })
    .join('');

  // Clicking a previously visited node teleports adventurer there for convenient replay/navigation!
  dockLine.querySelectorAll('.dock-node:not(:disabled)').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      expedition.placeAtNode(id, stageManager);
      stageManager.markVisited(id);
      mazeControls.reset();
      updateHubUI();
      if (stageManager.isPlayablePuzzleNode(id)) {
        attemptEnterPuzzle(id);
      }
    });
  });

  // Update floating 3D badges
  for (const [id, btn] of nodeBadgeMap.entries()) {
    const n = stageManager.nodeMap[id];
    const cleared = stageManager.clearedIds.has(id);
    const missing = stageManager.getMissingItems(id);
    const shortName = n.name.replace(/^[^：]+：/, '');
    const prefix = n.kind === 'chest' ? '🎁' : n.kind === 'repair' ? '🔧' : n.kind === 'boss' ? '🏛️' : n.kind === 'junction' ? '⑂' : '◈';
    btn.className = `gate-badge ${cleared ? 'cleared' : missing.length > 0 ? 'locked' : 'current'}`;
    btn.textContent = cleared
      ? `✓ ${id} ${shortName}`
      : missing.length > 0
        ? `🔒 ${id} 缺${missing[0].name}`
        : `${prefix} ${id} ${shortName}`;
  }

  clearedText.textContent = `${clearedCount} / ${totalPuzzles}`;
  renderInventoryPouch();
}

function setHubBriefing(text, isStory = false) {
  termBriefing.textContent = text;
  termBriefing.classList.toggle('story-copy', isStory);
}

function updateHubUI() {
  const atId = expedition.atNodeId;
  const curNode = stageManager.nodeMap[atId];
  const isWalkingEdge = expedition.fromNodeId !== expedition.toNodeId;
  const atJunction = expedition.isAtJunction();
  const pending = mazeControls.getPendingStatus(performance.now());
  const canTurnBack = isWalkingEdge || Boolean(curNode?.back);
  const missing = curNode ? stageManager.getMissingItems(curNode.id) : [];
  const forwardTargetId = curNode ? stageManager.getForwardTarget(curNode.id) : null;

  btnTurnBack.hidden = !canTurnBack;
  btnTurnBack.classList.toggle('pending', pending?.type === 'back');
  btnTurnBack.textContent = pending?.type === 'back' ? '↺ 再齊敲一次折返 (1/2)' : '↺ 折返(雙指×2)';

  termSector.textContent = `SYLVA-AI // ${curNode?.act ?? '翡翠齒輪迷宮'}`;

  if (isWalkingEdge) {
    const dest = stageManager.nodeMap[expedition.toNodeId];
    const rem = expedition.getRemainingSteps();
    setHubBriefing(dest?.storyEnter ?? `正沿著迷宮通道前往 ${dest?.name ?? ''}…`, Boolean(dest?.storyEnter));
    termHint.textContent = `距離【${dest?.id}】剩 ${rem} 步 — 交替點左／右食指（或滑鼠左／右鍵）繼續前進！（雙指齊敲×2 可折返）`;
    const who = nextFoot === 'left' ? '<strong>左食指 / 左鍵</strong>' : '<strong>右食指 / 右鍵</strong>';
    walkGuideText.innerHTML = `按 ${who} 往前一步（往 ${dest?.id} 剩 ${rem} 步）`;
    indLeft.classList.toggle('lit', nextFoot === 'left');
    indRight.classList.toggle('lit', nextFoot === 'right');
    btnFootLeft.classList.toggle('active', nextFoot === 'left');
    btnFootRight.classList.toggle('active', nextFoot === 'right');
  } else if (atJunction) {
    setHubBriefing(curNode.storyEnter, true);
    if (pending?.type === 'left') {
      termHint.textContent = `已偵測左轉（1/2）！請再敲一次【左手食指 / 滑鼠左鍵】確認往左走！`;
      walkGuideText.innerHTML = `<strong>👈 再敲一下左食指/左鍵 → 往左轉！</strong>`;
    } else if (pending?.type === 'right') {
      termHint.textContent = `已偵測右轉（1/2）！請再敲一次【右手食指 / 滑鼠右鍵】確認往右走！`;
      walkGuideText.innerHTML = `<strong>👉 再敲一下右食指/右鍵 → 往右轉！</strong>`;
    } else {
      termHint.textContent = `遇到分岔路口！左手食指連敲 2 下往左轉、右手食指連敲 2 下往右轉、雙指齊敲 2 下折返！`;
      walkGuideText.innerHTML = `分岔路：<strong>左敲×2 往左</strong> ｜ <strong>右敲×2 往右</strong>`;
    }
    indLeft.classList.toggle('lit', pending?.type === 'left' || !pending);
    indRight.classList.toggle('lit', pending?.type === 'right' || !pending);
    branchLeftTitle.textContent = pending?.type === 'left' ? '👈 確認左轉 (1/2 再敲一次!)' : '👈 往左走（左食指×2）';
    branchRightTitle.textContent = pending?.type === 'right' ? '👉 確認右轉 (1/2 再敲一次!)' : '往右走（右食指×2）👉';
    branchLeftClue.textContent = curNode.leftClue ?? '';
    branchRightClue.textContent = curNode.rightClue ?? '';
    btnBranchLeft.classList.toggle('pending', pending?.type === 'left');
    btnBranchRight.classList.toggle('pending', pending?.type === 'right');
  } else if (missing.length > 0 && !stageManager.clearedIds.has(curNode.id)) {
    setHubBriefing(
      curNode.missingHint ?? `缺少關鍵道具：${missing.map((m) => `${m.name}：${m.desc}`).join('、')}`,
      Boolean(curNode.missingHint),
    );
    termHint.textContent = `請「雙手食指同時敲兩下」（或點下方 ↺ 折返鈕 / 按 S 鍵）回到岔路口探索另一條路！`;
    walkGuideText.innerHTML = `🔒 缺少 <strong>${missing.map((m) => `${m.icon}${m.name}`).join('、')}</strong> — 請<strong>雙指齊敲×2 折返</strong>`;
    indLeft.classList.add('lit');
    indRight.classList.add('lit');
  } else if (curNode.afterClearHint && stageManager.clearedIds.has(curNode.id)) {
    const returningToMainRoute = curNode.id === 'C3' && forwardTargetId === curNode.nextFallback;
    setHubBriefing(curNode.afterClearHint, true);
    termHint.textContent = returningToMainRoute
      ? '懷錶暗格仍缺共鳴楔；前進返回 J3，於岔路口右轉走主線，取得楔子後再折返。'
      : forwardTargetId
        ? '秘密通道已開啟！輪流點左／右食指（或滑鼠左右鍵）繼續前進。'
        : '這條死路已探索完畢，請雙手食指同時敲兩下折返。';
    walkGuideText.innerHTML = returningToMainRoute
      ? '缺少 <strong>根系共鳴楔</strong>：前進返回 J3 主線，右轉繼續'
      : forwardTargetId
        ? '✦ <strong>前方新通道已打開</strong>，繼續探索'
        : '✦ 秘密道具已取得，請<strong>雙指齊敲×2 折返</strong>';
    indLeft.classList.add('lit');
    indRight.classList.add('lit');
  } else if (stageManager.clearedIds.has(curNode.id) && forwardTargetId) {
    setHubBriefing(curNode.storyClear || `【${curNode.name}】已通過，前方通道已開啟。`, true);
    termHint.textContent = `已完成【${curNode.name}】，交替踏步繼續前進。`;
    walkGuideText.innerHTML = `✓ <strong>${curNode.name}</strong> 已通過，繼續探索前方通道`;
    indLeft.classList.toggle('lit', nextFoot === 'left');
    indRight.classList.toggle('lit', nextFoot === 'right');
  } else if (!curNode.next && stageManager.clearedIds.has(curNode.id)) {
    // Opened dead-end treasure chest or finished final sanctum!
    if (curNode.isFinal) {
      setHubBriefing(curNode.storyClear, true);
      termHint.textContent = `冒險圓滿通關！你可以四處折返重溫整座甦醒的翡翠森林迷宮。`;
      walkGuideText.innerHTML = `✨ 翡翠齒輪心臟已甦醒！`;
    } else {
      setHubBriefing('寶箱已經搜刮完畢，前方是死路石壁。', false);
      termHint.textContent = `「雙手食指同時敲兩下」（或點 ↺ 折返鈕 / 按 S 鍵）原路退回上一個岔路口！`;
      walkGuideText.innerHTML = `寶箱已開啟！請<strong>雙手食指齊敲×2</strong> 原路折返岔路口`;
    }
    indLeft.classList.add('lit');
    indRight.classList.add('lit');
  } else {
    setHubBriefing(curNode.storyEnter, true);
    const who = nextFoot === 'left' ? '<strong>左食指 / 左鍵</strong>' : '<strong>右食指 / 右鍵</strong>';
    termHint.textContent = `左右手食指輪流對空氣輕點（或滑鼠左→右鍵）往前走！（輪到：${nextFoot === 'left' ? '左食指/左鍵' : '右食指/右鍵'}）`;
    walkGuideText.innerHTML = `輪流按 ${who} 往前踏步探索`;
    indLeft.classList.toggle('lit', nextFoot === 'left');
    indRight.classList.toggle('lit', nextFoot === 'right');
    btnFootLeft.classList.toggle('active', nextFoot === 'left');
    btnFootRight.classList.toggle('active', nextFoot === 'right');
  }

  renderDockAndBadges();
}

function attemptEnterPuzzle(nodeId) {
  const node = stageManager.nodeMap[nodeId];
  if (!node || !stageManager.isPlayablePuzzleNode(nodeId)) return;

  const missing = stageManager.getMissingItems(nodeId);
  if (missing.length > 0 && !stageManager.clearedIds.has(nodeId)) {
    voiceDirector.enterNode(node, { missing: true });
    audio.play('warn');
    updateHubUI();
    return;
  }

  enterStage(nodeId);
}

// Auto-trigger when adventurer finishes walking onto any node!
expedition.onArriveNode = (nodeId) => {
  stageManager.markVisited(nodeId);
  mazeControls.reset();
  expedition.syncWorldState(stageManager);
  updateHubUI();

  const node = stageManager.nodeMap[nodeId];
  if (!node) return;
  speakCurrentNode();

  // Automatically enter uncleared trials, chests, repairs, and unlocked boss gates!
  if (stageManager.isPlayablePuzzleNode(nodeId) && !stageManager.clearedIds.has(nodeId)) {
    const missing = stageManager.getMissingItems(nodeId);
    if (missing.length > 0) {
      audio.play('warn');
      updateHubUI();
      return;
    }
    audio.play('snap');
    autoEnterTimer = setTimeout(() => {
      autoEnterTimer = null;
      if (inHub && expedition.atNodeId === nodeId) {
        enterStage(nodeId);
      }
    }, 280);
  }
};

function handleMazeTap(side) {
  if (!inHub) return;
  const now = performance.now();
  const atJunction = expedition.isAtJunction();
  const curNode = stageManager.nodeMap[expedition.atNodeId];
  const isDeadEnd = !curNode?.next && !atJunction;

  const { cmd } = mazeControls.registerTap(side, now, { atJunction, isDeadEnd });

  if (cmd === 'turn-left') {
    const target = expedition.chooseBranch('left', stageManager);
    if (target) {
      audio.play('snap');
      audio.play('step');
      nextFoot = 'right';
    }
    updateHubUI();
    return;
  }

  if (cmd === 'turn-right') {
    const target = expedition.chooseBranch('right', stageManager);
    if (target) {
      audio.play('snap');
      audio.play('step');
      nextFoot = 'left';
    }
    updateHubUI();
    return;
  }

  if (cmd === 'turn-back') {
    const backTarget = expedition.turnBack();
    if (backTarget && Math.random() < 0.45) storyAudio.speak('chatter_turn_back');
    if (backTarget) {
      audio.play('snap');
      audio.play('step');
      nextFoot = 'right';
      termHint.textContent = Math.random() < 0.45
        ? `SYLVA：${SYLVA_CHATTER.turnBack}`
        : `已轉身折返，正朝【${backTarget}】前進！`;
    } else {
      audio.play('warn');
      termHint.textContent = `已經在起點了，無法再往回退！`;
    }
    updateHubUI();
    return;
  }

  if (cmd === 'pending-left' || cmd === 'pending-right' || cmd === 'pending-back') {
    audio.play('tick');
    updateHubUI();
    return;
  }

  if (cmd === 'step-left' || cmd === 'step-right') {
    const stepSide = cmd === 'step-left' ? 'left' : 'right';
    if (stepSide !== nextFoot) {
      termHint.textContent = `輪到【${nextFoot === 'left' ? '左食指 / 滑鼠左鍵' : '右食指 / 滑鼠右鍵'}】往前跨步喔！（若要折返請雙指齊敲兩下）`;
      return;
    }

    const res = expedition.stepForward(stepSide, stageManager);
    if (res.status === 'stepped') {
      audio.play('step');
      nextFoot = stepSide === 'left' ? 'right' : 'left';
      const footBtn = stepSide === 'left' ? btnFootLeft : btnFootRight;
      footBtn.classList.add('stepped');
      setTimeout(() => footBtn.classList.remove('stepped'), 130);
    } else if (res.status === 'interact' && res.node) {
      attemptEnterPuzzle(res.node.id);
    } else if (res.status === 'dead-end') {
      audio.play('tick');
    }
    updateHubUI();
  }
}

function openHub() {
  storyAudio.stop();
  inHub = true;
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
  mazeControls.reset();

  expedition.syncWorldState(stageManager);
  updateHubUI();
}

async function enterStage(nodeId) {
  if (!stageManager.loadPuzzle(nodeId)) return;
  lastStageState = 'playing';
  syncPuzzleUI();
  modalBackdrop.hidden = true;

  if (preferredMode === 'camera' && inputMode !== 'camera') {
    termHint.textContent = '正在啟動 Webcam 與 MediaPipe 手部模型…';
    const ok = await startCameraMode();
    if (!ok) {
      updateHubUI();
      return;
    }
  } else if (preferredMode === 'mouse' && inputMode !== 'mouse') {
    startMouseMode();
  }

  inHub = false;
  expedition.active = false;
  stageCanvas.classList.remove('hidden');
  expeditionOverlay.hidden = true;
  expeditionDock.hidden = true;
  miniMapWidget.hidden = true;
  btnHub.classList.remove('active');
  renderer.resize();
  voiceDirector.enterNode(stageManager.nodeMap[nodeId]);
  if (storyAudio.current) renderVoiceCaption(storyAudio.current.line, 'playing');
}

function syncPuzzleUI() {
  const node = stageManager.activePuzzleNode;
  if (!node) return;
  termSector.textContent = `SYLVA-AI // ${node.sector}`;
  termBriefing.textContent = node.briefing;
  termBriefing.classList.remove('story-copy');
  stripStage.innerHTML = `LOCK <strong>${node.id} · ${node.name}</strong>`;
  stripMode.innerHTML = `MODE <strong>${node.requiredHands === 1 ? '1-HAND' : '2-HANDS'}</strong>`;
  renderInventoryPouch();
}

function showStageClearModal(allClear, playVoice = true) {
  const node = stageManager.activePuzzleNode;
  if (!node) return;
  const awarded = stageManager.lastAwardedItems;

  if (node.proverb) {
    showProverbFlash(node.proverb);
  }

  if (allClear) {
    const end = stageManager.getEndingData();
    modalEyebrow.textContent = `EPILOGUE // ${end.route}`;
    modalTitle.textContent = end.title;
    modalRewards.innerHTML = `
      <div class="ending-tag" style="border-color:${end.color}; color:${end.color}">結算稱號：${end.tag}</div>
      <section class="story-focus story-focus--ending">
        <div class="story-focus__label">✦ SYLVA 結局回響</div>
        <p class="story-focus__event">${end.sylvaLine}</p>
        <div class="story-focus__label story-focus__label--epilogue">終章故事</div>
        <p class="story-focus__event story-focus__event--epilogue">${end.epilogue}</p>
      </section>
    `;
    const stats = `<div class="story-stats">冒險紀錄：總耗時 <strong>${formatTime(stageManager.totalElapsed)}</strong> ｜ 總步數 <strong>${expedition.stepsCount}</strong> ｜ 寶箱收集 <strong>${stageManager.getOpenedChestCount()} / ${stageManager.getTotalChestCount()}</strong> ｜ 隱藏懷錶：<strong>${stageManager.hasItem('old-watch') ? '✓ 已找到' : '✗ 未找到'}</strong></div>`;
    modalDesc.innerHTML = stats;
  } else {
    if (node.kind === 'chest') {
      modalEyebrow.textContent = `TREASURE OPENED // ${node.sector}`;
      modalTitle.textContent = `🎁 ${node.name} 開啟！`;
    } else if (node.kind === 'repair') {
      modalEyebrow.textContent = `MECHANISM RESTORED // ${node.sector}`;
      modalTitle.textContent = `🔧 ${node.name} 修復完成！`;
    } else if (node.kind === 'boss') {
      modalEyebrow.textContent = `BOSS GATE BREACHED // ${node.sector}`;
      modalTitle.textContent = `🏛️ ${node.name} 突破成功！`;
    } else {
      modalEyebrow.textContent = `TRIAL PASSED // ${node.sector}`;
      modalTitle.textContent = `${node.name} 通過！`;
    }

    const rewardCards = awarded
      .map((item) => {
        if (item.fullText) {
          return `
            <div class="letter-box story-letter">
              <div class="letter-sub">${item.icon} ${item.name} — ${item.subtitle ?? ''}</div>
              ${item.fullText}
            </div>
          `;
        }
        return `
          <div class="reward-item-card">
            <div class="r-head">${item.icon} 獲得【${item.name}】</div>
            <div class="r-desc">${item.desc}</div>
          </div>
        `;
      })
      .join('');

    const storyHtml = node.proverb || node.storyClear
      ? `<section class="story-focus">
          <div class="story-focus__label">✦ 本關故事</div>
          ${node.proverb ? `<blockquote class="story-focus__proverb"><span>門框箴言</span>${node.proverb}</blockquote>` : ''}
          ${node.storyClear ? `<p class="story-focus__event">${node.storyClear}</p>` : ''}
        </section>`
      : '';

    modalRewards.innerHTML = `${storyHtml}${rewardCards ? `<div class="reward-list">${rewardCards}</div>` : ''}`;
    modalDesc.innerHTML = `<div class="story-stats">本關耗時：<strong>${formatTime(stageManager.stageElapsed)}</strong></div>`;
  }

  modalActions.innerHTML = allClear
    ? `<button class="btn-primary" id="btnBackToHub">回到主介面</button><button class="btn-secondary" id="btnReplayAll">從頭再玩一次</button>`
    : `<button class="btn-primary" id="btnBackToHub">回到主介面</button><button class="btn-secondary" id="btnReplayStage">再玩一次</button>`;

  modalOpenedAt = performance.now();
  modalDwellSec = 0;
  modalBackdrop.hidden = false;
  if (playVoice) voiceDirector.clearNode(node, allClear ? stageManager.getEndingData().id : null);
  for (const item of awarded.filter((entry) => entry.fullText)) {
    const readButton = document.createElement('button');
    readButton.className = 'btn-secondary';
    readButton.textContent = `英文朗讀：${item.name}`;
    readButton.addEventListener('click', () => openLoreReader(item.id));
    modalActions.appendChild(readButton);
  }

  document.querySelector('#btnBackToHub')?.addEventListener('click', () => {
    openHub();
  });
  document.querySelector('#btnReplayStage')?.addEventListener('click', () => {
    modalBackdrop.hidden = true;
    storyAudio.setScene(null);
    voiceDirector.enterNode(node);
    stageManager.resetCurrentPuzzle();
    lastStageState = 'playing';
    syncPuzzleUI();
  });
  document.querySelector('#btnReplayAll')?.addEventListener('click', () => {
    stageManager.resetAllProgress();
    expedition.stepsCount = 0;
    expedition.placeAtNode('START', stageManager);
    nextFoot = 'left';
    openHub();
    openIntroPrologue();
  });
}

// Intro Prologue & Tutorial Button Wiring
btnPrologueCam.addEventListener('click', async () => {
  btnPrologueCam.disabled = true;
  btnPrologueCam.textContent = '啟動 Webcam 與手部模型中…';
  preferredMode = 'camera';
  const ok = await startCameraMode();
  btnPrologueCam.disabled = false;
  btnPrologueCam.textContent = '📷 啟動鏡頭・進入動作教學 →';
  if (ok) startInteractiveTutorial();
});

btnPrologueMouse.addEventListener('click', () => {
  startMouseMode();
  startInteractiveTutorial();
});

btnTutBackStory.addEventListener('click', () => {
  openIntroPrologue();
});

btnEnterLabyrinth.addEventListener('click', () => {
  finishIntroAndStartGame();
});

introOverlay.addEventListener('contextmenu', (e) => {
  if (introPhase === 'tutorial') e.preventDefault();
});

introOverlay.addEventListener('mousedown', (e) => {
  if (introPhase !== 'tutorial' || inputMode !== 'mouse') return;
  if (e.target.closest('button')) return;
  const now = performance.now();
  if (tutStep === 0) {
    if (e.button === 0) handleTutorialTap('left', now);
    else if (e.button === 2) {
      e.preventDefault();
      handleTutorialTap('right', now);
    }
  } else if (tutStep === 3 && e.button === 1) {
    e.preventDefault();
    advanceTutorialStep();
  }
});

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
    if (inHub) updateHubUI();
    return true;
  } catch (err) {
    console.error(err);
    camPlaceholder.hidden = false;
    camPlaceholder.innerHTML = `無法啟動鏡頭<br/>可切換滑鼠模擬`;
    alert(`無法啟動 Webcam：${err.message}\n你也可以切換「滑鼠模擬」試玩完整迷宮。`);
    return false;
  }
}

function startMouseMode() {
  tracker.stopCamera(videoEl);
  inputMode = 'mouse';
  preferredMode = 'mouse';
  camPlaceholder.hidden = false;
  camPlaceholder.innerHTML = '滑鼠模擬模式<br/>左/右鍵輪流走｜同鍵×2 轉向<br/>S鍵或中鍵=折返｜開鎖按左鍵+空白';
  camModeLabel.textContent = 'SIM MODE · MOUSE';
  btnInputMode.textContent = '滑鼠';
  btnInputMode.classList.add('active');
  if (inHub) updateHubUI();
}

// 3D Expedition mouse L/R stepping, L×2/R×2 fork turning, middle-click turn-back
expeditionCanvas.addEventListener('mousemove', (e) => {
  if (!inHub) return;
  const hitId = expedition.setPointer(e.clientX, e.clientY);
  expeditionCanvas.style.cursor = hitId ? 'pointer' : 'default';
});

expeditionCanvas.addEventListener('contextmenu', (e) => {
  if (inHub) e.preventDefault();
});

expeditionCanvas.addEventListener('mousedown', (e) => {
  if (!inHub) return;
  if (e.button === 0) handleMazeTap('left');
  else if (e.button === 2) {
    e.preventDefault();
    handleMazeTap('right');
  } else if (e.button === 1) {
    e.preventDefault();
    handleMazeTap('both');
    handleMazeTap('both');
  }
});

btnFootLeft.addEventListener('contextmenu', (e) => e.preventDefault());
btnFootRight.addEventListener('contextmenu', (e) => e.preventDefault());
btnFootLeft.addEventListener('mousedown', (e) => {
  e.stopPropagation();
  handleMazeTap('left');
});
btnFootRight.addEventListener('mousedown', (e) => {
  e.stopPropagation();
  handleMazeTap('right');
});

btnBranchLeft.addEventListener('click', (e) => {
  e.stopPropagation();
  const target = expedition.chooseBranch('left', stageManager);
  if (target) {
    audio.play('snap');
    audio.play('step');
    nextFoot = 'right';
    mazeControls.reset();
    updateHubUI();
  }
});

btnBranchRight.addEventListener('click', (e) => {
  e.stopPropagation();
  const target = expedition.chooseBranch('right', stageManager);
  if (target) {
    audio.play('snap');
    audio.play('step');
    nextFoot = 'left';
    mazeControls.reset();
    updateHubUI();
  }
});

btnTurnBack.addEventListener('click', (e) => {
  e.stopPropagation();
  const backTarget = expedition.turnBack();
    if (backTarget && Math.random() < 0.45) storyAudio.speak('chatter_turn_back');
  if (backTarget) {
    audio.play('snap');
    audio.play('step');
    nextFoot = 'right';
    mazeControls.reset();
    updateHubUI();
  }
});

camPlaceholder.addEventListener('click', () => {
  if (inputMode !== 'camera') startCameraMode();
});

// Lock-picking mouse & keyboard controls + Hub keyboard shortcuts (A=left, D=right, S=turn back)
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
  if (introPhase === 'tutorial' && !e.repeat) {
    if (tutStep === 3 && (e.code === 'KeyS' || e.code === 'ArrowDown')) {
      advanceTutorialStep();
      return;
    }
    if (tutStep === 0 && (e.code === 'KeyA' || e.code === 'ArrowLeft')) {
      handleTutorialTap('left', performance.now());
      return;
    }
    if (tutStep === 0 && (e.code === 'KeyD' || e.code === 'ArrowRight')) {
      handleTutorialTap('right', performance.now());
      return;
    }
  }
  if (inHub && introPhase === 'none' && !e.repeat) {
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
      handleMazeTap('left');
      return;
    }
    if (e.code === 'KeyD' || e.code === 'ArrowRight') {
      handleMazeTap('right');
      return;
    }
    if (e.code === 'KeyS' || e.code === 'ArrowDown') {
      const backTarget = expedition.turnBack();
    if (backTarget && Math.random() < 0.45) storyAudio.speak('chatter_turn_back');
      if (backTarget) {
        audio.play('snap');
        audio.play('step');
        nextFoot = 'right';
        mazeControls.reset();
        updateHubUI();
      }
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

// HUD Buttons
dockBtnCam.addEventListener('click', () => {
  preferredMode = 'camera';
  startCameraMode();
});

dockBtnMouse.addEventListener('click', () => {
  startMouseMode();
});

dockBtnReset.addEventListener('click', () => {
  if (confirm('確定要重置整場迷宮冒險進度、道具與小地圖，並從序幕重新開始嗎？')) {
    stageManager.resetAllProgress();
    expedition.stepsCount = 0;
    expedition.placeAtNode('START', stageManager);
    nextFoot = 'left';
    openHub();
    openIntroPrologue();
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
  storyAudio.setScene(null);
  voiceDirector.enterNode(stageManager.activePuzzleNode);
  stageManager.resetCurrentPuzzle();
  lastStageState = 'playing';
  audio.play('tick');
  syncPuzzleUI();
});

btnInputMode.addEventListener('click', () => {
  if (inputMode === 'camera') startMouseMode();
  else startCameraMode();
});

btnMute.addEventListener('click', toggleSound);
document.querySelector('#btnReplayVoice').addEventListener('click', () => storyAudio.replay());

btnToggleCam.addEventListener('click', () => {
  const collapsed = handcamWidget.classList.toggle('collapsed');
  btnToggleCam.textContent = collapsed ? '+' : '−';
  if (!collapsed) renderer.resize();
});

btnToggleMap.addEventListener('click', () => {
  const collapsed = miniMapWidget.classList.toggle('collapsed');
  btnToggleMap.textContent = collapsed ? '+' : '−';
  if (!collapsed) miniMap.resize();
});

btnPulse.addEventListener('click', () => {
  if (inHub) {
    if (flareCooldown <= 0) {
      flareCooldown = stageManager.hasItem('firefly-wick') ? 2.5 : 5.0;
      expedition.fireFlare();
      audio.play('pulse');
      termHint.textContent = `SYLVA：${SYLVA_CHATTER.flare}`;
      storyAudio.speak('chatter_flare');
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
  miniMap.resize();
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
    // Handle Opening Prologue & Interactive 4-Step Gesture Tutorial before starting!
    if (introPhase !== 'none') {
      expedition.update(dt);
      if (inputMode === 'camera') renderer.renderHandCam(hands, true);
      updateTutorialLoop(dt, hands, now);
      requestAnimationFrame(tick);
      return;
    }

    stageManager.totalElapsed += dt;

    // If a Lore Reader modal is open on the Hub, let hand pointer press its close button instead of walking!
    if (!modalBackdrop.hidden) {
      updateModalHandPointer(dt, hands, now);
    } else {
      modalHandCursor.style.display = 'none';
      // Air-tap gestures for walking, L×2 left turn, R×2 right turn, LR×2 turn back!
      if (inputMode === 'camera') {
        const lTap = hands.left.tapJustTriggered;
        const rTap = hands.right.tapJustTriggered;
        if (lTap && rTap) handleMazeTap('both');
        else if (lTap) handleMazeTap('left');
        else if (rTap) handleMazeTap('right');
      }
    }

    expedition.update(dt);

    // Project 3D anchors onto compact footprints, junction branch signs, and node badges
    const anchors = expedition.getProjectedAnchors();
    const atJunction = expedition.isAtJunction();
    const curNode = stageManager.nodeMap[expedition.atNodeId];
    const isDeadEnd = !atJunction && !curNode?.next && stageManager.clearedIds.has(curNode?.id);

    // SYLVA idle companion hint if hesitating at a junction for > 15s!
    if (atJunction && modalBackdrop.hidden) {
      junctionIdleSec += dt;
      if (junctionIdleSec >= 15 && !junctionHintShown) {
        junctionHintShown = true;
        termHint.textContent = `SYLVA：${SYLVA_CHATTER.idleJunction}`;
        storyAudio.speak('chatter_idle_junction');
      }
    } else {
      junctionIdleSec = 0;
      junctionHintShown = false;
    }

    if (anchors.footprint.visible && !atJunction && !isDeadEnd) {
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

    if (atJunction && anchors.leftBranch?.visible && anchors.rightBranch?.visible) {
      btnBranchLeft.style.display = 'block';
      btnBranchLeft.style.left = `${Math.max(120, anchors.leftBranch.x - 40)}px`;
      btnBranchLeft.style.top = `${Math.max(165, Math.min(window.innerHeight - 190, anchors.leftBranch.y))}px`;

      btnBranchRight.style.display = 'block';
      btnBranchRight.style.left = `${Math.min(window.innerWidth - 130, anchors.rightBranch.x + 40)}px`;
      btnBranchRight.style.top = `${Math.max(165, Math.min(window.innerHeight - 190, anchors.rightBranch.y))}px`;
    } else {
      btnBranchLeft.style.display = 'none';
      btnBranchRight.style.display = 'none';
    }

    // Show floating badge only for closest visible non-junction node inside safe zone
    const visibleSet = new Set();
    for (const na of anchors.nodes) {
      const btn = nodeBadgeMap.get(na.nodeId);
      if (!btn) continue;
      if (atJunction && na.nodeId === expedition.atNodeId) continue;
      const inSafeZone = na.y > 145 && na.y < window.innerHeight - 140 && na.x > 80 && na.x < window.innerWidth - 260;
      const isFocus = na.nodeId === expedition.atNodeId || na.nodeId === expedition.toNodeId;
      if (na.visible && inSafeZone && isFocus) {
        btn.style.display = 'block';
        btn.style.left = `${na.x}px`;
        btn.style.top = `${na.y}px`;
        visibleSet.add(na.nodeId);
      }
    }
    for (const [id, btn] of nodeBadgeMap.entries()) {
      if (!visibleSet.has(id)) btn.style.display = 'none';
    }

    // Bottom status bar
    stripStage.innerHTML = `NODE <strong>${curNode?.id ?? 'START'}</strong>`;
    stripMode.innerHTML = `STEPS <strong>${expedition.stepsCount}</strong>`;
    stripHands.innerHTML = `DEPTH <strong>${expedition.getDistanceMeters()}m</strong>`;
    stripTime.innerHTML = `CHESTS <strong>${stageManager.getOpenedChestCount()} / ${stageManager.getTotalChestCount()}</strong>`;

    // Telemetry bars
    const litCount = Math.max(2, Math.round((stageManager.clearedIds.size / stageManager.getTotalPuzzleCount()) * 10));
    tensionSegments.forEach((seg, idx) => seg.classList.toggle('lit', idx < litCount));
    renderer.renderWaveform(expedition.isWalking ? 0.72 : 0.45, expedition.isWalking ? 0.6 : 0.2);
    if (inputMode === 'camera') renderer.renderHandCam(hands, true);

    // Live Fog-of-War Mini-Map render when compass is unlocked!
    if (stageManager.hasItem('forest-compass') && !miniMapWidget.classList.contains('collapsed')) {
      miniMap.render(stageManager, expedition.heroPos, expedition.facingDir, expedition.time);
    }

    if (flareCooldown > 0) {
      btnPulse.disabled = true;
      pulseLabel.textContent = `${Math.ceil(flareCooldown)}s`;
    } else {
      btnPulse.disabled = false;
      pulseLabel.textContent = 'FLARE';
    }
  } else {
    if (stageManager.stageState === 'playing' && modalBackdrop.hidden && stageManager.activeLock?.type === 'heart-finale') {
      voiceDirector.tune(stageManager.hasItem('old-watch'));
    }
    const telemetry = stageManager.update(dt, hands);

    for (const ev of telemetry.events ?? []) {
      audio.play(ev);
      if (ev === 'unlock') renderer.triggerBurst();
    }

    if (stageManager.stageState !== lastStageState) {
      lastStageState = stageManager.stageState;
      if (lastStageState === 'stage-clear' || lastStageState === 'all-clear') {
        syncPuzzleUI();
        setTimeout(() => showStageClearModal(lastStageState === 'all-clear'), 650);
      }
    }

    if (stageManager.lockpickWarnCount >= 2 && stageManager.lockpickWarnCount !== lastLockpickWarnShown && stageManager.activeLock?.type === 'lockpick') {
      lastLockpickWarnShown = stageManager.lockpickWarnCount;
      termHint.textContent = `SYLVA：${SYLVA_CHATTER.lockpickFail}`;
      storyAudio.speak('chatter_lockpick_fail');
    } else if (telemetry.hint) {
      termHint.textContent = telemetry.hint;
    }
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
    if (inputMode === 'camera') renderer.renderHandCam(hands, false);
    renderer.renderWaveform(telemetry.resonance ?? 0.2, telemetry.tension ?? 0);
    updateModalHandPointer(dt, hands, now);
  }

  requestAnimationFrame(tick);
}

expedition.placeAtNode(stageManager.currentNodeId, stageManager);
renderer.resize();
expedition.resize();
miniMap.resize();
openHub();
if (!stageManager.introCompleted) {
  openIntroPrologue();
}
requestAnimationFrame(tick);

// Reuse actual game commands in browser integration checks, without globals.
export { stageManager, storyAudio, voiceDirector, enterStage, openLoreReader, showStageClearModal };
