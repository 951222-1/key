export const STAGES = [
  // === 教學關卡（Tutorial 1 ~ 4）===
  {
    id: 'T1',
    sector: 'TUTORIAL 01 // MOSS GATE',
    name: '單手教學：螢光滑軌鎖',
    phase: 'tutorial',
    requiredHands: 1,
    briefing: '偵測到單軸藤脈門栓。用任一隻手「捏合（拇指＋食指）」抓住琥珀光核並拖至終點。',
    modules: [
      {
        type: 'slide-bolt',
        title: '單軸藤脈門栓',
        waypoints: [
          [0.2, 0.5],
          [0.8, 0.5],
        ],
      },
    ],
  },
  {
    id: 'T2',
    sector: 'TUTORIAL 02 // RING ECHO',
    name: '單手教學：年輪共鳴轉盤',
    phase: 'tutorial',
    requiredHands: 1,
    briefing: '單手捏合轉盤並繞圓心旋轉。觀察右下角聲波（越平穩越接近），找到共鳴角並穩住 1 秒。',
    modules: [
      {
        type: 'rotary-dial',
        title: '單段年輪轉盤',
        targets: [135],
        tolerance: 20,
        holdRequired: 0.85,
      },
    ],
  },
  {
    id: 'T3',
    sector: 'TUTORIAL 03 // TWIN SPORE',
    name: '雙手教學：雙生同步鎖',
    phase: 'tutorial',
    requiredHands: 2,
    briefing: '需要左右手同時運作！左手捏合左核、右手捏合右核，保持同步向外側光門拉開。',
    modules: [
      {
        type: 'dual-sync',
        mode: 'pull',
        title: '雙生同步光門',
        syncTolerance: 0.25,
      },
    ],
  },
  {
    id: 'T4',
    sector: 'TUTORIAL 04 // HEARTWOOD PIN',
    name: '雙手教學：古樹彈子鎖芯',
    phase: 'tutorial',
    requiredHands: 2,
    briefing: '左手「握拳」維持左側樹心張力不放，右手「捏合」將 3 顆光珠依序推到金色剪切線。',
    modules: [
      {
        type: 'pin-tumbler',
        title: '三珠古樹鎖芯',
        pinTargets: [0.65, 0.45, 0.72],
        tolerance: 0.1,
      },
    ],
  },

  // === 排列組合關卡（Composite Stages 5 ~ 7）===
  {
    id: 'S5',
    sector: 'SECTOR 05 // CANOPY VAULT',
    name: '組合鎖 A：折線滑軌 → 雙段年輪',
    phase: 'composite',
    requiredHands: 1,
    briefing: '複合機關（2 層）：先解開 Z 字形藤蔓護蓋，再破解 2 段隱藏年輪密碼。',
    modules: [
      {
        type: 'slide-bolt',
        title: 'Z 型藤脈護蓋',
        waypoints: [
          [0.2, 0.34],
          [0.52, 0.34],
          [0.52, 0.66],
          [0.82, 0.66],
        ],
      },
      {
        type: 'rotary-dial',
        title: '雙段年輪密碼',
        targets: [65, 245],
        tolerance: 16,
        holdRequired: 0.8,
      },
    ],
  },
  {
    id: 'S6',
    sector: 'SECTOR 06 // SPORE RESONATOR',
    name: '組合鎖 B：雙頻共振 → 古樹彈子',
    phase: 'composite',
    requiredHands: 2,
    briefing: '雙手複合機關（2 層）：先以雙手高度校準森林雙頻波形，再以左手握拳＋右手推起 4 顆彈子。',
    modules: [
      {
        type: 'dual-sync',
        mode: 'frequency',
        title: '雙頻森林共振',
        targetFreq: 0.68,
        targetAmp: 0.56,
        holdRequired: 0.9,
      },
      {
        type: 'pin-tumbler',
        title: '四珠古樹鎖芯',
        pinTargets: [0.52, 0.76, 0.38, 0.66],
        tolerance: 0.085,
      },
    ],
  },
  {
    id: 'S7',
    sector: 'SECTOR 07 // ANCIENT SANCTUM',
    name: '終極複合鎖：三層聖樹金庫',
    phase: 'composite',
    requiredHands: 2,
    briefing: '三層古樹聖殿複合鎖：雙生同步開啟外環 → 雙段年輪校準 → 五珠彈子核心破解！',
    modules: [
      {
        type: 'dual-sync',
        mode: 'pull',
        title: '外環雙生封印',
        syncTolerance: 0.2,
      },
      {
        type: 'rotary-dial',
        title: '中層雙段年輪',
        targets: [110, 300],
        tolerance: 14,
        holdRequired: 0.8,
      },
      {
        type: 'pin-tumbler',
        title: '核心五珠鎖芯',
        pinTargets: [0.62, 0.42, 0.78, 0.54, 0.7],
        tolerance: 0.08,
      },
    ],
  },
];
