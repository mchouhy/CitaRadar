import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { IPC, type CitaRadarApi } from '@shared/ipc'
import type {
  AppNotification,
  AppSettings,
  ApplicantInput,
  MonitoringInput,
  MonitoringUpdate
} from '@shared/types'

function subscribe<T>(channel: string, listener: (payload: T) => void): () => void {
  const handler = (_event: IpcRendererEvent, payload: T): void => listener(payload)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

const api: CitaRadarApi = {
  applicants: {
    list: () => ipcRenderer.invoke(IPC.applicants.list),
    create: (input: ApplicantInput) => ipcRenderer.invoke(IPC.applicants.create, input),
    update: (id: string, input: ApplicantInput) =>
      ipcRenderer.invoke(IPC.applicants.update, id, input),
    remove: (id: string) => ipcRenderer.invoke(IPC.applicants.remove, id)
  },
  monitorings: {
    list: () => ipcRenderer.invoke(IPC.monitorings.list),
    create: (input: MonitoringInput) => ipcRenderer.invoke(IPC.monitorings.create, input),
    remove: (id: string) => ipcRenderer.invoke(IPC.monitorings.remove, id),
    start: (id: string) => ipcRenderer.invoke(IPC.monitorings.start, id),
    stop: (id: string) => ipcRenderer.invoke(IPC.monitorings.stop, id),
    status: (id: string) => ipcRenderer.invoke(IPC.monitorings.status, id),
    closeBrowser: () => ipcRenderer.invoke(IPC.monitorings.closeBrowser)
  },
  checks: {
    byMonitoring: (monitoringId: string, limit?: number) =>
      ipcRenderer.invoke(IPC.checks.byMonitoring, monitoringId, limit),
    all: (limit?: number) => ipcRenderer.invoke(IPC.checks.all, limit)
  },
  procedures: {
    list: () => ipcRenderer.invoke(IPC.procedures.list)
  },
  nationalities: {
    list: () => ipcRenderer.invoke(IPC.nationalities.list),
    refresh: () => ipcRenderer.invoke(IPC.nationalities.refresh)
  },
  settings: {
    get: () => ipcRenderer.invoke(IPC.settings.get),
    update: (settings: AppSettings) => ipcRenderer.invoke(IPC.settings.update, settings)
  },
  events: {
    onMonitoringUpdate: (listener: (update: MonitoringUpdate) => void) =>
      subscribe(IPC.events.monitoringUpdate, listener),
    onNotification: (listener: (notification: AppNotification) => void) =>
      subscribe(IPC.events.notification, listener)
  }
}

contextBridge.exposeInMainWorld('citaradar', api)
