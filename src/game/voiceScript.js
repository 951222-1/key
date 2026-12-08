import { ENDINGS, ITEMS, MAZE_NODES, SYLVA_CHATTER } from './mazeGraph.js';

// Approved original character voices, not impersonations.
export const VOICE_PROFILES = {
  sylva: { voice: 'en-US-AvaNeural', rate: '+0%', pitch: '+0Hz', label: 'SYLVA' },
  master: { voice: 'en-GB-RyanNeural', rate: '-10%', pitch: '-4Hz', label: '師父' },
};

// Runtime mazeGraph is the Chinese source of truth. In particular, its trial
// order and junctions supersede the earlier design documents. Keep Chinese
// prefixes intact here; presentation code may strip them for subtitles.
const STORY_EN = {
  START: {
    enter: 'Signal steady. Sylva online. All nine locks are sealed. Looks like the old man wanted to keep the work crews out.',
  },
  T1: {
    enter: "These vines are growing three times faster than before. Don't yank them. Brush them aside, following the grain.",
    clear: "There, the vines are parting along the grain. Your master's carved a locksmith's saying into the inside of the doorframe.",
  },
  T2: {
    enter: 'The second door has a zigzag sliding bolt. Pinch the brass knob and guide it along the groove.',
    clear: "Hear that click? The heavy bolt's slid clear of the groove. There's a faint light showing us the way ahead.",
  },
  T3: {
    enter: 'Hear that metallic hum? Turn the brass rings and watch the waveform in the bottom right to find the resonance point.',
    clear: 'The rings are aligned. Listen to that lovely clear note from the gears inside!',
  },
  T4: {
    enter: "The fourth trial is a rune relay. Remember the order of the lights, and don't press the wrong one.",
    clear: 'All three rune lights are on. The ancient stone door is sliding open.',
  },
  T5: {
    enter: 'Last of the one-handed trials! Line up the keyways on both brass gears with the centre line.',
    clear: "Not bad at all. You used to snap picks all the time when you practised on locks like these.",
  },
  T6: {
    enter: "You'll need both hands from here on. These thick vines won't brush aside. Pinch with both hands, then pull them apart!",
    clear: "Both thick vines have snapped! There's a dark passage beyond, leading to the two-handed trials.",
  },
  T7: {
    enter: "The old man's fitted a dual-wave oscilloscope to the seventh door. Left hand for frequency, right hand for amplitude. Take your time.",
    clear: 'The two waveforms match perfectly. The bronze door is opening with a gentle, resonant hum!',
  },
  T8: {
    enter: 'A classic brass pin-tumbler lock! Keep your left hand clenched to hold the tension, and lift the pins one by one with your right.',
    clear: "All three brass pins have clicked into place! Just one more trial before the labyrinth entrance.",
  },
  T9: {
    enter: 'Ninth and final certification! Find the sweet spot with the pick in your right hand, then clench your left fist to try the turn. Show me what you can do!',
    clear: "All nine certifications passed. That chest ahead... I knew the old man would leave something for you.",
  },
  C0: {
    enter: "That chest ahead... The old man's left something for you after all. Go on, open it!",
    clear: "Map module loaded! It's dark down here, so remember your turning gestures. Two left taps to go left, two right taps to go right. Wrong way? Tap both index fingers together twice to turn back.",
  },
  J1: {
    enter: "The air's damper here, and the underground vibrations have stopped completely... That green glow on the right should be the gate to the lower levels. Fireflies are drifting along the ground to the left. That usually means something's hidden there.",
  },
  C1: {
    enter: "There's your master's old toolbox at the end of the left path, half hidden beneath those green vines.",
    clear: "Oh, that's much brighter! The flare charges faster, too. You can always count on the old man's toolbox. Hang on... 'Someone draining the forest's energy from the surface'? This isn't just a breakdown. We need to go deeper.",
  },
  B1: {
    enter: "The great gate to the Canopy Vault is blocking our way. That tree-shaped keyhole needs the Emerald Tree Key!",
    clear: "Both rings aligned, runes unlocked. Nicely done. Ready? The Broken Gear Gallery's just ahead.",
  },
  J2: {
    enter: "The stone bridge is stuck halfway up! Looks like the drive housing's missing a gear. Let's check the left path for a spare.",
  },
  C2: {
    enter: "Thick living vines are wrapped tight around that heavy gear chest. There's a two-handed clutch lock on the lid as well.",
    clear: "The village council secretly fitted an overdraw valve? No wonder the old man's handwriting's gone crooked with rage... Take the brass drive gear back and fix the bridge first. And remember, there's still more to explore on the other side.",
  },
  R1: {
    enter: "There's the gap in the broken drive housing. Fit the brass drive gear you found into place!",
    clear: "The gears have meshed! The stone bridge is coming down. Fixing something with your own hands feels even better than picking a lock, doesn't it?",
  },
  J3: {
    enter: "I'm picking up standard lock mechanisms to the right. As for the left... It's full of black thorns. Looks like a dead end, but there's a faint trace of old brass.",
  },
  C3: {
    enter: "Your master's hidden his private chest at the end of these thorns! There could be something important inside.",
    clear: "Isn't that the old man's prized mithril pick? That'll give you much more room for error on the locks ahead! Wait... This rubbing traces the dual-wave engraving from the watch's back cover. I'll scan and save it; the clue points deeper into the roots.",
  },
  J4: {
    enter: 'The great gate to the Resonance Hall is on the right! That locked coffer in the alcove to the left should hold its key.',
  },
  C4: {
    enter: 'Twin clamps and a hidden ring lock on this brass coffer. Interesting.',
    clear: "The coffer's open! You've got the Gear Key. Tap both index fingers together twice to head back to junction four, then open the second great gate!",
  },
  B2: {
    enter: "The great gate to the Resonance Hall is giving off a low vibration. Insert the Gear Key, and let's get to work!",
    clear: "Beyond here lies the Sacred Tree Abyss. Your lamp's still burning. We can't be far from the old man now.",
  },
  J5: {
    enter: "These aren't stone walls any more. They're all ancient tree roots... There's a strong smell of rust in the air. The heart is right at the centre.",
  },
  C5: {
    enter: "Three layers of ancient vines are gripping that emerald chest. Your master's old oil lamp is lying beside it, burnt out.",
    clear: "He took the crystal out... then retreated to the shelter at the very back of the temple. Don't panic. We still have time. Head back and take the right path for the Sacred Tree Key!",
  },
  J6: {
    enter: "We're almost at the final temple! The last key, the Sacred Tree Key, is in the side chapel down the left path.",
  },
  C6: {
    enter: 'That brass coffer on the side chapel altar holds the Sacred Tree Key. It opens the final temple.',
    clear: "The Sacred Tree Key is yours! Head back to junction six and turn right. Let's get into the Emerald Gear Heart Temple and bring your master home!",
  },
  B3: {
    enter: "Scan complete! There's a faint life sign behind the stone door at the very back of the temple. It's your master. He's alive! That smoking pipe beside the heart is the village's overdraw valve.",
  },
};

