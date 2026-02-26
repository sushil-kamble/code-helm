import ElectronStore from 'electron-store';
import { workspaceRefSchema, type WorkspaceRef } from '../../shared/ipcSchemas';

interface PersistedState {
  workspaces: WorkspaceRef[];
}

interface TypedStore<T extends object> {
  get<K extends keyof T>(key: K): T[K];
  set<K extends keyof T>(key: K, value: T[K]): void;
}

const defaults: PersistedState = {
  workspaces: [],
};

const StoreCtor = ElectronStore as unknown as new <T extends object>(options: {
  name: string;
  defaults: T;
}) => TypedStore<T>;

export class StorageService {
  private store: TypedStore<PersistedState>;

  constructor() {
    this.store = new StoreCtor<PersistedState>({
      name: 'code-helm',
      defaults,
    });
  }

  getWorkspaces(): WorkspaceRef[] {
    return workspaceRefSchema.array().parse(this.store.get('workspaces') ?? []);
  }

  setWorkspaces(workspaces: WorkspaceRef[]): void {
    this.store.set('workspaces', workspaceRefSchema.array().parse(workspaces));
  }
}
