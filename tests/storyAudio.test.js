import test from 'node:test';
import assert from 'node:assert/strict';

async function setup(options = {}) {
  const { StoryAudio } = await import('../src/game/storyAudio.js');
  const media = [];
  const captions = [];
  const catalogue = {
    first: { id: 'first', file: 'audio/voice/first.mp3', zh: '第一句', en: 'First line.', priority: 2 },
    second: { id: 'second', file: 'audio/voice/second.mp3', zh: '第二句', en: 'Second line.', priority: 2 },
    chatter: { id: 'chatter', file: 'audio/voice/chatter.mp3', zh: '陪伴提示', en: 'A gentle hint.', priority: 1 },
    ending: { id: 'ending', file: 'audio/voice/ending.mp3', zh: '結局', en: 'The ending.', priority: 3 },
  };
  const createAudio = (src) => {
    const audio = {
      src, paused: true, muted: false, volume: 1, currentTime: 0,
      playCount: 0, play() { this.playCount++; this.paused = false; return Promise.resolve(); },
      pause() { this.paused = true; },
    };
    media.push(audio);
    return audio;
  };
  const audio = new StoryAudio({ catalogue, baseUrl: '/key/', createAudio, onSubtitle: (line, state) => captions.push({ line, state }), fadeMs: 0, captionHoldMs: 0, ...options });
  return { audio, media, captions };
}

test('scene changes cancel stale queued audio; master mute applies to music and the next voice', async () => {
  const { audio, media } = await setup();
  await audio.unlock();
  audio.setScene('forest');
  audio.speak('first');
  const oldVoice = audio.current.media;
  const staleEnded = oldVoice.onended;
  audio.speak('second');
  audio.setMuted(true);
  assert.equal(audio.music.muted, true);
  assert.equal(oldVoice.muted, true);
  audio.setScene('sanctum');
  assert.equal(oldVoice.paused, true);
  assert.equal(audio.queue.length, 0);
  audio.speak('ending');
  assert.equal(audio.current.media.muted, true);
  staleEnded();
  assert.equal(audio.current.line.id, 'ending');
  audio.setMuted(false);
  assert.equal(audio.music.muted, false);
  assert.equal(audio.current.media.muted, false);
  assert.equal(media.some((m) => m.src.endsWith('second.mp3')), false);
  audio.dispose();
});

test('an ending preempts lower-priority speech and replay restarts only the selected last line', async () => {
  const { audio } = await setup();
  await audio.unlock();
  audio.speak('first');
  const old = audio.current.media;
  audio.speak('second');
  audio.speak('ending');
  assert.equal(old.paused, true);
  assert.equal(audio.current.line.id, 'ending');
  assert.equal(audio.queue.length, 0);
  const current = audio.current.media;
  audio.replay();
  assert.equal(current.paused, true);
  assert.equal(audio.current.line.id, 'ending');
  assert.notEqual(audio.current.media, current);
  audio.dispose();
});

test('hidden pages pause both tracks and do not start newly queued speech until resumed', async () => {
  const { audio } = await setup();
  await audio.unlock();
  audio.speak('first');
  const current = audio.current.media;
  audio.setSuspended(true);
  assert.equal(current.paused, true);
  assert.equal(audio.music.paused, true);
  audio.stop();
  audio.speak('second');
  assert.equal(audio.current, null);
  audio.setSuspended(false);
  await settle();
  assert.equal(audio.current.line.id, 'second');
  assert.equal(audio.music.paused, false);
  audio.dispose();
});

test('a late rejection from a resumed old clip cannot fail its replacement', async () => {
  const { audio, captions } = await setup();
  await audio.unlock();
  audio.speak('first');
  let rejectResume;
  audio.current.media.play = () => new Promise((resolve, reject) => { rejectResume = reject; });
  audio.setSuspended(true);
  audio.setSuspended(false);
  audio.setScene('replacement');
  audio.speak('second');
  rejectResume(new Error('old resume rejected'));
  await settle();
  assert.equal(audio.current.line.id, 'second');
  assert.equal(captions.at(-1).state, 'playing');
  audio.dispose();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

test('voice revisions invalidate cached speech without changing the approved music URL', async () => {
  const { audio } = await setup({ cacheKey: 'sylva Ava v2' });
  try {
    await audio.unlock();
    audio.speak('first');
    assert.equal(audio.current.media.src, '/key/audio/voice/first.mp3?v=sylva%20Ava%20v2');
    assert.equal(audio.music.src, '/key/audio/music/forest_loop.ogg');
  } finally {
    audio.dispose();
  }
});

test('missing audio preserves its subtitle and advances instead of blocking the next line', async () => {
  const { audio, captions } = await setup();
  await audio.unlock();
  audio.speak('first');
  audio.speak('second');
  const broken = audio.current.media;
  broken.onerror(new Error('missing file'));
  assert.equal(captions.at(-1).line.id, 'first');
  assert.equal(captions.at(-1).state, 'unavailable');
  await settle();
  assert.equal(audio.current.line.id, 'second');
  audio.dispose();
});

test('voice waits for user activation, then resolves assets under the deployment base', async () => {
  const { audio, media } = await setup();
  audio.speak('first');
  assert.equal(media.filter((m) => m.playCount).length, 0);
  await audio.unlock();
  await settle();
  const voice = media.find((m) => m.src.endsWith('first.mp3'));
  assert.equal(voice.src, '/key/audio/voice/first.mp3');
  assert.equal(voice.playCount, 1);
  assert.equal(audio.music.loop, true);
  audio.dispose();
});

test('serializes story lines, rejects duplicate and idle chatter, and restores music after the queue', async () => {
  const { audio, media } = await setup();
  await audio.unlock();
  audio.speak('first');
  assert.equal(audio.speak('first'), false);
  assert.equal(audio.speak('chatter'), false);
  audio.speak('second');
  assert.equal(media.some((m) => m.src.endsWith('second.mp3')), false);
  assert.equal(audio.music.volume, audio.duckVolume);
  audio.current.media.onended();
  assert.equal(audio.current.line.id, 'second');
  assert.equal(media.find((m) => m.src.endsWith('first.mp3')).paused, true);
  audio.current.media.onended();
  await settle();
  assert.equal(audio.current, null);
  assert.equal(audio.music.volume, audio.musicVolume);
  audio.dispose();
});
