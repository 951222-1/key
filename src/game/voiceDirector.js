// One semantic trigger per moment, independent of UI refresh/frame rate.
export class VoiceDirector {
  constructor(player) {
    this.player = player;
  }

  enterNode(node, { missing = false, cleared = false } = {}) {
    if (!node || !this.player.setScene(`node:${node.id}`)) return;
    if (!cleared) this.player.speak(`${missing ? 'missing' : 'enter'}_${node.id.toLowerCase()}`);
  }

  clearNode(node, ending = null) {
    if (!this.player.setScene(`clear:${node.id}:${ending ?? 'story'}`)) return;
    if (ending) {
      this.player.speak(`ending_${ending.toLowerCase()}_sylva`);
      this.player.speak(`ending_${ending.toLowerCase()}_master`);
    } else {
      this.player.speak(`clear_${node.id.toLowerCase()}`);
      if (node.proverb) this.player.speak(`proverb_${node.id.toLowerCase()}`);
    }
  }

  tutorial(step, mode) {
    if (!this.player.setScene(`tutorial:${step}:${mode}`)) return;
    const action = ['walk', 'pinch', 'fist', 'turn'][step];
    this.player.speak(action ? `tutorial_${action}_${mode}` : 'tutorial_ready');
  }

  tune(hasWatch) {
    if (this.player.setScene('tune:B3')) this.player.speak(hasWatch ? 'tune_watch' : 'tune_no_watch');
  }

  lore(itemId) {
    this.player.setScene(`lore:${itemId}`);
    this.player.stop();
    this.player.speak(`lore_${itemId.replaceAll('-', '_')}`);
  }
}