// T5 intentionally retains the master's reference to both hands. The current
// T5 gear puzzle itself is one-handed; the canonical proverb has not changed.
const PROVERB_EN = {
  T1: 'Vines yield to a gentle touch, not brute force. Brush with the grain, and they will make way.',
  T2: 'There are no straight shortcuts through a labyrinth. Follow the bends in the groove to find your way out.',
  T3: 'Tree rings hold the rhythm of the forest. Align the inner and outer rings, and the door will wake.',
  T4: 'Runes are a language carved in stone. Read them in the wrong order, and the light goes out.',
  T5: 'When one hand cannot turn a mechanism, both hands must listen for the rhythm of its gears.',
  T6: 'When a thick vine has you in its grip, hesitation only lets it bite back. Make a clean break.',
  T7: 'Force only distorts the signal. Bring the two waveforms together. That is resonance.',
  T8: 'Do not rush to apply force. Wait for the faint click of a pin settling into place.',
  T9: 'A forest locksmith learns to open locks not to break in, but to protect what lies within.',
};

const MISSING_EN = {
  B1: "The keyhole's empty. We can't pick this gate. Tap both index fingers together twice to turn back. The key should be down the left path.",
  R1: "The stone bridge is stuck halfway up. The drive housing's missing a gear. Look at the break... It was torn clean off. Tap both index fingers together twice to return to junction two, then look for a spare down the left path.",
  B2: "The Resonance Gate's locked. Tap both index fingers together twice to return to junction four, then take the left path to the coffer for the Gear Key!",
  B3: 'We need both the Sacred Tree Key and the Emerald Resonance Crystal before we can enter the temple and begin repairs. Head back and search the chests on both sides of the third area.',
};

