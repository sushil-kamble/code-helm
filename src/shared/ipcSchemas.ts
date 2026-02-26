import { z } from 'zod';

export const ipcChannels = {
  selectWorkspace: 'scratchpad:selectWorkspace',
  getWorkspaces: 'scratchpad:getWorkspaces',
  listNotes: 'scratchpad:listNotes',
  readNote: 'scratchpad:readNote',
  saveNote: 'scratchpad:saveNote',
  createNote: 'scratchpad:createNote',
  searchNotes: 'scratchpad:searchNotes',
  getSettings: 'scratchpad:getSettings',
  updateSettings: 'scratchpad:updateSettings',
} as const;

export const themeSchema = z.enum(['light', 'dark']);

export const workspaceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  path: z.string().min(1),
});

export const noteSummarySchema = z.object({
  id: z.string().min(1),
  filename: z.string().min(1),
  updatedAt: z.string().datetime(),
});

export const noteDetailSchema = z.object({
  id: z.string().min(1),
  filename: z.string().min(1),
  content: z.string(),
});

export const noteCreatedSchema = z.object({
  id: z.string().min(1),
  filename: z.string().min(1),
});

export const settingsSchema = z.object({
  openAtLogin: z.boolean(),
  theme: themeSchema,
});

export const settingsUpdateSchema = settingsSchema.partial();

export const structuredErrorSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  details: z.unknown().optional(),
});

export const workspaceIdInputSchema = z.object({
  workspaceId: z.string().min(1),
});

export const readNoteInputSchema = z.object({
  workspaceId: z.string().min(1),
  noteId: z.string().min(1),
});

export const saveNoteInputSchema = z.object({
  workspaceId: z.string().min(1),
  noteId: z.string().min(1),
  content: z.string(),
});

export const createNoteInputSchema = z.object({
  workspaceId: z.string().min(1),
  filename: z.string().min(1),
});

export const searchNotesInputSchema = z.object({
  workspaceId: z.string().min(1),
  query: z.string(),
});

export const updateSettingsInputSchema = z.object({
  settings: settingsUpdateSchema,
});

export type Theme = z.infer<typeof themeSchema>;
export type Workspace = z.infer<typeof workspaceSchema>;
export type NoteSummary = z.infer<typeof noteSummarySchema>;
export type NoteDetail = z.infer<typeof noteDetailSchema>;
export type NoteCreated = z.infer<typeof noteCreatedSchema>;
export type Settings = z.infer<typeof settingsSchema>;
export type SettingsUpdate = z.infer<typeof settingsUpdateSchema>;
export type StructuredError = z.infer<typeof structuredErrorSchema>;

export interface ScratchpadApi {
  selectWorkspace: () => Promise<Workspace>;
  getWorkspaces: () => Promise<Workspace[]>;
  listNotes: (workspaceId: string) => Promise<NoteSummary[]>;
  readNote: (workspaceId: string, noteId: string) => Promise<NoteDetail>;
  saveNote: (workspaceId: string, noteId: string, content: string) => Promise<boolean>;
  createNote: (workspaceId: string, filename: string) => Promise<NoteCreated>;
  searchNotes: (workspaceId: string, query: string) => Promise<NoteSummary[]>;
  getSettings: () => Promise<Settings>;
  updateSettings: (partialSettings: SettingsUpdate) => Promise<Settings>;
}
