/**
 * Interprets Left / Right index-finger taps (and Mouse L/R clicks) into Maze Navigation Commands:
 * - Alternating L -> R -> L -> R : 'step-left' / 'step-right' (walk forward)
 * - Left tap twice (L -> L) at junction : 'turn-left'
 * - Right tap twice (R -> R) at junction : 'turn-right'
 * - Both hands tap together twice (LR -> LR) anywhere : 'turn-back'
 */
export class MazeControlInterpreter {
  constructor() {
    this.reset();
  }

  reset() {
    this.lastTapTime = { left: -9999, right: -9999 };
    this.lastPairTime = -9999;
    this.lastBothConfirmTime = -9999;
    this.pendingJunctionSide = null;
    this.pendingJunctionTime = -9999;
    this.pendingBackCount = 0;
  }

  getPendingStatus(now) {
    if (this.pendingBackCount === 1 && now - this.lastBothConfirmTime <= 1050) {
      return { type: 'back', count: 1 };
    }
    if (this.pendingJunctionSide && now - this.pendingJunctionTime <= 950) {
      return { type: this.pendingJunctionSide, count: 1 };
    }
    return null;
  }

  /**
   * Feed a tap event ('left' | 'right' | 'both') at timestamp `now` (ms).
   * context: { atJunction: boolean, isDeadEnd: boolean }
   * Returns command:
   *   { cmd: 'step-left' | 'step-right' | 'turn-left' | 'turn-right' | 'turn-back' | 'pending-left' | 'pending-right' | 'pending-back' | 'none' }
   */
  registerTap(side, now, context = {}) {
    if (side === 'both') {
      return this._registerSimultaneousTap(now);
    }

    const other = side === 'left' ? 'right' : 'left';
    const dtOther = now - this.lastTapTime[other];
    this.lastTapTime[side] = now;

    // 1. Check for simultaneous both-hand tap (within 220ms of opposite hand)
    if (dtOther <= 220 && now - this.lastPairTime > 260) {
      this.lastPairTime = now;
      return this._registerSimultaneousTap(now);
    }

    // 2. At a Fork Junction -> require same-side double-tap (L×2 = Left, R×2 = Right)!
    if (context.atJunction) {
      if (this.pendingJunctionSide === side && now - this.pendingJunctionTime <= 950) {
        this.pendingJunctionSide = null;
        this.pendingJunctionTime = -9999;
        this.pendingBackCount = 0;
        return { cmd: side === 'left' ? 'turn-left' : 'turn-right' };
      }
      this.pendingJunctionSide = side;
      this.pendingJunctionTime = now;
      return { cmd: side === 'left' ? 'pending-left' : 'pending-right' };
    }

    // 3. Normal corridor / approaching node -> immediate step!
    this.pendingJunctionSide = null;
    return { cmd: side === 'left' ? 'step-left' : 'step-right' };
  }

  _registerSimultaneousTap(now) {
    this.pendingJunctionSide = null;
    if (this.pendingBackCount === 1 && now - this.lastBothConfirmTime <= 1050) {
      this.pendingBackCount = 0;
      this.lastBothConfirmTime = -9999;
      return { cmd: 'turn-back' };
    }
    this.pendingBackCount = 1;
    this.lastBothConfirmTime = now;
    return { cmd: 'pending-back' };
  }
}
