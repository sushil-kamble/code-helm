import { create } from 'zustand';
import type { NoteSummary } from '../../shared/ipcSchemas';

interface NoteState {
  notesByWorkspace: Record<string, NoteSummary[]>;
  selectedNoteIdByWorkspace: Record<string, string | null>;
  draftsByWorkspace: Record<string, Record<string, string>>;
  searchByWorkspace: Record<string, string>;

  refreshNotes: (workspaceId: string) => Promise<void>;
  setSearchQuery: (workspaceId: string, query: string) => void;
  selectNote: (workspaceId: string, noteId: string) => Promise<void>;
  updateDraft: (workspaceId: string, noteId: string, content: string) => void;
  createNote: (workspaceId: string, filename: string) => Promise<void>;
  saveSelectedNote: (workspaceId: string) => Promise<void>;
}

export const useNoteStore = create<NoteState>((set, get) => ({
  notesByWorkspace: {},
  selectedNoteIdByWorkspace: {},
  draftsByWorkspace: {},
  searchByWorkspace: {},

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
}));
