/* Every action in the game, its default keys and pad button, and the names shown on screen. */
export const ACTIONS = [
  ['f', 'Move forward', ['KeyW']], ['b', 'Move back', ['KeyS']], ['l', 'Move left', ['KeyA']], ['r', 'Move right', ['KeyD']],
  ['jump', 'Jump, then fly or climb', ['Space'], 0], ['down', 'Descend or dive', ['KeyC'], 6], ['drop', 'Stop flying', ['KeyX'], 1], ['boost', 'Dash, sprint, boost', ['ShiftLeft', 'ShiftRight'], 7],
  ['attack', 'Strike', ['KeyJ', 'Mouse0'], 2], ['bolt', 'Sound bolt', ['KeyK', 'Mouse2'], 3], ['beam', 'Naad Beam (hold)', ['KeyT', 'Mouse1'], 13], ['slam', 'Taal Slam', ['KeyQ'], 11], ['shield', 'Shield and parry', ['KeyF'], 4], ['slow', 'Slow time', ['KeyR'], 10], ['ult', 'Goonj (ring full)', ['KeyG'], 12],
  ['interact', 'Use, or get in a vehicle', ['KeyE'], 5], ['map', 'Map', ['KeyM'], 8], ['pause', 'Pause', ['KeyP'], 9], ['snow', 'Snow on or off', ['KeyN']],
  ['lu', 'Look up', ['ArrowUp']], ['ld', 'Look down', ['ArrowDown']], ['ll', 'Look left', ['ArrowLeft']], ['lr', 'Look right', ['ArrowRight']]];
export const MOVES = { f: 1, b: 1, l: 1, r: 1, lu: 1, ld: 1, ll: 1, lr: 1 };
export const defaults = () => ({ keys: Object.fromEntries(ACTIONS.map(a => [a[0], [...a[2]]])), pad: Object.fromEntries(ACTIONS.filter(a => a[3] !== undefined).map(a => [a[0], a[3]])) });
const NAMES = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Alt', AltRight: 'Right Alt', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace', CapsLock: 'Caps Lock', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\' };
let layout = null; try { navigator.keyboard && navigator.keyboard.getLayoutMap && navigator.keyboard.getLayoutMap().then(m => layout = m, () => { }); } catch { }
export const keyName = c => { if (!c) return '—'; if (NAMES[c]) return NAMES[c]; const l = layout && layout.get(c); return l ? l.toUpperCase() : c.replace(/^Key|^Digit/, '').replace('Numpad', 'Num '); };
const PADS = { xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L stick', 'R stick'], ps: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3'], nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', 'L stick', 'R stick'] };
export const padStyle = id => /054c|playstation|dualsense|dualshock|wireless controller/i.test(id) ? 'ps' : /057e|nintendo|switch|joy-con/i.test(id) ? 'nintendo' : 'xbox';
export const padName = (i, s = 'xbox') => i === undefined || i === null ? '—' : (PADS[s] || PADS.xbox)[i] || ['D-pad ↑', 'D-pad ↓', 'D-pad ←', 'D-pad →', 'Home', 'Touchpad'][i - 12] || `Button ${i + 1}`;
