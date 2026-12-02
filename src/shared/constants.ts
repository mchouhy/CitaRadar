import type { AppSettings } from './types'

export const PROCEDURE_IDS = {
  madridNie: 'madrid/policia-asignacion-nie'
} as const

export const PORTAL = {
  entryUrl: 'https://icp.administracionelectronica.gob.es/icpplus/index.html'
} as const

export const LIMITS = {
  MIN_INTERVAL_SECONDS: 60,
  MAX_INTERVAL_SECONDS: 3600,
  DEFAULT_INTERVAL_SECONDS: 300,
  JITTER_RATIO: 0.15,
  MAX_CONSECUTIVE_ERRORS: 3
} as const

export const DEFAULT_APP_SETTINGS: AppSettings = {
  defaultIntervalSeconds: LIMITS.DEFAULT_INTERVAL_SECONDS,
  minIntervalSeconds: LIMITS.MIN_INTERVAL_SECONDS,
  maxIntervalSeconds: LIMITS.MAX_INTERVAL_SECONDS,
  browserChannel: 'chromium',
  notificationsEnabled: true
}
