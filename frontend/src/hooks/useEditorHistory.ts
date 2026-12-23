import { useCallback, useEffect, useReducer } from 'react';
import type { EditorState, ExportSnapshot, HistoryState } from '../types/editor';
import { isTextInputTarget } from '../utils/keyboardHelpers';

export type HistoryAction<T> =
  | { type: 'COMMIT_EDIT'; nextState: T }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'RESET_TO_STATE'; targetState: T };

const MAX_HISTORY_ENTRIES = 50;

export function areStatesEqual<T>(a: T, b: T): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function historyReducer<T>(
  state: HistoryState<T>,
  action: HistoryAction<T>
): HistoryState<T> {
  switch (action.type) {
    case 'COMMIT_EDIT': {
      if (areStatesEqual(state.present, action.nextState)) {
        return state;
      }
      const nextPast = [...state.past, structuredClone(state.present)].slice(-MAX_HISTORY_ENTRIES);
      return {
        past: nextPast,
        present: structuredClone(action.nextState),
        future: [],
      };
    }
    case 'UNDO': {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      const nextPast = state.past.slice(0, -1);
      return {
        past: nextPast,
        present: structuredClone(previous),
        future: [structuredClone(state.present), ...state.future],
      };
    }
    case 'REDO': {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      const nextFuture = state.future.slice(1);
      return {
        past: [...state.past, structuredClone(state.present)].slice(-MAX_HISTORY_ENTRIES),
        present: structuredClone(next),
        future: nextFuture,
      };
    }
    case 'RESET_TO_STATE': {
      if (areStatesEqual(state.present, action.targetState)) {
        return state;
      }
      return {
        past: [...state.past, structuredClone(state.present)].slice(-MAX_HISTORY_ENTRIES),
        present: structuredClone(action.targetState),
        future: [],
      };
    }
    default:
      return state;
  }
}

export function createInitialHistory<T>(initialState: T): HistoryState<T> {
  return {
    past: [],
    present: structuredClone(initialState),
    future: [],
  };
}

export function useEditorHistory(
  initialState: EditorState,
  latestExport?: ExportSnapshot | null
) {
  const [history, dispatch] = useReducer(
    historyReducer<EditorState>,
    initialState,
    createInitialHistory
  );

  const commitEdit = useCallback((nextState: EditorState) => {
    dispatch({ type: 'COMMIT_EDIT', nextState });
  }, []);

  const undo = useCallback(() => {
    dispatch({ type: 'UNDO' });
  }, []);

  const redo = useCallback(() => {
    dispatch({ type: 'REDO' });
  }, []);

  const resetToLastExport = useCallback(() => {
    if (!latestExport) return;
    dispatch({ type: 'RESET_TO_STATE', targetState: latestExport.editorState });
  }, [latestExport]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTextInputTarget(e.target)) {
        return;
      }
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;

      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault();
        redo();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo]);

  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;
  const isDraftModifiedSinceExport = latestExport
    ? !areStatesEqual(history.present, latestExport.editorState)
    : history.past.length > 0;

  return {
    history,
    present: history.present,
    canUndo,
    canRedo,
    isDraftModifiedSinceExport,
    commitEdit,
    undo,
    redo,
    resetToLastExport,
  };
}