// Full archive readings, including the watch's description, inscription and
// scan notice. One master performance avoids inventing a third narrator.
const LORE_EN = {
  'master-letter-1': `You are the only one in this village who could make it through all nine gates and get this far.

The labyrinth is under the highest level of lockdown. Take the compass and follow the gesture marks. Tap your left index finger twice to turn left, your right index finger twice to turn right. If you reach a dead end, tap both index fingers together twice to turn back.

Don't listen to the village council's rubbish. Keep your lamp raised, come underground, and see for yourself what has really happened to the heart.`,
  'diary-1': `The villagers think this labyrinth was built to keep thieves out. It is quite the opposite. The ancient craftspeople built these outer galleries to act as a buffer for the energy of the heart below.

But over the past few months, the vibrations in the stone walls have felt increasingly wrong. The energy in the underground ley lines is disappearing at an alarming rate. It is as though someone has run an enormous pipe down from the surface to drain the forest dry. I must investigate deeper.`,
  'diary-2': `I have found the cause. This is the village council's doing.

They ignored my warnings and secretly ran a pipeline down from the surface. They fitted an overdraw valve to the heart's casing, forcing it to run at three times its normal speed to supply their factories. The bridge's drive gear was torn clean apart by that brute force!

If they keep drawing power like this, within ten days the entire ancient forest will be dead.`,
  'old-watch': `A brass pocket watch with worn edges. Its hands are frozen at the exact moment, seven days ago, when the heart stopped.

Inside the back cover, an unusual, elegant dual-wave diagram is engraved above these words. To the future forest locksmith: if machines and forest should ever turn upon each other, remember that they once shared the same breath.

System notice. Sylva has scanned and saved the hidden symbiosis waveform. It will be projected automatically during the final heart tuning.`,
  'diary-3': `By now, you should know the truth. To stop the overdraw valve from draining the forest, I had no choice but to remove the resonance crystal myself, stop the heart, and activate the nine trials to keep the work crews out.

As I withdrew, the vines ran wild and sealed off my escape. I had to retreat to the Root Shelter at the very back of the temple, surviving on what little energy remains in the ley lines. My strength is almost gone.

Force a restart, and the village will live, but the forest will die. Lock it down for good, and the forest will live, but the village will not survive the winter. I ran out of time to find a way to save both... The next choice is yours.`,
};

const ENDING_EN = {
  A: {
    sylva: "The core's been forced back online, and the shelter door is open... But the forest's ley-line readings are plummeting. Did we really do the right thing?",
    master: "You saved the village. But, my child, at this speed, the forest... it won't last another seven days.",
  },
  B: {
    sylva: "The mechanical heart is fully dormant. That life sign is moving. Yes! Your master's coming out through the side passage.",
    master: "Perhaps this is for the best. The village must learn it cannot keep taking from the forest forever. Still... this won't be an easy road.",
  },
  C: {
    sylva: "The overdraw valve's broken free! Machine and forest are in perfect symbiosis. The mist is clearing. Hey... welcome to the job, forest locksmith.",
    master: "I knew you'd find that watch. Well done, my apprentice. From this day on... you are the forest's locksmith.",
  },
};

const CHATTER_EN = {
  idleJunction: "Not sure which way? Have a look at the Forest Compass in the top right. Unexplored paths are still covered in mist.",
  lockpickFail: "Easy. Slow down a little. Wait for that tiny click as the pin settles into place before you move.",
  flare: "Flare away! Take a good look at the vines and hidden doors while we've got the light.",
  turnBack: "Backtracking is part of exploring. Better a wrong turn than a missed treasure chest.",
};

// Tutorial cues mirror main.js. Camera gestures and mouse simulation are
// separate performances so mouse players are not told to make hand gestures.
const TUTORIAL = [
  {
    id: 'tutorial_walk_camera',
    zh: '舉起雙手對準右下角鏡頭，用「左手食指 → 右手食指」輪流對空氣輕點 4 下！',
    en: 'Hold both hands where the camera can see them. Tap the air with your left index finger, then your right. Left, right, left, right. Four steps.',
  },
  {
    id: 'tutorial_walk_mouse',
    zh: '用滑鼠「左鍵 → 右鍵」輪流點擊畫面 4 下，練習往前踏步！',
    en: 'Click the left mouse button, then the right. Left, right, left, right. Four clicks to practise walking forwards.',
  },
  {
    id: 'tutorial_pinch_camera',
    zh: '用任一隻手將「拇指與食指捏合」並維持半秒，這是抓住滑軌、轉盤與鑰匙的核心手勢！',
    en: "With either hand, pinch your thumb and index finger together and hold for half a second. That's how you grab bolts, dials and keys.",
  },
  {
    id: 'tutorial_pinch_mouse',
    zh: '按住「滑鼠左鍵」維持半秒，這是抓住滑軌、轉盤與鑰匙的操作！',
    en: "Hold down the left mouse button for half a second. That's how you grab bolts, dials and keys.",
  },
  {
    id: 'tutorial_fist_camera',
    zh: '舉起「左手」並握緊拳頭維持半秒！後面撬鎖、彈子鎖與煞車齒輪都會用到左手握拳。',
    en: "Raise your left hand and make a fist. Hold it for half a second. You'll use that tension for lockpicking and pin-tumbler locks, and to hold the gear brake.",
  },
  {
    id: 'tutorial_fist_mouse',
    zh: '按住鍵盤「空白鍵（Space）」維持半秒！後面雙手鎖會用空白鍵模擬左手握拳。',
    en: "Hold the space bar for half a second. That stands in for your left fist when a lock needs both hands.",
  },
  {
    id: 'tutorial_turn_camera',
    zh: '在迷宮岔路口：左食指連敲 2 下＝往左轉、右食指連敲 2 下＝往右轉。現在請試著「雙手食指同時敲 2 下」練習原地折返！',
    en: 'At a junction, tap your left index finger twice to turn left, or your right twice to turn right. Now tap both index fingers together twice to practise turning back.',
  },
  {
    id: 'tutorial_turn_mouse',
    zh: '在迷宮岔路口：左鍵連點 2 下＝往左轉、右鍵連點 2 下＝往右轉。現在請按一下鍵盤「S 鍵」（或滑鼠中鍵）練習折返！',
    en: 'At a junction, double-click the left button to turn left, or the right button to turn right. Now press S, or click the middle mouse button, to turn back.',
  },
  {
    id: 'tutorial_ready',
    zh: '你已經掌握了踏步、捏合、握拳與迷宮轉向折返。提好油燈，踏進翡翠齒輪迷宮吧！',
    en: 'Calibration complete. You can walk, pinch, hold tension and find your way through junctions. Take your lamp. The Emerald Gear Labyrinth is waiting.',
  },
];

