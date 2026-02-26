import { dialog, ipcMain } from 'electron';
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
  updateSettingsInputSchema,
  workspaceIdInputSchema,
  workspaceSchema,
} from '../../shared/ipcSchemas';
import type { WorkspaceService } from '../services/WorkspaceService';
import type { NoteService } from '../services/NoteService';
import type { SettingsService } from '../services/SettingsService';
import { IpcError, withValidation } from './validation';

const unknownPayloadSchema = z.unknown().optional();

export interface HandlerDependencies {
  workspaceService: WorkspaceService;
  noteService: NoteService;
  settingsService: SettingsService;
}

export const registerIpcHandlers = ({
  workspaceService,
  noteService,
  settingsService,
}: HandlerDependencies): void => {
  const channels = Object.values(ipcChannels);
  for (const channel of channels) {
    ipcMain.removeHandler(channel);
  }

  // — Workspace ——————————————————————————————————————————

  ipcMain.handle(
    ipcChannels.selectWorkspace,
    withValidation(unknownPayloadSchema, workspaceSchema, async () => {
      const result = await dialog.showOpenDialog({
        title: 'Select workspace folder',
        properties: ['openDirectory'],
      });

      if (result.canceled || result.filePaths.length === 0) {
        throw new IpcError('USER_CANCELED', 'Workspace selection canceled by user');
      }

      return workspaceService.add(result.filePaths[0]);
    }),
  );

  ipcMain.handle(
    ipcChannels.getWorkspaces,
    withValidation(unknownPayloadSchema, workspaceSchema.array(), async () => {
      return workspaceService.list();
    }),
  );

  // — Notes —————————————————————————————————————————————

  ipcMain.handle(
    ipcChannels.listNotes,
    withValidation(workspaceIdInputSchema, noteSummarySchema.array(), async ({ workspaceId }) => {
      const workspace = workspaceService.findById(workspaceId);
      return noteService.list(workspace.path);
    }),
  );

  ipcMain.handle(
    ipcChannels.readNote,
    withValidation(readNoteInputSchema, noteDetailSchema, async ({ workspaceId, noteId }) => {
      const workspace = workspaceService.findById(workspaceId);
      return noteService.read(workspace.path, noteId);
    }),
  );

  ipcMain.handle(
    ipcChannels.saveNote,
    withValidation(saveNoteInputSchema, z.boolean(), async ({ workspaceId, noteId, content }) => {
      const workspace = workspaceService.findById(workspaceId);
      return noteService.save(workspace.path, noteId, content);
    }),
  );

  ipcMain.handle(
    ipcChannels.createNote,
    withValidation(createNoteInputSchema, noteCreatedSchema, async ({ workspaceId, filename }) => {
      const workspace = workspaceService.findById(workspaceId);
      return noteService.create(workspace.path, filename);
    }),
  );

  ipcMain.handle(
    ipcChannels.searchNotes,
    withValidation(searchNotesInputSchema, noteSummarySchema.array(), async ({ workspaceId, query }) => {
      const workspace = workspaceService.findById(workspaceId);
      return noteService.search(workspace.path, query);
    }),
  );

  // — Settings ——————————————————————————————————————————

  ipcMain.handle(
    ipcChannels.getSettings,
    withValidation(unknownPayloadSchema, settingsSchema, async () => {
      return settingsService.get();
    }),
  );

  ipcMain.handle(
    ipcChannels.updateSettings,
    withValidation(updateSettingsInputSchema, settingsSchema, async ({ settings }) => {
      return settingsService.update(settings);
    }),
  );
};
