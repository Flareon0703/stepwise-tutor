'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, ipcMain, Menu, session } = require('electron');
const { autoUpdater } = require('electron-updater');
const { SettingsStore } = require('./store.cjs');
const { TutorService } = require('./tutor.cjs');
const { UpdateController } = require('./updater.cjs');

const APP_ID = 'com.stepwise.tutor';
const isDev = !app.isPackaged && Boolean(process.env.VITE_DEV_SERVER_URL);

const DEV_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' ws://127.0.0.1:5173 http://127.0.0.1:5173",
].join('; ');

const PROD_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join('; ');

if (process.env.STEPWISE_USER_DATA_DIR) {
  app.setPath('userData', path.resolve(process.env.STEPWISE_USER_DATA_DIR));
}

app.setAppUserModelId(APP_ID);

const hasLock = app.requestSingleInstanceLock();
let mainWindow = null;

function broadcastUpdateState(state) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('updates:state', state);
}

if (!hasLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(start);
}

function installSecurity() {
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [isDev ? DEV_CSP : PROD_CSP],
      },
    });
  });
}

function registerIpc(store, tutor, updates) {
  const handle = (channel, handler) => {
    ipcMain.handle(channel, async (_event, payload) => {
      try {
        const data = await handler(payload && typeof payload === 'object' ? payload : {});
        return { ok: true, data };
      } catch (error) {
        const message =
          error && typeof error.message === 'string' && error.message.trim()
            ? error.message.trim().slice(0, 600)
            : 'Something went wrong. Try again.';
        return { ok: false, error: message };
      }
    });
  };

  handle('settings:get', () => ({ ...store.getPublic(), version: app.getVersion() }));
  handle('settings:save', (payload) => store.save(payload));
  handle('settings:clearKey', (payload) => store.clearKey(payload.provider));
  handle('settings:testConnection', (payload) => tutor.testConnection(payload));
  handle('tutor:generate', (payload) => tutor.generate(payload));
  handle('tutor:checkStep', (payload) => tutor.checkStep(payload));
  handle('tutor:revealStep', (payload) => tutor.revealStep(payload));
  handle('tutor:finish', (payload) => tutor.finish(payload));
  handle('tutor:discard', (payload) => tutor.discard(payload));
  handle('updates:get', () => updates.getState());
  handle('updates:check', () => updates.checkForUpdates({ manual: true }));
  handle('updates:install', () => updates.quitAndInstall());
}

function createWindow() {
  const devIcon = path.join(__dirname, '..', 'build', 'icon.ico');
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 980,
    minHeight: 700,
    show: false,
    title: 'StepWise',
    backgroundColor: '#F6F1E7',
    autoHideMenuBar: true,
    icon: !app.isPackaged && fs.existsSync(devIcon) ? devIcon : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
      devTools: isDev,
    },
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowed = isDev ? process.env.VITE_DEV_SERVER_URL : 'file://';
    if (allowed && url.startsWith(allowed)) return;
    event.preventDefault();
  });

  if (isDev) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function start() {
  Menu.setApplicationMenu(null);
  installSecurity();

  const store = new SettingsStore({
    filePath: path.join(app.getPath('userData'), 'settings.json'),
    safeStorage: require('electron').safeStorage,
  });
  const tutor = new TutorService({ store });
  const updates = new UpdateController({
    app,
    autoUpdater,
    isDev: !app.isPackaged,
    isPortable: Boolean(process.env.PORTABLE_EXECUTABLE_DIR || process.env.PORTABLE_EXECUTABLE_FILE),
    onState: broadcastUpdateState,
  });
  registerIpc(store, tutor, updates);
  createWindow();
  updates.start();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
