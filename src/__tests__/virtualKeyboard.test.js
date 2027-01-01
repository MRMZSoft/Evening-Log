import { describe, expect, it } from 'vitest';
import {
  evaluateVirtualKeyboardOpen,
  isTextEditableElement,
} from '../hooks/useVirtualKeyboardOpen';

describe('isTextEditableElement', () => {
  it('recognizes text inputs, textareas, and contentEditable nodes', () => {
    expect(isTextEditableElement({ tagName: 'TEXTAREA' })).toBe(true);
    expect(isTextEditableElement({ tagName: 'INPUT', type: 'text' })).toBe(true);
    expect(isTextEditableElement({ tagName: 'INPUT', type: 'search' })).toBe(true);
    expect(isTextEditableElement({ tagName: 'INPUT', type: 'password' })).toBe(true);
    expect(isTextEditableElement({ tagName: 'DIV', isContentEditable: true })).toBe(true);
  });

  it('ignores non-keyboard inputs and disabled/readonly controls', () => {
    expect(isTextEditableElement({ tagName: 'INPUT', type: 'range' })).toBe(false);
    expect(isTextEditableElement({ tagName: 'INPUT', type: 'date' })).toBe(false);
    expect(isTextEditableElement({ tagName: 'INPUT', type: 'time' })).toBe(false);
    expect(isTextEditableElement({ tagName: 'INPUT', type: 'checkbox' })).toBe(false);
    expect(isTextEditableElement({ tagName: 'BUTTON' })).toBe(false);
    expect(isTextEditableElement({ tagName: 'TEXTAREA', disabled: true })).toBe(false);
    expect(isTextEditableElement({ tagName: 'INPUT', type: 'text', readOnly: true })).toBe(false);
    expect(isTextEditableElement(null)).toBe(false);
  });
});

describe('evaluateVirtualKeyboardOpen', () => {
  it('returns true on mobile when an editable control is focused and height drops significantly', () => {
    expect(
      evaluateVirtualKeyboardOpen({
        viewportWidth: 390,
        currentHeight: 480,
        baselineHeight: 844,
        editableFocused: true,
      })
    ).toBe(true);
  });

  it('returns false when keyboard is dismissed even if textarea remains focused', () => {
    expect(
      evaluateVirtualKeyboardOpen({
        viewportWidth: 390,
        currentHeight: 844,
        baselineHeight: 844,
        editableFocused: true,
      })
    ).toBe(false);
  });

  it('returns false for floating keyboard (zero viewport drop) or small address-bar jitter', () => {
    expect(
      evaluateVirtualKeyboardOpen({
        viewportWidth: 390,
        currentHeight: 790,
        baselineHeight: 844,
        editableFocused: true,
      })
    ).toBe(false);
  });

  it('returns false on tablet/desktop widths or when no editable control is focused', () => {
    expect(
      evaluateVirtualKeyboardOpen({
        viewportWidth: 1024,
        currentHeight: 400,
        baselineHeight: 800,
        editableFocused: true,
      })
    ).toBe(false);

    expect(
      evaluateVirtualKeyboardOpen({
        viewportWidth: 390,
        currentHeight: 480,
        baselineHeight: 844,
        editableFocused: false,
      })
    ).toBe(false);
  });
});
