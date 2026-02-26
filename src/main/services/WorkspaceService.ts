import path from 'node:path';
import { createHash } from 'node:crypto';
import { workspaceSchema, type Workspace } from '../../shared/ipcSchemas';
import type { StorageService } from './StorageService';

export class WorkspaceService {
  constructor(private readonly storage: StorageService) {}

  list(): Workspace[] {
    return this.storage.getWorkspaces();
  }

  findById(workspaceId: string): Workspace {
    const workspaces = this.list();
    const workspace = workspaces.find((item) => item.id === workspaceId);
    if (!workspace) {
      throw new Error(`Workspace not found: ${workspaceId}`);
    }
    return workspace;
  }

  add(workspacePath: string): Workspace {
    const workspace = this.createFromPath(workspacePath);
    const existing = this.list();
    const deduped = [workspace, ...existing.filter((item) => item.id !== workspace.id)];
    this.storage.setWorkspaces(deduped);
    return workspace;
  }

  private createFromPath(workspacePath: string): Workspace {
    const resolvedPath = path.resolve(workspacePath);
    return workspaceSchema.parse({
      id: this.idFromPath(resolvedPath),
      name: path.basename(resolvedPath),
      path: resolvedPath,
    });
  }

  private idFromPath(normalizedPath: string): string {
    return createHash('sha256').update(normalizedPath).digest('hex').slice(0, 16);
  }
}
