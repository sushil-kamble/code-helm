import { create } from 'zustand';
import type { Workspace } from '../../shared/ipcSchemas';
import { getBridgeErrorCode } from './helpers';

interface WorkspaceState {
  initialized: boolean;
  workspaces: Workspace[];
  bootstrap: () => Promise<void>;
  addWorkspace: () => Promise<Workspace | null>;
}

export const useWorkspaceStore = create<WorkspaceState>((set) => ({
  initialized: false,
  workspaces: [],

  bootstrap: async () => {
    const workspaces = await window.scratchpad.getWorkspaces();
    set({ initialized: true, workspaces });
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
}));
