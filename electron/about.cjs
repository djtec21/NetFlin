const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const path = require('path');
const os = require('os');

let win = null;

function openAbout() {
  if (win) return win.focus();
  const parent = process.platform === 'darwin' ? null : BrowserWindow.getFocusedWindow();
  win = new BrowserWindow({
    width: 420, height: 660, useContentSize: true, resizable: false, minimizable: false, maximizable: false, fullscreenable: false,
    title: 'À propos de NetFlin', backgroundColor: '#141414', ...(parent ? { parent } : {}),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs') },
  });
  if (process.platform !== 'darwin') win.removeMenu();
  win.loadFile(path.join(__dirname, 'about.html'));
  win.on('closed', () => { win = null; });
}

function setupAbout(autoEnabled) {
  ipcMain.handle('about:open', openAbout);
  ipcMain.handle('about:info', () => ({
    version: app.getVersion(), auto: autoEnabled(), electron: process.versions.electron,
    system: `${{ darwin: 'macOS', win32: 'Windows' }[process.platform] || os.type()} (${process.arch})`,
  }));

  const about = { label: 'À propos de NetFlin', click: openAbout };
  const mac = process.platform === 'darwin';
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ label: 'NetFlin', submenu: [about, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { type: 'separator' }, { role: 'quit' }] }] : []),
    { role: 'editMenu' }, { role: 'viewMenu' }, { role: 'windowMenu' },
    ...(mac ? [] : [{ label: 'Aide', submenu: [about] }]),
  ]));
}

module.exports = { setupAbout };
