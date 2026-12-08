import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MAZE_NODES } from '../src/game/mazeGraph.js';

const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
const clearStart = main.indexOf('function showStageClearModal(');
const clearEnd = main.indexOf('// Intro Prologue & Tutorial Button Wiring', clearStart);
const clearModal = main.slice(clearStart, clearEnd);
const archiveStart = main.indexOf('function openLoreReader(');
const archiveEnd = main.indexOf('// Floating 3D badges', archiveStart);
const archiveReader = main.slice(archiveStart, archiveEnd);
const focusRule = css.match(/\.story-focus\s*\{[^}]*\}/)?.[0] ?? '';
const proverbRule = css.match(/\.story-focus__proverb\s*\{[^}]*\}/)?.[0] ?? '';
const eventRule = css.match(/\.story-focus__event\s*\{[^}]*\}/)?.[0] ?? '';
const mobileRules = css.match(/@media \(max-width: 680px\)\s*\{[\s\S]*$/)?.[0] ?? '';

test('completion stats use a block container for story-card markup', () => {
  assert.match(main, /<div id="modalDesc"><\/div>/);
});

test('all level proverbs and clear-story text use the shared prominent story card', () => {
  assert.ok(MAZE_NODES.filter((node) => node.proverb).length >= 9);
  assert.match(clearModal, /story-focus__proverb/);
  assert.match(clearModal, /node\.proverb/);
  assert.match(clearModal, /story-focus__event/);
  assert.match(clearModal, /node\.storyClear/);
  assert.match(css, /\.story-focus\s*\{/);
  assert.match(proverbRule, /font-size:\s*2[0-9]px/);
  assert.match(eventRule, /font-size:\s*1[8-9]px/);
  assert.match(focusRule, /overflow-wrap:\s*anywhere/);
});

test('ending epilogues, collectible writing and story captions receive story emphasis', () => {
  assert.match(clearModal, /story-focus--ending/);
  assert.match(clearModal, /end\.epilogue/);
  assert.match(clearModal, /story-letter/);
  assert.match(archiveReader, /letter-box story-letter/);
  assert.match(main, /classList\.toggle\('story-copy'/);
  assert.match(css, /\.story-copy\s*\{/);
  assert.match(css, /\.voice-caption \.voice-caption-zh\s*\{[^}]*font-size:\s*20px/);
  assert.match(mobileRules, /\.story-focus__proverb\s*\{[^}]*font-size:\s*19px/);
  assert.match(mobileRules, /\.voice-caption \.voice-caption-zh\s*\{[^}]*font-size:\s*18px/);
  assert.match(css, /\.story-letter\s*\{/);
});
