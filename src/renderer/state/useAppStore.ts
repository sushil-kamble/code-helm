import { create } from 'zustand';
import type {
  NoteSummary,
  Settings,
  SettingsUpdate,
  Workspace,
} from '../../../shared/ipcSchemas';

interface ScratchpadBridgeError extends Error {
  code?: string;
  details?: unknown;
}

interface AppState {
  initialized: boolean;
  workspaces: Workspace[];
  settings: Settings;
  notesByWorkspace: Record<string, NoteSummary[]>;
  selectedNoteIdByWorkspace: Record<string, string | null>;
  draftsByWorkspace: Record<string, Record<string, string>>;
  searchByWorkspace: Record<string, string>;
  bootstrap: () => Promise<void>;
  addWorkspace: () => Promise<Workspace | null>;
  refreshNotes: (workspaceId: string) => Promise<void>;
  setSearchQuery: (workspaceId: string, query: string) => void;
  selectNote: (workspaceId: string, noteId: string) => Promise<void>;
  updateDraft: (workspaceId: string, noteId: string, content: string) => void;
  createNote: (workspaceId: string, filename: string) => Promise<void>;
  saveSelectedNote: (workspaceId: string) => Promise<void>;
  updateSettings: (settings: SettingsUpdate) => Promise<void>;
}

const defaultSettings: Settings = {
  openAtLogin: false,
  theme: 'light',
};

const getBridgeErrorCode = (error: unknown): string | undefined => {
  if (error && typeof error === 'object' && 'code' in error) {
    return (error as ScratchpadBridgeError).code;
  }

  return undefined;
};

export const getErrorMessage = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message;
  }

  return 'Unexpected error';
};

export const useAppStore = create<AppState>((set, get) => ({
  initialized: false,
  workspaces: [],
  settings: defaultSettings,
  notesByWorkspace: {},
  selectedNoteIdByWorkspace: {},
  draftsByWorkspace: {},
  searchByWorkspace: {},

  bootstrap: async () => {
    const [workspaces, settings] = await Promise.all([
      window.scratchpad.getWorkspaces(),
      window.scratchpad.getSettings(),
    ]);

    set({
      initialized: true,
      workspaces,
      settings,
    });
  },

  addWorkspace: async () => {
    try {
      const workspace = await window.scratchpad.selectWorkspace();

      set((state) => ({
        workspaces: [workspace, ...state.workspaces.filter((item) => item.id !== workspace.id)],
      }));

      return workspace;
    } catch (error) {
      if (getBridgeErrorCode(error) === 'USER_CANCELED') {
        return null;
      }

      throw error;
    }
  },

  refreshNotes: async (workspaceId) => {
    const query = get().searchByWorkspace[workspaceId] ?? '';
    const notes = query.trim()
      ? await window.scratchpad.searchNotes(workspaceId, query)
      : await window.scratchpad.listNotes(workspaceId);

    set((state) => {
      const currentSelected = state.selectedNoteIdByWorkspace[workspaceId] ?? null;
      const noteStillExists = currentSelected
        ? notes.some((note) => note.id === currentSelected)
        : false;

      return {
        notesByWorkspace: {
          ...state.notesByWorkspace,
          [workspaceId]: notes,
        },
        selectedNoteIdByWorkspace: {
          ...state.selectedNoteIdByWorkspace,
          [workspaceId]: noteStillExists ? currentSelected : notes[0]?.id ?? null,
        },
      };
    });

    const selectedNoteId = get().selectedNoteIdByWorkspace[workspaceId];
    if (selectedNoteId) {
      const drafts = get().draftsByWorkspace[workspaceId] ?? {};
      if (!drafts[selectedNoteId]) {
        await get().selectNote(workspaceId, selectedNoteId);
      }
    }
  },

  setSearchQuery: (workspaceId, query) => {
    set((state) => ({
      searchByWorkspace: {
        ...state.searchByWorkspace,
        [workspaceId]: query,
      },
    }));
  },

  selectNote: async (workspaceId, noteId) => {
    const note = await window.scratchpad.readNote(workspaceId, noteId);

    set((state) => ({
      selectedNoteIdByWorkspace: {
        ...state.selectedNoteIdByWorkspace,
        [workspaceId]: note.id,
      },
      draftsByWorkspace: {
        ...state.draftsByWorkspace,
        [workspaceId]: {
          ...(state.draftsByWorkspace[workspaceId] ?? {}),
          [note.id]: note.content,
        },
      },
    }));
  },

  updateDraft: (workspaceId, noteId, content) => {
    set((state) => ({
      draftsByWorkspace: {
        ...state.draftsByWorkspace,
        [workspaceId]: {
          ...(state.draftsByWorkspace[workspaceId] ?? {}),
          [noteId]: content,
        },
      },
    }));
  },

  createNote: async (workspaceId, filename) => {
    const created = await window.scratchpad.createNote(workspaceId, filename);
    await get().refreshNotes(workspaceId);
    await get().selectNote(workspaceId, created.id);
  },

  saveSelectedNote: async (workspaceId) => {
    const selectedNoteId = get().selectedNoteIdByWorkspace[workspaceId];
    if (!selectedNoteId) {
      return;
    }

    const draft = get().draftsByWorkspace[workspaceId]?.[selectedNoteId] ?? '';
    await window.scratchpad.saveNote(workspaceId, selectedNoteId, draft);
    await get().refreshNotes(workspaceId);
  },

  updateSettings: async (settingsUpdate) => {
    const settings = await window.scratchpad.updateSettings(settingsUpdate);
    set({ settings });
  },
}));
