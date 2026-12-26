// The one thing a page can't know by itself: where a folder is that was dropped on the window.
const { contextBridge, webUtils } = require('electron')
contextBridge.exposeInMainWorld('easelbotPath', f => { try { return webUtils.getPathForFile(f) || '' } catch { return '' } })
