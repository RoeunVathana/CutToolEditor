import { describe, expect, it } from 'vitest';
import { DEFAULT_SCHOOL_PROMO_EDITOR_STATE, type ExportSnapshot } from '../types/editor';
import { createInitialHistory, historyReducer } from './useEditorHistory';
import { createImmutableExportSnapshot } from '../services/exportService';

describe('Issue #816 — Undoable Audio & Caption Edit Workflow + Immutable Exports', () => {
  it('completes the 20s school promotion video workflow with immutable Export v1 & Export v2', () => {
    // 1. User opens the project
    let history = createInitialHistory(DEFAULT_SCHOOL_PROMO_EDITOR_STATE);
    const exports: ExportSnapshot[] = [];

    // 2. User exports the original video as Export v1
    const exportV1 = createImmutableExportSnapshot(
      exports,
      history.present,
      'School Promotion 20s'
    );
    exports.unshift(exportV1);

    expect(exportV1.version).toBe(1);
    expect(exportV1.editorState.voiceoverVolume).toBe(100);
    expect(exportV1.editorState.backgroundMusicVolume).toBe(40);
    expect(exportV1.editorState.captionColor).toBe('#ffffff');
    expect(exportV1.editorState.captionPosition).toBe('bottom');

    // 3. Change voiceover volume 100% -> 80%
    history = historyReducer(history, {
      type: 'COMMIT_EDIT',
      nextState: { ...history.present, voiceoverVolume: 80 },
    });
    // 4. Change background music 40% -> 25%
    history = historyReducer(history, {
      type: 'COMMIT_EDIT',
      nextState: { ...history.present, backgroundMusicVolume: 25 },
    });
    // 5. Change caption color white -> yellow
    history = historyReducer(history, {
      type: 'COMMIT_EDIT',
      nextState: { ...history.present, captionColor: '#facc15' },
    });
    // 6. Change caption position bottom -> center
    history = historyReducer(history, {
      type: 'COMMIT_EDIT',
      nextState: { ...history.present, captionPosition: 'center' },
    });

    expect(history.past).toHaveLength(4);
    expect(history.present.captionPosition).toBe('center');

    // 7-8. Undo once -> latest caption change (center -> bottom) is undone
    history = historyReducer(history, { type: 'UNDO' });
    expect(history.present.captionPosition).toBe('bottom');
    expect(history.present.captionColor).toBe('#facc15');
    expect(history.future).toHaveLength(1);

    // 9-10. Undo again -> previous caption change (yellow -> white) is undone
    history = historyReducer(history, { type: 'UNDO' });
    expect(history.present.captionColor).toBe('#ffffff');
    expect(history.present.backgroundMusicVolume).toBe(25);
    expect(history.future).toHaveLength(2);

    // 11-12. Redo once -> only most recent undone change (white -> yellow) is restored
    history = historyReducer(history, { type: 'REDO' });
    expect(history.present.captionColor).toBe('#facc15');
    expect(history.present.captionPosition).toBe('bottom');
    expect(history.future).toHaveLength(1);

    // 13-14. New edit after Undo -> old Redo history must be cleared
    history = historyReducer(history, {
      type: 'COMMIT_EDIT',
      nextState: { ...history.present, captionFontSize: 28 },
    });
    expect(history.future).toHaveLength(0);
    expect(history.present.captionFontSize).toBe(28);

    // 15. Export current draft as Export v2; Export v1 remains untouched
    const exportV2 = createImmutableExportSnapshot(
      exports,
      history.present,
      'School Promotion 20s'
    );
    exports.unshift(exportV2);

    expect(exportV2.version).toBe(2);
    expect(exportV2.editorState.voiceoverVolume).toBe(80);
    expect(exportV2.editorState.captionColor).toBe('#facc15');
    expect(exportV2.editorState.captionFontSize).toBe(28);

    // Verify Export v1 immutability
    expect(exportV1.editorState.voiceoverVolume).toBe(100);
    expect(exportV1.editorState.backgroundMusicVolume).toBe(40);
    expect(exportV1.editorState.captionColor).toBe('#ffffff');
    expect(exportV1.editorState.captionPosition).toBe('bottom');
  });

  it('Acceptance Test: Undo twice returns to Export v1; Redo once restores only most recent undone edit', () => {
    let history = createInitialHistory(DEFAULT_SCHOOL_PROMO_EDITOR_STATE);
    const exportV1 = createImmutableExportSnapshot([], history.present, 'School Promo');

    // Change voiceover volume and caption color
    history = historyReducer(history, {
      type: 'COMMIT_EDIT',
      nextState: { ...history.present, voiceoverVolume: 80 },
    });
    history = historyReducer(history, {
      type: 'COMMIT_EDIT',
      nextState: { ...history.present, captionColor: '#facc15' },
    });

    // Undo twice -> returns to exact Export v1 settings
    history = historyReducer(history, { type: 'UNDO' });
    history = historyReducer(history, { type: 'UNDO' });
    expect(history.present).toEqual(exportV1.editorState);

    // Redo once -> restores only voiceoverVolume = 80, keeping captionColor from Export v1
    history = historyReducer(history, { type: 'REDO' });
    expect(history.present.voiceoverVolume).toBe(80);
    expect(history.present.captionColor).toBe('#ffffff');
  });

  it('Reset to Last Export restores latest export state and leaves Export v1 immutable', () => {
    let history = createInitialHistory(DEFAULT_SCHOOL_PROMO_EDITOR_STATE);
    const exportV1 = createImmutableExportSnapshot([], history.present, 'School Promo');

    history = historyReducer(history, {
      type: 'COMMIT_EDIT',
      nextState: { ...history.present, voiceoverVolume: 55, captionPosition: 'top' },
    });

    history = historyReducer(history, {
      type: 'RESET_TO_STATE',
      targetState: exportV1.editorState,
    });

    expect(history.present).toEqual(exportV1.editorState);
    expect(history.future).toHaveLength(0);
    expect(history.past.length).toBeGreaterThan(0);
  });
});
