import type { CitaRadarApi } from '@shared/ipc'

export function api(): CitaRadarApi {
  if (typeof window === 'undefined' || !window.citaradar) {
    throw new Error('La API de escritorio de CitaRadar no está disponible.')
  }
  return window.citaradar
}
