import { contextBridge, ipcRenderer } from 'electron';
import { z } from 'zod';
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
  type ScratchpadApi,
  type StructuredError,
} from '../../shared/ipcSchemas';

const toStructuredError = (error: unknown): StructuredError => {
  if (error instanceof Error) {
    try {
      return structuredErrorSchema.parse(JSON.parse(error.message));
    } catch {
      return {
        code: 'IPC_ERROR',
        message: error.message,
      };
    }
  }

  return {
    code: 'IPC_ERROR',
    message: 'Unknown IPC error',
    details: error,
  };
};

const throwStructuredError = (error: unknown): never => {
  const parsed = toStructuredError(error);
  const wrapped = new Error(parsed.message) as Error & StructuredError;
  wrapped.code = parsed.code;
  wrapped.details = parsed.details;
  throw wrapped;
};

const invoke = async <TInput, TOutput>(
  channel: string,
  payload: TInput,
  inputSchema: z.ZodType<TInput>,
  outputSchema: z.ZodType<TOutput>,
): Promise<TOutput> => {
  const validatedPayload = inputSchema.parse(payload);

  try {
    const result = await ipcRenderer.invoke(channel, validatedPayload);
    return outputSchema.parse(result);
  } catch (error) {
    return throwStructuredError(error);
  }
};

const api: ScratchpadApi = {
  selectWorkspace: () =>
    invoke(ipcChannels.selectWorkspace, undefined, z.undefined(), workspaceSchema),
  getWorkspaces: () =>
    invoke(ipcChannels.getWorkspaces, undefined, z.undefined(), workspaceSchema.array()),
  listNotes: (workspaceId) =>
    invoke(ipcChannels.listNotes, { workspaceId }, workspaceIdInputSchema, noteSummarySchema.array()),
  readNote: (workspaceId, noteId) =>
    invoke(ipcChannels.readNote, { workspaceId, noteId }, readNoteInputSchema, noteDetailSchema),
  saveNote: (workspaceId, noteId, content) =>
    invoke(
      ipcChannels.saveNote,
      { workspaceId, noteId, content },
      saveNoteInputSchema,
      z.boolean(),
    ),
  createNote: (workspaceId, filename) =>
    invoke(
      ipcChannels.createNote,
      { workspaceId, filename },
      createNoteInputSchema,
      noteCreatedSchema,
    ),
  searchNotes: (workspaceId, query) =>
    invoke(
      ipcChannels.searchNotes,
      { workspaceId, query },
      searchNotesInputSchema,
      noteSummarySchema.array(),
    ),
  getSettings: () => invoke(ipcChannels.getSettings, undefined, z.undefined(), settingsSchema),
  updateSettings: (partialSettings) =>
    invoke(
      ipcChannels.updateSettings,
      { settings: partialSettings },
      updateSettingsInputSchema,
      settingsSchema,
    ),
};

// Preload keeps privileged APIs in the main process and exposes a narrow, typed bridge.
contextBridge.exposeInMainWorld('scratchpad', api);
