import { app, BrowserWindow, shell } from 'electron';
import path from 'node:path';
import started from 'electron-squirrel-startup';
import { StorageService } from './services/StorageService';
import { WorkspaceService } from './services/WorkspaceService';
import { CodexAppServerService } from './services/CodexAppServerService';
import { registerIpcHandlers } from './ipc/handlers';

if (started) {
  app.quit();
}

const storageService = new StorageService();
const workspaceService = new WorkspaceService(storageService);
const codexAppServerService = new CodexAppServerService();

const createMainWindow = (): BrowserWindow => {
  const window = new BrowserWindow({
    title: 'Code Helm',
    width: 1360,
    height: 860,
    minWidth: 1100,
    minHeight: 700,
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

  window.setTitle('Code Helm');

  if (!app.isPackaged) {
    window.webContents.openDevTools({ mode: 'detach' });
  }

  return window;
};

app.on('ready', () => {
  app.setName('Code Helm');
  registerIpcHandlers({ workspaceService, codexAppServerService });
  void codexAppServerService.warmup();
  createMainWindow();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createMainWindow();
  }
});

app.on('before-quit', () => {
  codexAppServerService.dispose();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
