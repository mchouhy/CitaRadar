import { BrowserWindow, ipcMain } from 'electron'
import { getSafeErrorMessage } from '@core/errors'
import { IPC } from '@shared/ipc'
import type { AppSettings, ApplicantInput, MonitoringInput } from '@shared/types'
import type { AppContext } from './context'

async function safeHandler<T>(handler: () => Promise<T> | T): Promise<T> {
  try {
    return await handler()
  } catch (error) {
    throw new Error(getSafeErrorMessage(error))
  }
}

export function registerIpcHandlers(context: AppContext): void {
  ipcMain.handle(IPC.applicants.list, () =>
    safeHandler(() => context.applicantService.list())
  )
  ipcMain.handle(IPC.applicants.create, (_event, input: ApplicantInput) =>
    safeHandler(() => context.applicantService.create(input))
  )
  ipcMain.handle(IPC.applicants.update, (_event, id: string, input: ApplicantInput) =>
    safeHandler(() => context.applicantService.update(id, input))
  )
  ipcMain.handle(IPC.applicants.remove, (_event, id: string) =>
    safeHandler(async () => {
      const activeId = context.runner.getActiveId()
      if (activeId) {
        const active = context.repositories.monitorings.getById(activeId)
        if (active?.applicantId === id) {
          await context.runner.stop(activeId)
        }
      }
      if (context.runner.getActiveId() === null && context.runner.isBrowserOpen()) {
        const hasFoundSession = context.repositories.monitorings
          .list()
          .some((monitoring) => monitoring.applicantId === id && monitoring.status === 'found')
        if (hasFoundSession) {
          await context.runner.closeBrowser()
        }
      }
      context.applicantService.remove(id)
    })
  )

  ipcMain.handle(IPC.monitorings.list, () =>
    safeHandler(() => context.monitoringService.listWithDetails())
  )
  ipcMain.handle(IPC.monitorings.create, (_event, input: MonitoringInput) =>
    safeHandler(() => context.monitoringService.create(input))
  )
  ipcMain.handle(IPC.monitorings.remove, (_event, id: string) =>
    safeHandler(async () => {
      const activeId = context.runner.getActiveId()
      if (activeId === id) {
        await context.runner.stop(id)
      } else if (activeId === null && context.runner.isBrowserOpen()) {
        const monitoring = context.repositories.monitorings.getById(id)
        if (monitoring?.status === 'found') {
          await context.runner.closeBrowser()
        }
      }
      context.monitoringService.remove(id)
    })
  )
  ipcMain.handle(IPC.monitorings.start, (_event, id: string) =>
    safeHandler(() => context.runner.start(id))
  )
  ipcMain.handle(IPC.monitorings.stop, (_event, id: string) =>
    safeHandler(() => context.runner.stop(id))
  )
  ipcMain.handle(IPC.monitorings.status, (_event, id: string) =>
    safeHandler(() => context.runner.getStatus(id))
  )
  ipcMain.handle(IPC.monitorings.closeBrowser, () =>
    safeHandler(() => context.runner.closeBrowser())
  )

  ipcMain.handle(IPC.checks.byMonitoring, (_event, monitoringId: string, limit?: number) =>
    safeHandler(() => context.repositories.checks.listByMonitoring(monitoringId, limit))
  )
  ipcMain.handle(IPC.checks.all, (_event, limit?: number) =>
    safeHandler(() => context.repositories.checks.listAll(limit))
  )

  ipcMain.handle(IPC.procedures.list, () =>
    safeHandler(() => context.repositories.procedures.list())
  )

  ipcMain.handle(IPC.nationalities.list, () =>
    safeHandler(() => context.nationalityService.list())
  )
  ipcMain.handle(IPC.nationalities.refresh, () =>
    safeHandler(() => context.nationalityService.refresh())
  )

  ipcMain.handle(IPC.settings.get, () => safeHandler(() => context.settingsService.get()))
  ipcMain.handle(IPC.settings.update, (_event, settings: AppSettings) =>
    safeHandler(() => context.settingsService.update(settings))
  )

  context.events.onMonitoringUpdate((update) => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
        window.webContents.send(IPC.events.monitoringUpdate, update)
      }
    }
  })

  context.events.onNotification((notification) => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
        window.webContents.send(IPC.events.notification, notification)
      }
    }
  })
}
