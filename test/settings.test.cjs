const test = require('node:test'),
  assert = require('node:assert/strict')
const { shortcuts, assign, combo } = require('../core/shortcuts.cjs')
test('shortcut conflict detection and swap', () => {
  assert.equal(assign(shortcuts, 'focus', 'Space').conflict, 'tap')
  const swapped = assign(shortcuts, 'focus', 'Space', true).next
  assert.equal(swapped.tap, 'Mod+K')
  assert.equal(swapped.focus, 'Space')
  assert.equal(combo({ key: 'K', code: 'KeyK', metaKey: true }, true), 'Mod+K')
  assert.equal(combo({ key: 'K', code: 'KeyK', ctrlKey: true }, false), 'Mod+K')
})
