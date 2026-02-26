import { app, dialog, ipcMain } from 'electron';
import ElectronStore from 'electron-store';
import { z, ZodError } from 'zod';
import {
  createNoteInputSchema,
  ipcChannels,
  noteCreatedSchema,
  noteDetailSchema,
  noteSummarySchema,
  readNoteInputSchema,
  saveNoteInputSchema,
  searchNotesInputSchema,
  settingsSchema,
  structuredErrorSchema,
  updateSettingsInputSchema,
  workspaceIdInputSchema,
  workspaceSchema,
  type Settings,
  type StructuredError,
  type Workspace,
} from '../../shared/ipcSchemas';
import {
  createNote,
  createWorkspace,
  listNotes,
  readNote,
  saveNote,
  searchNotes,
} from './workspaceService';

interface PersistedState {
  settings: Settings;
  workspaces: Workspace[];
}

interface TypedStore<T extends object> {
  get<K extends keyof T>(key: K): T[K];
  set<K extends keyof T>(key: K, value: T[K]): void;
}

const defaults: PersistedState = {
  settings: {
    openAtLogin: false,
    theme: 'light',
  },
  workspaces: [],
};

const StoreCtor = ElectronStore as unknown as new <T extends object>(options: {
  name: string;
  defaults: T;
}) => TypedStore<T>;

const store = new StoreCtor<PersistedState>({
  name: 'workspace-scratchpad',
  defaults,
});

class ScratchpadError extends Error {
  public readonly code: string;
  public readonly details?: unknown;

  constructor(code: string, message: string, details?: unknown) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

const unknownPayloadSchema = z.unknown().optional();

const toStructuredError = (error: unknown): StructuredError => {
  if (error instanceof ScratchpadError) {
    return {
      code: error.code,
      message: error.message,
      details: error.details,
    };
  }

  if (error instanceof ZodError) {
    return {
      code: 'VALIDATION_ERROR',
      message: 'Invalid IPC payload',
      details: error.flatten(),
    };
  }

  if (error instanceof Error) {
    try {
      return structuredErrorSchema.parse(JSON.parse(error.message));
    } catch {
      return {
        code: 'INTERNAL_ERROR',
        message: error.message,
      };
    }
  }

  return {
    code: 'INTERNAL_ERROR',
    message: 'Unknown error',
    details: error,
  };
};

const withValidation = <TInput, TOutput>(
  inputSchema: z.ZodType<TInput>,
  outputSchema: z.ZodType<TOutput>,
  handler: (input: TInput) => Promise<TOutput>,
) => {
  return async (_event: Electron.IpcMainInvokeEvent, rawInput: unknown): Promise<TOutput> => {
    try {
      const input = inputSchema.parse(rawInput);
      const result = await handler(input);
      return outputSchema.parse(result);
    } catch (error) {
      const structuredError = toStructuredError(error);
      console.error('[scratchpad][ipc]', structuredError);
      throw new Error(JSON.stringify(structuredError));
    }
  };
};

const getWorkspaceById = (workspaceId: string): Workspace => {
  const workspaces = workspaceSchema.array().parse(store.get('workspaces') ?? []);
  const workspace = workspaces.find((item) => item.id === workspaceId);

  if (!workspace) {
    throw new ScratchpadError('WORKSPACE_NOT_FOUND', 'Workspace not found', { workspaceId });
  }

  return workspace;
};

const setWorkspaces = (workspaces: Workspace[]): void => {
  store.set('workspaces', workspaceSchema.array().parse(workspaces));
};

const applyOpenAtLogin = (openAtLogin: boolean): void => {
  try {
    app.setLoginItemSettings({ openAtLogin });
  } catch (error) {
    console.warn('[scratchpad][settings] Unable to update open-at-login:', error);
  }
};

export const registerIpcHandlers = (): void => {
  const channels = Object.values(ipcChannels);
  for (const channel of channels) {
    ipcMain.removeHandler(channel);
  }

  ipcMain.handle(
    ipcChannels.selectWorkspace,
    withValidation(unknownPayloadSchema, workspaceSchema, async () => {
      const result = await dialog.showOpenDialog({
        title: 'Select workspace folder',
        properties: ['openDirectory'],
      });

      if (result.canceled || result.filePaths.length === 0) {
        throw new ScratchpadError('USER_CANCELED', 'Workspace selection canceled by user');
      }

      const workspace = workspaceSchema.parse(createWorkspace(result.filePaths[0]));
      const existing = workspaceSchema.array().parse(store.get('workspaces') ?? []);
      const deduped = [workspace, ...existing.filter((item: Workspace) => item.id !== workspace.id)];
      setWorkspaces(deduped);

      return workspace;
    }),
  );

  ipcMain.handle(
    ipcChannels.getWorkspaces,
    withValidation(unknownPayloadSchema, workspaceSchema.array(), async () => {
      return workspaceSchema.array().parse(store.get('workspaces') ?? []);
    }),
  );

  ipcMain.handle(
    ipcChannels.listNotes,
    withValidation(workspaceIdInputSchema, noteSummarySchema.array(), async ({ workspaceId }) => {
      const workspace = getWorkspaceById(workspaceId);
      return listNotes(workspace.path);
    }),
  );

  ipcMain.handle(
    ipcChannels.readNote,
    withValidation(readNoteInputSchema, noteDetailSchema, async ({ workspaceId, noteId }) => {
      const workspace = getWorkspaceById(workspaceId);
      return readNote(workspace.path, noteId);
    }),
  );

  ipcMain.handle(
    ipcChannels.saveNote,
    withValidation(saveNoteInputSchema, z.boolean(), async ({ workspaceId, noteId, content }) => {
      const workspace = getWorkspaceById(workspaceId);
      return saveNote(workspace.path, noteId, content);
    }),
  );

  ipcMain.handle(
    ipcChannels.createNote,
    withValidation(createNoteInputSchema, noteCreatedSchema, async ({ workspaceId, filename }) => {
      const workspace = getWorkspaceById(workspaceId);
      return createNote(workspace.path, filename);
    }),
  );

  ipcMain.handle(
    ipcChannels.searchNotes,
    withValidation(searchNotesInputSchema, noteSummarySchema.array(), async ({ workspaceId, query }) => {
      const workspace = getWorkspaceById(workspaceId);
      return searchNotes(workspace.path, query);
    }),
  );

  ipcMain.handle(
    ipcChannels.getSettings,
    withValidation(unknownPayloadSchema, settingsSchema, async () => {
      return settingsSchema.parse(store.get('settings') ?? defaults.settings);
    }),
  );

  ipcMain.handle(
    ipcChannels.updateSettings,
    withValidation(updateSettingsInputSchema, settingsSchema, async ({ settings }) => {
      const currentSettings = settingsSchema.parse(store.get('settings') ?? defaults.settings);
      const mergedSettings = settingsSchema.parse({
        ...currentSettings,
        ...settings,
      });

      if (settings.openAtLogin !== undefined) {
        applyOpenAtLogin(mergedSettings.openAtLogin);
      }

      store.set('settings', mergedSettings);
      return mergedSettings;
    }),
  );
};

// TODO: future secret storage should use keytar + OS keychain, never electron-store.
export interface SecretStorage {
  getSecret(key: string): Promise<string | null>;
  setSecret(key: string, value: string): Promise<void>;
}
