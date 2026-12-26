const { contextBridge, ipcRenderer } = require('electron');
const call = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);
contextBridge.exposeInMainWorld('api', {
  getLibrary: call('library:get'),
  addFolder: call('folder:add'),
  removeFolder: call('folder:remove'),
  saveKey: call('key:save'),
  probe: call('video:probe'),
  openAbout: call('about:open'),
  aboutInfo: call('about:info'),
  checkUpdate: call('update:check'),
  applyUpdate: call('update:apply'),
  getUpdate: call('update:state'),
  onUpdate: (callback) => {
    const listener = (_e, state) => callback(state);
    ipcRenderer.on('update:state', listener);
    return () => ipcRenderer.removeListener('update:state', listener);
  },
  setPrefs: call('prefs:set'),
  hideResume: call('resume:hide'),
  subtitles: call('video:subtitles'),
  keyframe: call('video:keyframe'),
  addCategory: call('category:add'),
  removeCategory: call('category:remove'),
  searchMatch: call('match:search'),
  setMatch: call('match:set'),
  setSeen: call('seen:set'),
  setOpinion: call('opinion:set'),
  saveProgress: call('progress:save'),
  openExternal: call('video:external'),
});
