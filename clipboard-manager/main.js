const { app, BrowserWindow, clipboard, ipcMain, Tray, Menu, nativeImage, globalShortcut } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow;
let overlayWindow;
let tray;
let lastClipboardText = '';

const dataFile = path.join(app.getPath('userData'), 'clipboard-data.json');

function loadData() {
  try {
    if (fs.existsSync(dataFile)) {
      return JSON.parse(fs.readFileSync(dataFile, 'utf-8'));
    }
  } catch {}
  return { items: [], pinned: [] };
}

function saveData(data) {
  try {
    fs.writeFileSync(dataFile, JSON.stringify(data, null, 2));
  } catch (e) {
    console.error('Failed to save data:', e);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 850,
    height: 700,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
    },
    title: 'Clipboard Manager',
    show: false,
  });

  mainWindow.loadFile('index.html');

  mainWindow.webContents.on('did-finish-load', () => {
    const data = loadData();
    mainWindow.webContents.send('load-data', data);
  });

  mainWindow.on('close', (e) => {
    e.preventDefault();
    mainWindow.hide();
  });
}

function createOverlay() {
  overlayWindow = new BrowserWindow({
    width: 420,
    height: 500,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    show: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
    },
  });

  overlayWindow.loadFile('overlay.html');

  // Hide overlay when it loses focus
  overlayWindow.on('blur', () => {
    overlayWindow.hide();
  });
}

function showOverlay() {
  const data = loadData();
  overlayWindow.webContents.send('load-items', data);
  overlayWindow.show();
  overlayWindow.focus();
}

function createTray() {
  tray = new Tray(nativeImage.createEmpty());
  const contextMenu = Menu.buildFromTemplate([
    { label: 'Open Clipboard Manager', click: () => mainWindow.show() },
    { type: 'separator' },
    { label: 'Quit', click: () => { app.quit(); process.exit(0); } },
  ]);
  tray.setToolTip('Clipboard Manager');
  tray.setContextMenu(contextMenu);
  tray.on('click', () => mainWindow.show());
}

function startClipboardWatcher() {
  setInterval(() => {
    const text = clipboard.readText();
    if (text && text !== lastClipboardText) {
      lastClipboardText = text;
      if (mainWindow) {
        mainWindow.webContents.send('new-clipboard-item', text);
      }
    }
  }, 1000);
}

ipcMain.on('save-data', (event, data) => {
  saveData(data);
});

// When user picks an item from overlay
ipcMain.on('paste-item', (event, text) => {
  clipboard.writeText(text);
  overlayWindow.hide();
});

app.whenReady().then(() => {
  createWindow();
  createOverlay();
  createTray();
  startClipboardWatcher();
  mainWindow.show();

  // Register global shortcut
  globalShortcut.register('CommandOrControl+Shift+V', () => {
    showOverlay();
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', (e) => {
  e.preventDefault();
});
