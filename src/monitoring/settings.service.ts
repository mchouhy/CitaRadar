import type { Logger } from '@core/logger'
import type { SettingsRepository } from '@database/repositories'
import { DEFAULT_APP_SETTINGS, LIMITS } from '@shared/constants'
import type { AppSettings, BrowserChannel } from '@shared/types'

const SETTINGS_KEY = 'appSettings'
const CHANNELS: BrowserChannel[] = ['chromium', 'chrome', 'msedge']

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(Math.max(Math.round(value), min), max)
}

export class SettingsService {
  constructor(
    private readonly repository: SettingsRepository,
    private readonly logger: Logger
  ) {}

  get(): AppSettings {
    const stored = this.repository.get<Partial<AppSettings>>(SETTINGS_KEY)
    return this.normalize({ ...DEFAULT_APP_SETTINGS, ...stored })
  }

  update(input: AppSettings): AppSettings {
    const normalized = this.normalize(input)
    this.repository.set(SETTINGS_KEY, normalized)
    this.logger.info('Configuración actualizada')
    return normalized
  }

  private normalize(input: Partial<AppSettings>): AppSettings {
    const minIntervalSeconds = clamp(
      input.minIntervalSeconds ?? LIMITS.MIN_INTERVAL_SECONDS,
      LIMITS.MIN_INTERVAL_SECONDS,
      LIMITS.MAX_INTERVAL_SECONDS
    )
    const maxIntervalSeconds = clamp(
      input.maxIntervalSeconds ?? LIMITS.MAX_INTERVAL_SECONDS,
      minIntervalSeconds,
      LIMITS.MAX_INTERVAL_SECONDS
    )
    const defaultIntervalSeconds = clamp(
      input.defaultIntervalSeconds ?? LIMITS.DEFAULT_INTERVAL_SECONDS,
      minIntervalSeconds,
      maxIntervalSeconds
    )
    const browserChannel =
      input.browserChannel && CHANNELS.includes(input.browserChannel)
        ? input.browserChannel
        : DEFAULT_APP_SETTINGS.browserChannel

    return {
      minIntervalSeconds,
      maxIntervalSeconds,
      defaultIntervalSeconds,
      browserChannel,
      notificationsEnabled: input.notificationsEnabled ?? true
    }
  }
}
