import { describe, expect, it } from 'vitest';
import { isTextInputTarget } from './keyboardHelpers';

describe('isTextInputTarget (Keyboard Shortcut Focus Guard)', () => {
  it('blocks shortcuts when typing in text, number, textarea, or select fields', () => {
    expect(isTextInputTarget({ tagName: 'INPUT', type: 'text' } as unknown as EventTarget)).toBe(true);
    expect(isTextInputTarget({ tagName: 'INPUT', type: 'number' } as unknown as EventTarget)).toBe(true);
    expect(isTextInputTarget({ tagName: 'TEXTAREA' } as unknown as EventTarget)).toBe(true);
    expect(isTextInputTarget({ tagName: 'SELECT' } as unknown as EventTarget)).toBe(true);
    expect(isTextInputTarget({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget)).toBe(true);
  });

  it('allows shortcuts when focused on sliders (range), checkboxes, color pickers, buttons, or canvas', () => {
    expect(isTextInputTarget({ tagName: 'INPUT', type: 'range' } as unknown as EventTarget)).toBe(false);
    expect(isTextInputTarget({ tagName: 'INPUT', type: 'checkbox' } as unknown as EventTarget)).toBe(false);
    expect(isTextInputTarget({ tagName: 'INPUT', type: 'color' } as unknown as EventTarget)).toBe(false);
    expect(isTextInputTarget({ tagName: 'BUTTON' } as unknown as EventTarget)).toBe(false);
    expect(isTextInputTarget({ tagName: 'CANVAS' } as unknown as EventTarget)).toBe(false);
  });
});
