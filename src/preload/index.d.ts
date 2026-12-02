import type { CitaRadarApi } from '@shared/ipc'

declare global {
  interface Window {
    citaradar: CitaRadarApi
  }
}

export {}
