const { app, BrowserWindow, ipcMain, shell } = require('electron');
const { autoUpdater } = require('electron-updater');
const pkg = require('../package.json');

// macOS n'installe une mise à jour que si l'app est signée par Apple
const canInstall = process.platform !== 'darwin' || pkg.macSigned === true;
let state = { status: 'idle' };

function set(next) {
  state = next;
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send('update:state', state);
}

async function check() {
  if (!pkg.updateRepo) return set({ status: 'unset' });
  if (!app.isPackaged) return set({ status: 'dev' });
  if (['checking', 'downloading', 'ready'].includes(state.status)) return set(state);
  try { await autoUpdater.checkForUpdates(); } catch { set({ status: 'error' }); }
}

function setupUpdater(autoEnabled) {
  autoUpdater.autoDownload = canInstall;
  autoUpdater.on('checking-for-update', () => set({ status: 'checking' }));
  autoUpdater.on('update-available', (i) => set({ status: canInstall ? 'downloading' : 'manual', version: i.version, percent: 0 }));
  autoUpdater.on('update-not-available', () => set({ status: 'current' }));
  autoUpdater.on('download-progress', (p) => set({ ...state, status: 'downloading', percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (i) => set({ status: 'ready', version: i.version }));
  autoUpdater.on('error', () => set({ status: 'error' }));

  ipcMain.handle('update:state', () => state);
  ipcMain.handle('update:check', check);
  ipcMain.handle('update:apply', () => {
    if (state.status === 'ready') autoUpdater.quitAndInstall();
    else if (state.status === 'manual') shell.openExternal(`https://github.com/${pkg.updateRepo}/releases/latest`);
  });

  // 5 secondes après le lancement, puis toutes les 6 heures
  const auto = () => { if (app.isPackaged && pkg.updateRepo && autoEnabled()) check(); };
  setTimeout(auto, 5000);
  setInterval(auto, 6 * 3600 * 1000);
}

module.exports = { setupUpdater };