// These two Chinese lines come from ui_sylva.md's final-tuning cues, not its
// outdated route numbering. Installing the crystal is mandatory in the game.
const TUNING = [
  {
    id: 'tune_no_watch',
    zh: '「系統無法自動算出平衡點……要推向最大功率重啟、還是徹底歸零鎖死，只能由你決定了。」',
    en: "I can't calculate a balance point on my own. Full power to force a restart, or zero output to lock it down for good... That choice has to be yours.",
  },
  {
    id: 'tune_watch',
    zh: '「等等！我把懷錶背蓋的『共生波形』投射到示波器上了！試著把兩條曲線對齊這組頻率——我們也許能兩邊都救！」',
    en: "Wait! I've projected the watch's symbiosis waveform onto the oscilloscope. Try matching both curves to that frequency. We might be able to save them both!",
  },
];

function voiceLine(id, speaker, zh, en, trigger, priority = 2) {
  return { id, speaker, zh, en, trigger, priority, file: `audio/voice/${id}.mp3` };
}

export const VOICE_LINES = MAZE_NODES.flatMap((node) => {
  const lines = [];
  if (node.storyEnter) {
    lines.push(voiceLine(`enter_${node.id.toLowerCase()}`, 'sylva', node.storyEnter, STORY_EN[node.id]?.enter, 'storyEnter'));
  }
  // Three specific ending conversations replace B3's generic completion.
  if (node.storyClear && node.id !== 'B3') {
    lines.push(voiceLine(`clear_${node.id.toLowerCase()}`, 'sylva', node.storyClear, STORY_EN[node.id]?.clear, 'storyClear'));
  }
  if (node.proverb) {
    lines.push(voiceLine(`proverb_${node.id.toLowerCase()}`, 'master', node.proverb, PROVERB_EN[node.id], 'proverb'));
  }
  if (node.missingHint) {
    lines.push(voiceLine(`missing_${node.id.toLowerCase()}`, 'sylva', node.missingHint, MISSING_EN[node.id], 'missingHint'));
  }
  return lines;
});

for (const item of Object.values(ITEMS)) {
  if (item.fullText) {
    VOICE_LINES.push(voiceLine(`lore_${item.id.replaceAll('-', '_')}`, 'master', item.fullText, LORE_EN[item.id], 'lore'));
  }
}

for (const [key, ending] of Object.entries(ENDINGS)) {
  const prefix = `ending_${key.toLowerCase()}`;
  VOICE_LINES.push(voiceLine(`${prefix}_sylva`, 'sylva', ending.sylvaLine, ENDING_EN[key]?.sylva, 'ending', 3));
  // C's epilogue contains other quoted terms earlier. Only its final quotation
  // is spoken dialogue; do not turn the surrounding narration into a role.
  const masterQuote = ending.epilogue.match(/「[^「」]*」$/)?.[0];
  VOICE_LINES.push(voiceLine(`${prefix}_master`, 'master', masterQuote, ENDING_EN[key]?.master, 'ending', 3));
}

for (const [key, zh] of Object.entries(SYLVA_CHATTER)) {
  const snakeKey = key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
  VOICE_LINES.push(voiceLine(`chatter_${snakeKey}`, 'sylva', zh, CHATTER_EN[key], 'chatter', 1));
}

for (const { id, zh, en } of TUTORIAL) {
  VOICE_LINES.push(voiceLine(id, 'sylva', zh, en, 'tutorial'));
}

for (const { id, zh, en } of TUNING) {
  VOICE_LINES.push(voiceLine(id, 'sylva', zh, en, 'tune'));
}

export const VOICE_BY_ID = Object.fromEntries(VOICE_LINES.map((line) => [line.id, line]));
