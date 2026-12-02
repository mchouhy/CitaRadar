import type { AppNotification } from '@shared/types'

export interface Notifier {
  notify(notification: AppNotification): void
}

export function createNoopNotifier(): Notifier {
  return {
    notify: () => undefined
  }
}
