function reloadShortcut(input, setting) {
  if (input.type !== 'keyDown' || input.alt || input.meta) return null;
  const key = String(input.key).toLowerCase();
  if (key === 'f5' && !input.control && !input.shift) {
    if (input.isAutoRepeat) return 'blocked';
    return ['F5', 'both'].includes(setting) ? 'hard' : 'blocked';
  }
  if (key === 'r' && input.control) {
    if (input.isAutoRepeat) return 'blocked';
    if (!input.shift) return 'normal';
    return ['Ctrl+Shift+R', 'both'].includes(setting) ? 'hard' : 'blocked';
  }
  return null;
}

module.exports = { reloadShortcut };
