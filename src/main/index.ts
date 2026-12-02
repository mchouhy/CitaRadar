import { app, BrowserWindow } from 'electron'
import { createAppContext, type AppContext } from './context'
import { registerIpcHandlers } from './ipc'
import { createMainWindow } from './window'

let context: AppContext | null = null
let disposing = false

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
}

app.setAppUserModelId('com.citaradar.app')

app.whenReady().then(async () => {
  context = await createAppContext()
  registerIpcHandlers(context)
  createMainWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow()
    }
  })
})

app.on('second-instance', () => {
  const [window] = BrowserWindow.getAllWindows()
  if (window) {
    if (window.isMinimized()) window.restore()
    window.focus()
  }
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', (event) => {
  if (!context || disposing) return
  event.preventDefault()
  disposing = true
  void context.dispose().finally(() => {
    app.quit()
  })
})
