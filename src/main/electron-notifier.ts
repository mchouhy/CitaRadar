import { Notification } from 'electron'
import type { Notifier } from '@core/notifications/notifier'
import type { Logger } from '@core/logger'
import type { AppNotification } from '@shared/types'

export class ElectronNotifier implements Notifier {
  constructor(
    private readonly logger: Logger,
    private readonly onNotification: (notification: AppNotification) => void
  ) {}

  notify(notification: AppNotification): void {
    try {
      this.onNotification(notification)
    } catch (error) {
      this.logger.warn('No se ha podido reenviar la notificación a la interfaz', {
        reason: error instanceof Error ? error.message : 'unknown'
      })
    }

    try {
      if (Notification.isSupported()) {
        new Notification({
          title: notification.title,
          body: notification.body
        }).show()
      } else {
        this.logger.warn('Las notificaciones nativas no están disponibles en este sistema.')
      }
    } catch (error) {
      this.logger.warn('No se ha podido mostrar la notificación nativa', {
        reason: error instanceof Error ? error.message : 'unknown'
      })
    }
  }
}
