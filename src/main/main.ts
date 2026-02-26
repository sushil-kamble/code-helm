import { app, BrowserWindow, shell } from 'electron';
import path from 'node:path';
import started from 'electron-squirrel-startup';
import { StorageService } from './services/StorageService';
import { WorkspaceService } from './services/WorkspaceService';
import { NoteService } from './services/NoteService';
import { SettingsService } from './services/SettingsService';
import { registerIpcHandlers } from './ipc/handlers';

if (started) {
  app.quit();
}

// — Service initialization ——————————————————————————————
const storageService = new StorageService();
const workspaceService = new WorkspaceService(storageService);
const noteService = new NoteService();
const settingsService = new SettingsService(storageService);

const createMainWindow = (): BrowserWindow => {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
    },
  });

  window.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  window.webContents.on('will-navigate', (event, navigationUrl) => {
    const currentUrl = window.webContents.getURL();

    if (navigationUrl !== currentUrl) {
      event.preventDefault();
      void shell.openExternal(navigationUrl);
    }
  });

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    void window.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    void window.loadFile(path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`));
  }

  if (!app.isPackaged) {
    window.webContents.openDevTools({ mode: 'detach' });
  }

  return window;
};

app.on('ready', () => {
  registerIpcHandlers({ workspaceService, noteService, settingsService });
  createMainWindow();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createMainWindow();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
