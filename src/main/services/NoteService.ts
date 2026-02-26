import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { NoteDetail, NoteSummary } from '../../shared/ipcSchemas';

const MARKDOWN_EXTENSION = '.md';

export class NoteService {
  async list(workspacePath: string): Promise<NoteSummary[]> {
    const absoluteWorkspace = path.resolve(workspacePath);
    const files = await this.listMarkdownFiles(absoluteWorkspace);
    const notes = await Promise.all(
      files.map((filename) => this.toSummary(absoluteWorkspace, filename)),
    );
    return notes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async read(workspacePath: string, noteId: string): Promise<NoteDetail> {
    const safeNoteId = this.ensureMarkdownFilename(noteId);
    const notePath = this.resolveNotePath(workspacePath, safeNoteId);
    const content = await fs.readFile(notePath, 'utf8');
    return { id: safeNoteId, filename: safeNoteId, content };
  }

  async save(workspacePath: string, noteId: string, content: string): Promise<boolean> {
    const notePath = this.resolveNotePath(workspacePath, noteId);
    await fs.writeFile(notePath, content, 'utf8');
    return true;
  }

  async create(
    workspacePath: string,
    filename: string,
  ): Promise<{ id: string; filename: string }> {
    const safeFilename = this.ensureMarkdownFilename(filename);
    const notePath = this.resolveNotePath(workspacePath, safeFilename);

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
    return { id: safeFilename, filename: safeFilename };
  }

  async search(workspacePath: string, query: string): Promise<NoteSummary[]> {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) {
      return this.list(workspacePath);
    }

    const absoluteWorkspace = path.resolve(workspacePath);
    const files = await this.listMarkdownFiles(absoluteWorkspace);
    const results: NoteSummary[] = [];

    for (const filename of files) {
      const absolutePath = path.join(absoluteWorkspace, filename);
      const content = await fs.readFile(absolutePath, 'utf8');

      if (
        filename.toLowerCase().includes(normalizedQuery) ||
        content.toLowerCase().includes(normalizedQuery)
      ) {
        results.push(await this.toSummary(absoluteWorkspace, filename));
      }
    }

    return results.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  private ensureMarkdownFilename(filename: string): string {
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
  }

  private resolveNotePath(workspacePath: string, noteId: string): string {
    const safeName = this.ensureMarkdownFilename(noteId);
    const absoluteWorkspace = path.resolve(workspacePath);
    const absoluteNotePath = path.resolve(absoluteWorkspace, safeName);

    if (!absoluteNotePath.startsWith(`${absoluteWorkspace}${path.sep}`)) {
      throw new Error('Note path escaped workspace root');
    }

    return absoluteNotePath;
  }

  private async toSummary(workspacePath: string, filename: string): Promise<NoteSummary> {
    const absolutePath = path.join(workspacePath, filename);
    const stats = await fs.stat(absolutePath);
    return { id: filename, filename, updatedAt: stats.mtime.toISOString() };
  }

  private async listMarkdownFiles(workspacePath: string): Promise<string[]> {
    const dirents = await fs.readdir(workspacePath, { withFileTypes: true });
    return dirents
      .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(MARKDOWN_EXTENSION))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b));
  }
}
