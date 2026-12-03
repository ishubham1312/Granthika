const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('soul', {
  mainMode: () => ipcRenderer.invoke('soul:main-mode'),
  loginMode: () => ipcRenderer.invoke('soul:login-mode'),
  quit: () => ipcRenderer.invoke('soul:quit'),
  apiBase: () => ipcRenderer.invoke('soul:api-base'),
  minimize: () => ipcRenderer.invoke('soul:window-minimize'),
  maximize: () => ipcRenderer.invoke('soul:window-maximize'),
  close: () => ipcRenderer.invoke('soul:window-close'),
  isMaximized: () => ipcRenderer.invoke('soul:window-is-maximized'),
  onMaximizedChange: (callback) => {
    const handler = (_event, isMax) => callback(isMax)
    ipcRenderer.on('soul:maximized-changed', handler)
    return () => ipcRenderer.removeListener('soul:maximized-changed', handler)
  },
  isElectron: true,
})
