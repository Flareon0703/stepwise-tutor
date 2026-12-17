'use strict';

const { contextBridge, ipcRenderer } = require('electron');

async function invoke(channel, payload) {
  const result = await ipcRenderer.invoke(channel, payload);
  if (!result || result.ok !== true) {
    throw new Error(result?.error || 'Something went wrong. Try again.');
  }
  return result.data;
}

contextBridge.exposeInMainWorld('stepwise', {
  getSettings: () => invoke('settings:get'),
  saveSettings: (input) => invoke('settings:save', input),
  clearKey: (provider) => invoke('settings:clearKey', { provider }),
  testConnection: (input) => invoke('settings:testConnection', input),
  generate: (input) => invoke('tutor:generate', input),
  checkStep: (input) => invoke('tutor:checkStep', input),
  revealStep: (input) => invoke('tutor:revealStep', input),
  finish: (planId) => invoke('tutor:finish', { planId }),
  discard: (planId) => invoke('tutor:discard', { planId }),
  getUpdateState: () => invoke('updates:get'),
  checkForUpdates: () => invoke('updates:check'),
  installUpdate: () => invoke('updates:install'),
  onUpdateState: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('updates:state', listener);
    return () => ipcRenderer.removeListener('updates:state', listener);
  },
});
