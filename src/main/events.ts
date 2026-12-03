import type { AppNotification, MonitoringUpdate } from '@shared/types'

type Handler<T> = (payload: T) => void

export class AppEvents {
  private readonly monitoringHandlers = new Set<Handler<MonitoringUpdate>>()
  private readonly notificationHandlers = new Set<Handler<AppNotification>>()

  onMonitoringUpdate(handler: Handler<MonitoringUpdate>): () => void {
    this.monitoringHandlers.add(handler)
    return () => this.monitoringHandlers.delete(handler)
  }

  emitMonitoringUpdate(update: MonitoringUpdate): void {
    for (const handler of this.monitoringHandlers) {
      try {
        handler(update)
      } catch {
        continue
      }
    }
  }

  onNotification(handler: Handler<AppNotification>): () => void {
    this.notificationHandlers.add(handler)
    return () => this.notificationHandlers.delete(handler)
  }

  emitNotification(notification: AppNotification): void {
    for (const handler of this.notificationHandlers) {
      try {
        handler(notification)
      } catch {
        continue
      }
    }
  }
}
