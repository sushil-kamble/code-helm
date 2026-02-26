import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { NoteDetail, NoteSummary } from '../../shared/ipcSchemas';

const MARKDOWN_EXTENSION = '.md';

const ensureMarkdownFilename = (filename: string): string => {
  const trimmed = filename.trim();
  if (!trimmed) {
    throw new Error('Filename is required');
  }

  const withExtension = trimmed.toLowerCase().endsWith(MARKDOWN_EXTENSION)
    ? trimmed
    : `${trimmed}${MARKDOWN_EXTENSION}`;

  if (path.basename(withExtension) !== withExtension) {
    throw new Error('Invalid filename');
  }

  if (!/^[a-zA-Z0-9 _.-]+\.md$/.test(withExtension)) {
    throw new Error('Filename can only contain letters, numbers, spaces, _, -, and .');
  }

  return withExtension;
};

const resolveWorkspacePath = (workspacePath: string): string => path.resolve(workspacePath);

const resolveNotePath = (workspacePath: string, noteId: string): string => {
  const safeName = ensureMarkdownFilename(noteId);
  const absoluteWorkspace = resolveWorkspacePath(workspacePath);
  const absoluteNotePath = path.resolve(absoluteWorkspace, safeName);

  if (!absoluteNotePath.startsWith(`${absoluteWorkspace}${path.sep}`)) {
    throw new Error('Note path escaped workspace root');
  }

  return absoluteNotePath;
};

const toNoteSummary = async (
  workspacePath: string,
  filename: string,
): Promise<NoteSummary> => {
  const absolutePath = path.join(workspacePath, filename);
  const stats = await fs.stat(absolutePath);

  return {
    id: filename,
    filename,
    updatedAt: stats.mtime.toISOString(),
  };
};

const listMarkdownFiles = async (workspacePath: string): Promise<string[]> => {
  const dirents = await fs.readdir(workspacePath, { withFileTypes: true });

  return dirents
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(MARKDOWN_EXTENSION))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));
};

export const workspaceIdFromPath = (workspacePath: string): string => {
  const normalizedPath = resolveWorkspacePath(workspacePath);
  return createHash('sha256').update(normalizedPath).digest('hex').slice(0, 16);
};

export const listNotes = async (workspacePath: string): Promise<NoteSummary[]> => {
  const absoluteWorkspace = resolveWorkspacePath(workspacePath);
  const files = await listMarkdownFiles(absoluteWorkspace);
  const notes = await Promise.all(files.map((filename) => toNoteSummary(absoluteWorkspace, filename)));

  return notes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
};

export const readNote = async (workspacePath: string, noteId: string): Promise<NoteDetail> => {
  const safeNoteId = ensureMarkdownFilename(noteId);
  const notePath = resolveNotePath(workspacePath, safeNoteId);
  const content = await fs.readFile(notePath, 'utf8');

  return {
    id: safeNoteId,
    filename: safeNoteId,
    content,
  };
};

export const saveNote = async (
  workspacePath: string,
  noteId: string,
  content: string,
): Promise<boolean> => {
  const notePath = resolveNotePath(workspacePath, noteId);
  await fs.writeFile(notePath, content, 'utf8');
  return true;
};

export const createNote = async (
  workspacePath: string,
  filename: string,
): Promise<{ id: string; filename: string }> => {
  const safeFilename = ensureMarkdownFilename(filename);
  const notePath = resolveNotePath(workspacePath, safeFilename);

  try {
    await fs.access(notePath);
    throw new Error(`Note already exists: ${safeFilename}`);
  } catch (error) {
    const accessError = error as NodeJS.ErrnoException;
    if (accessError.code !== 'ENOENT') {
      throw error;
    }
  }

  await fs.writeFile(notePath, '', 'utf8');

  return {
    id: safeFilename,
    filename: safeFilename,
  };
};

export const searchNotes = async (
  workspacePath: string,
  query: string,
): Promise<NoteSummary[]> => {
  const normalizedQuery = query.trim().toLowerCase();

  if (!normalizedQuery) {
    return listNotes(workspacePath);
  }

  const absoluteWorkspace = resolveWorkspacePath(workspacePath);
  const files = await listMarkdownFiles(absoluteWorkspace);
  const results: NoteSummary[] = [];

  for (const filename of files) {
    const absolutePath = path.join(absoluteWorkspace, filename);
    const content = await fs.readFile(absolutePath, 'utf8');

    if (
      filename.toLowerCase().includes(normalizedQuery) ||
      content.toLowerCase().includes(normalizedQuery)
    ) {
      results.push(await toNoteSummary(absoluteWorkspace, filename));
    }
  }

  return results.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
};

export const createWorkspace = (workspacePath: string): { id: string; name: string; path: string } => {
  const resolvedPath = resolveWorkspacePath(workspacePath);

  return {
    id: workspaceIdFromPath(resolvedPath),
    name: path.basename(resolvedPath),
    path: resolvedPath,
  };
};
