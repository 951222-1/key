export class StoryAudio {
  constructor({ catalogue, baseUrl = '/', cacheKey = '', createAudio = (src) => new Audio(src), onSubtitle = () => {}, fadeMs = 350, captionHoldMs = 1400 }) {
    this.catalogue = catalogue;
    this.baseUrl = `${baseUrl.replace(/\/$/, '')}/`;
    this.voiceQuery = cacheKey ? `?v=${encodeURIComponent(cacheKey)}` : '';
    this.createAudio = createAudio;
    this.onSubtitle = onSubtitle;
    this.fadeMs = fadeMs;
    this.captionHoldMs = captionHoldMs;
    this.unlocked = false;
    this.queue = [];
    this.current = null;
    this.musicVolume = 0.48;
    this.duckVolume = 0.24;
    this.fadeTimer = null;
    this.captionTimer = null;
    this.lastLine = null;
    this.music = createAudio(`${this.baseUrl}audio/music/forest_loop.ogg`);
    this.music.loop = true;
    this.music.preload = 'none';
    this.music.volume = 0;
  }

  async unlock() {
    this.unlocked = true;
    await this.music.play().catch(() => {});
    this._fadeMusic(this.current ? this.duckVolume : this.musicVolume);
    this._pump();
  }

  speak(id) {
    const line = this.catalogue[id];
    if (!line || this.current?.line.id === id || this.queue.some((entry) => entry.id === id)) return false;
    if (line.priority === 1 && (this.current || this.queue.length)) return false;
    if (this.current && line.priority > this.current.line.priority) this.stop();
    this.queue.push(line);
    this._pump();
    return true;
  }

  _fadeMusic(target) {
    clearInterval(this.fadeTimer);
    if (!this.fadeMs) {
      this.music.volume = target;
      return;
    }
    const start = this.music.volume;
    const started = Date.now();
    this.fadeTimer = setInterval(() => {
      const progress = Math.min(1, (Date.now() - started) / this.fadeMs);
      this.music.volume = start + (target - start) * progress;
      if (progress === 1) clearInterval(this.fadeTimer);
    }, 30);
  }

  _pump() {
    if (!this.unlocked || this.suspended || this.current || !this.queue.length) return;
    clearTimeout(this.captionTimer);
    const line = this.queue.shift();
    const media = this.createAudio(`${this.baseUrl}${line.file}${this.voiceQuery}`);
    media.muted = Boolean(this.muted);
    media.volume = 0.95;
    const active = { line, media };
    this.current = active;
    this.lastLine = line;
    this._fadeMusic(this.duckVolume);
    this.onSubtitle(line, 'playing');
    media.onended = () => this._finish(active);
    const unavailable = () => {
      if (this.current !== active || active.failed) return;
      active.failed = true;
      clearTimeout(active.startTimer);
      this.onSubtitle(line, 'unavailable');
      active.fallbackTimer = setTimeout(() => this._finish(active), this.captionHoldMs);
    };
    media.onerror = unavailable;
    active.startTimer = setTimeout(unavailable, 12000);
    media.play().then(() => clearTimeout(active.startTimer)).catch(unavailable);
  }

  _finish(active) {
    if (this.current !== active) return;
    active.media.pause();
    active.media.onended = null;
    active.media.onerror = null;
    clearTimeout(active.startTimer);
    clearTimeout(active.fallbackTimer);
    this.current = null;
    if (this.queue.length) this._pump();
    else {
      this._fadeMusic(this.musicVolume);
      this.captionTimer = setTimeout(() => this.onSubtitle(null, 'idle'), this.captionHoldMs);
    }
  }

  setSuspended(suspended) {
    this.suspended = Boolean(suspended);
    if (this.suspended) {
      this.music.pause();
      this.current?.media.pause();
    } else if (this.unlocked) {
      this.music.play().catch(() => {});
      const active = this.current;
      if (active) active.media.play().catch(() => {
        if (this.current === active) active.media.onerror?.();
      });
      else this._pump();
    }
  }

  replay() {
    const line = this.lastLine;
    if (!line) return false;
    this.stop();
    return this.speak(line.id);
  }

  setScene(scene) {
    if (this.scene === scene) return false;
    this.scene = scene;
    this.stop();
    return true;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this.music.muted = this.muted;
    if (this.current) this.current.media.muted = this.muted;
  }

  stop() {
    this.queue = [];
    const active = this.current;
    this.current = null;
    if (active) {
      active.media.onended = null;
      active.media.onerror = null;
      active.media.pause();
      clearTimeout(active.startTimer);
      clearTimeout(active.fallbackTimer);
    }
    clearTimeout(this.captionTimer);
    this.onSubtitle(null, 'idle');
    this._fadeMusic(this.musicVolume);
  }

  dispose() {
    this.stop();
    this.music.pause();
    clearInterval(this.fadeTimer);
  }
}
