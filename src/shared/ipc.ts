import type {
  AppNotification,
  AppSettings,
  Applicant,
  ApplicantInput,
  CheckResult,
  Monitoring,
  MonitoringInput,
  MonitoringUpdate,
  MonitoringWithDetails,
  NationalityOption,
  ProcedureSummary,
  RunnerStatus
} from './types'

export const IPC = {
  applicants: {
    list: 'applicants:list',
    create: 'applicants:create',
    update: 'applicants:update',
    remove: 'applicants:remove'
  },
  monitorings: {
    list: 'monitorings:list',
    create: 'monitorings:create',
    remove: 'monitorings:remove',
    start: 'monitorings:start',
    stop: 'monitorings:stop',
    status: 'monitorings:status',
    closeBrowser: 'monitorings:close-browser'
  },
  checks: {
    byMonitoring: 'checks:by-monitoring',
    all: 'checks:all'
  },
  procedures: {
    list: 'procedures:list'
  },
  nationalities: {
    list: 'nationalities:list',
    refresh: 'nationalities:refresh'
  },
  settings: {
    get: 'settings:get',
    update: 'settings:update'
  },
  events: {
    monitoringUpdate: 'events:monitoring-update',
    notification: 'events:notification'
  }
} as const

export interface CitaRadarApi {
  applicants: {
    list(): Promise<Applicant[]>
    create(input: ApplicantInput): Promise<Applicant>
    update(id: string, input: ApplicantInput): Promise<Applicant>
    remove(id: string): Promise<void>
  }
  monitorings: {
    list(): Promise<MonitoringWithDetails[]>
    create(input: MonitoringInput): Promise<Monitoring>
    remove(id: string): Promise<void>
    start(id: string): Promise<void>
    stop(id: string): Promise<void>
    status(id: string): Promise<RunnerStatus | null>
    closeBrowser(): Promise<void>
  }
  checks: {
    byMonitoring(monitoringId: string, limit?: number): Promise<CheckResult[]>
    all(limit?: number): Promise<CheckResult[]>
  }
  procedures: {
    list(): Promise<ProcedureSummary[]>
  }
  nationalities: {
    list(): Promise<NationalityOption[]>
    refresh(): Promise<NationalityOption[]>
  }
  settings: {
    get(): Promise<AppSettings>
    update(settings: AppSettings): Promise<AppSettings>
  }
  events: {
    onMonitoringUpdate(listener: (update: MonitoringUpdate) => void): () => void
    onNotification(listener: (notification: AppNotification) => void): () => void
  }
}
