const test = require('node:test');
const assert = require('node:assert/strict');
const { reloadShortcut } = require('../src/lib/reload-shortcut');

test('atalhos recarregam somente o jogo e respeitam a configuração', () => {
  const input = { type: 'keyDown', key: 'r', control: true };
  assert.equal(reloadShortcut(input, 'both'), 'normal');
  assert.equal(reloadShortcut({ ...input, shift: true }, 'both'), 'hard');
  assert.equal(reloadShortcut({ ...input, shift: true }, 'F5'), 'blocked');
  assert.equal(reloadShortcut({ type: 'keyDown', key: 'F5' }, 'both'), 'hard');
  assert.equal(reloadShortcut({ type: 'keyDown', key: 'F5' }, 'Ctrl+Shift+R'), 'blocked');
  assert.equal(reloadShortcut({ ...input, type: 'keyUp' }, 'both'), null);
  assert.equal(reloadShortcut({ ...input, isAutoRepeat: true }, 'both'), 'blocked');
});
