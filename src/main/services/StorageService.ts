import ElectronStore from 'electron-store';
import { settingsSchema, workspaceSchema, type Settings, type Workspace } from '../../shared/ipcSchemas';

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

export class StorageService {
  private store: TypedStore<PersistedState>;

  constructor() {
    this.store = new StoreCtor<PersistedState>({
      name: 'workspace-scratchpad',
      defaults,
    });
  }

  getSettings(): Settings {
    return settingsSchema.parse(this.store.get('settings') ?? defaults.settings);
  }

  setSettings(settings: Settings): void {
    this.store.set('settings', settingsSchema.parse(settings));
  }

  getWorkspaces(): Workspace[] {
    return workspaceSchema.array().parse(this.store.get('workspaces') ?? []);
  }

  setWorkspaces(workspaces: Workspace[]): void {
    this.store.set('workspaces', workspaceSchema.array().parse(workspaces));
  }
}
