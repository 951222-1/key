import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');

test('archive voice controls do not repeat the full letter and small-screen dialogs stay above the camera', () => {
  assert.match(main, /line\.trigger === 'lore'/);
  assert.ok(main.includes('中文全文請見上方文件'));
  assert.match(css, /@media \(max-width: 680px\)[\s\S]*?\.modal-backdrop\s*\{\s*z-index: 50/);
  assert.match(css, /\.voice-caption-controls button\s*\{\s*min-height: 48px/);
});
