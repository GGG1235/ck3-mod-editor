import { app, BrowserWindow, dialog, shell } from 'electron';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { getAppDataDir, resolveProjectRoot } from './settings';
import { registerIpcHandlers } from './ipcHandlers';

// Strict environment isolation: store Electron userData inside <projectRoot>/.appdata
const isolatedUserData = getAppDataDir();
app.setPath('userData', isolatedUserData);

// Keep single instance to avoid concurrent settings.json corruption
const gotLock = app.requestSingleInstanceLock();
let mainWindow: BrowserWindow | null = null;

function createMainWindow(): BrowserWindow {
  const projectRoot = resolveProjectRoot();
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1120,
    minHeight: 700,
    backgroundColor: '#0f1117',
    title: 'CK3 可视化 Mod 编辑器',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  win.webContents.on('preload-error', (_event, preloadPath, error) => {
    console.error('[preload-error]', preloadPath, error);
  });

  win.webContents.on('will-prevent-unload', event => {
    const choice = dialog.showMessageBoxSync(win, {
      type: 'warning',
      message: '当前编辑还有未保存的更改。',
      buttons: ['继续编辑', '放弃更改并离开'],
      defaultId: 0,
      cancelId: 0,
    });
    if (choice === 1) event.preventDefault();
  });

  win.once('ready-to-show', () => {
    win.show();
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const isDev = process.env.ELECTRON_DEV === '1';
  if (isDev) {
    void win.loadURL('http://localhost:5173');
    if (process.env.OPEN_DEVTOOLS === '1') {
      win.webContents.openDevTools({ mode: 'detach' });
    }
  } else {
    const indexPath = path.join(projectRoot, 'dist', 'index.html');
    if (fs.existsSync(indexPath)) {
      void win.loadFile(indexPath);
    } else {
      void win.loadURL(
        `data:text/html;charset=utf-8,${encodeURIComponent(
          `<!doctype html><html><body style="background:#0f1117;color:#e8e2d5;font-family:sans-serif;padding:40px;"><h2>未找到前端构建产物</h2><p>${indexPath}</p><p>请先运行 <code>npm run build</code> 或 <code>npm run dev</code>。</p></body></html>`
        )}`
      );
    }
  }

  win.on('closed', () => {
    if (mainWindow === win) {
      mainWindow = null;
    }
  });

  return win;
}

if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    registerIpcHandlers();
    mainWindow = createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
