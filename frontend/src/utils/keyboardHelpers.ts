const TEXT_INPUT_TYPES = new Set([
  '',
  'text',
  'search',
  'number',
  'email',
  'password',
  'url',
  'tel',
  'date',
  'time',
  'datetime-local',
]);

/**
 * Returns true ONLY when the user is actively focused inside a text/number entry control.
 * Sliders (<input type="range">), checkboxes, radios, color pickers, and buttons return false
 * so keyboard shortcuts (Ctrl+Z, [, ], E, B, Space, Delete, etc.) keep working seamlessly!
 */
export function isTextInputTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as {
    tagName?: string;
    type?: string;
    isContentEditable?: boolean;
  };
  if (el.isContentEditable) return true;
  const tag = (el.tagName || '').toUpperCase();
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const inputType = (el.type || '').toLowerCase();
    return TEXT_INPUT_TYPES.has(inputType);
  }
  return false;
}
