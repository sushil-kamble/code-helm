import { create } from 'zustand';
import type { WorkspaceRef } from '../../shared/ipcSchemas';
import { getBridgeErrorCode } from './helpers';

interface WorkspaceState {
  initialized: boolean;
  workspaces: WorkspaceRef[];
  activeWorkspaceId: string | null;
  loadWorkspaces: () => Promise<void>;
  importWorkspace: () => Promise<WorkspaceRef | null>;
  setActiveWorkspace: (workspaceId: string) => void;
}

function resolveActiveWorkspace(
  workspaces: WorkspaceRef[],
  currentActiveWorkspaceId: string | null,
): string | null {
  if (currentActiveWorkspaceId && workspaces.some((workspace) => workspace.id === currentActiveWorkspaceId)) {
    return currentActiveWorkspaceId;
  }

  return workspaces[0]?.id ?? null;
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  initialized: false,
  workspaces: [],
  activeWorkspaceId: null,

  loadWorkspaces: async () => {
    const workspaces = await window.codeHelm.listWorkspaces();

    set((state) => ({
      initialized: true,
      workspaces,
      activeWorkspaceId: resolveActiveWorkspace(workspaces, state.activeWorkspaceId),
    }));
  },

  importWorkspace: async () => {
    try {
      const workspace = await window.codeHelm.importWorkspace();

      set((state) => {
        const nextWorkspaces = [workspace, ...state.workspaces.filter((item) => item.id !== workspace.id)];
        return {
          workspaces: nextWorkspaces,
          activeWorkspaceId: workspace.id,
        };
      });

      return workspace;
    } catch (error) {
      if (getBridgeErrorCode(error) === 'USER_CANCELED') {
        return null;
      }
      throw error;
    }
  },

  setActiveWorkspace: (workspaceId) => {
    const exists = get().workspaces.some((workspace) => workspace.id === workspaceId);
    if (!exists) {
      return;
    }

    set({ activeWorkspaceId: workspaceId });
  },
}));
