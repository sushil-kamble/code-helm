import { app } from 'electron';
import { settingsSchema, type Settings, type SettingsUpdate } from '../../shared/ipcSchemas';
import type { StorageService } from './StorageService';

export class SettingsService {
  constructor(private readonly storage: StorageService) {}

  get(): Settings {
    return settingsSchema.parse(this.storage.getSettings());
  }

  update(partial: SettingsUpdate): Settings {
    const current = this.get();
    const merged = settingsSchema.parse({ ...current, ...partial });

    if (partial.openAtLogin !== undefined) {
      this.applyOpenAtLogin(merged.openAtLogin);
    }

    this.storage.setSettings(merged);
    return merged;
  }

  private applyOpenAtLogin(openAtLogin: boolean): void {
    try {
      app.setLoginItemSettings({ openAtLogin });
    } catch (error) {
      console.warn('[code-helm][settings] Unable to update open-at-login:', error);
    }
  }
}
