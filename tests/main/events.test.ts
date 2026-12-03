import { describe, expect, it, vi } from 'vitest'
import { AppEvents } from '../../src/main/events'
import type { AppNotification, MonitoringUpdate } from '@shared/types'

const update: MonitoringUpdate = {
  monitoringId: 'monitoring-1',
  status: 'running',
  lastOutcome: null,
  lastCheckAt: null,
  nextCheckAt: null,
  message: 'Iniciando'
}

const notification: AppNotification = {
  title: 'Título',
  body: 'Cuerpo',
  kind: 'info'
}

describe('AppEvents', () => {
  it('aísla los handlers que fallan en las actualizaciones', () => {
    const events = new AppEvents()
    const received = vi.fn()

    events.onMonitoringUpdate(() => {
      throw new Error('fallo')
    })
    events.onMonitoringUpdate(received)

    expect(() => events.emitMonitoringUpdate(update)).not.toThrow()
    expect(received).toHaveBeenCalledWith(update)
  })

  it('aísla los handlers que fallan en las notificaciones', () => {
    const events = new AppEvents()
    const received = vi.fn()

    events.onNotification(() => {
      throw new Error('fallo')
    })
    events.onNotification(received)

    expect(() => events.emitNotification(notification)).not.toThrow()
    expect(received).toHaveBeenCalledWith(notification)
  })
})
