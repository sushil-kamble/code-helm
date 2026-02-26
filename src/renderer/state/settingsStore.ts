import { create } from 'zustand';
import type { Settings, SettingsUpdate } from '../../shared/ipcSchemas';

interface SettingsState {
  settings: Settings;
  loadSettings: () => Promise<void>;
  updateSettings: (update: SettingsUpdate) => Promise<void>;
}

const defaultSettings: Settings = {
  openAtLogin: false,
  theme: 'light',
};

export const useSettingsStore = create<SettingsState>((set) => ({
  settings: defaultSettings,

  loadSettings: async () => {
    const settings = await window.scratchpad.getSettings();
    set({ settings });
  },

  updateSettings: async (update) => {
    const settings = await window.scratchpad.updateSettings(update);
    set({ settings });
  },
}));
