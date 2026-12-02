import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react'
import type {
  AppNotification,
  AppSettings,
  Applicant,
  CheckResult,
  MonitoringWithDetails,
  NationalityOption,
  ProcedureSummary
} from '@shared/types'
import { api } from './api'

interface AppStoreValue {
  applicants: Applicant[]
  monitorings: MonitoringWithDetails[]
  procedures: ProcedureSummary[]
  nationalities: NationalityOption[]
  settings: AppSettings | null
  checks: CheckResult[]
  loading: boolean
  error: string | null
  notification: AppNotification | null
  refreshAll(): Promise<void>
  refreshLive(): Promise<void>
  refreshApplicants(): Promise<void>
  refreshMonitorings(): Promise<void>
  refreshChecks(): Promise<void>
  refreshSettings(): Promise<void>
  refreshNationalities(): Promise<void>
  setError(message: string | null): void
  notify(notification: AppNotification): void
  dismissNotification(): void
}

const AppStoreContext = createContext<AppStoreValue | null>(null)

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return 'Ha ocurrido un error inesperado.'
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [applicants, setApplicants] = useState<Applicant[]>([])
  const [monitorings, setMonitorings] = useState<MonitoringWithDetails[]>([])
  const [procedures, setProcedures] = useState<ProcedureSummary[]>([])
  const [nationalities, setNationalities] = useState<NationalityOption[]>([])
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [checks, setChecks] = useState<CheckResult[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notification, setNotification] = useState<AppNotification | null>(null)
  const notificationTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const notify = useCallback((next: AppNotification) => {
    setNotification(next)
    if (notificationTimer.current) clearTimeout(notificationTimer.current)
    notificationTimer.current = setTimeout(() => setNotification(null), 9000)
  }, [])

  const dismissNotification = useCallback(() => {
    if (notificationTimer.current) clearTimeout(notificationTimer.current)
    setNotification(null)
  }, [])

  const refreshApplicants = useCallback(async () => {
    setApplicants(await api().applicants.list())
  }, [])

  const refreshMonitorings = useCallback(async () => {
    setMonitorings(await api().monitorings.list())
  }, [])

  const refreshChecks = useCallback(async () => {
    setChecks(await api().checks.all(120))
  }, [])

  const refreshSettings = useCallback(async () => {
    setSettings(await api().settings.get())
  }, [])

  const refreshNationalities = useCallback(async () => {
    setNationalities(await api().nationalities.list())
  }, [])

  const refreshAll = useCallback(async () => {
    try {
      const client = api()
      const [
        nextApplicants,
        nextMonitorings,
        nextProcedures,
        nextNationalities,
        nextSettings,
        nextChecks
      ] = await Promise.all([
        client.applicants.list(),
        client.monitorings.list(),
        client.procedures.list(),
        client.nationalities.list(),
        client.settings.get(),
        client.checks.all(120)
      ])
      setApplicants(nextApplicants)
      setMonitorings(nextMonitorings)
      setProcedures(nextProcedures)
      setNationalities(nextNationalities)
      setSettings(nextSettings)
      setChecks(nextChecks)
      setError(null)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setLoading(false)
    }
  }, [])

  const refreshLive = useCallback(async () => {
    try {
      const client = api()
      const [nextMonitorings, nextChecks] = await Promise.all([
        client.monitorings.list(),
        client.checks.all(120)
      ])
      setMonitorings(nextMonitorings)
      setChecks(nextChecks)
    } catch {
      // La siguiente comprobación periódica volverá a intentarlo.
    }
  }, [])

  useEffect(() => {
    void refreshAll()

    const interval = setInterval(() => {
      void refreshLive()
    }, 4000)

    let unsubscribeUpdate: (() => void) | undefined
    let unsubscribeNotification: (() => void) | undefined

    try {
      unsubscribeUpdate = api().events.onMonitoringUpdate(() => {
        void refreshLive()
      })
      unsubscribeNotification = api().events.onNotification((next) => {
        notify(next)
      })
    } catch {
      // La API estará disponible cuando se ejecute dentro de Electron.
    }

    return () => {
      clearInterval(interval)
      unsubscribeUpdate?.()
      unsubscribeNotification?.()
      if (notificationTimer.current) clearTimeout(notificationTimer.current)
    }
  }, [refreshAll, refreshLive, notify])

  const value = useMemo<AppStoreValue>(
    () => ({
      applicants,
      monitorings,
      procedures,
      nationalities,
      settings,
      checks,
      loading,
      error,
      notification,
      refreshAll,
      refreshLive,
      refreshApplicants,
      refreshMonitorings,
      refreshChecks,
      refreshSettings,
      refreshNationalities,
      setError,
      notify,
      dismissNotification
    }),
    [
      applicants,
      monitorings,
      procedures,
      nationalities,
      settings,
      checks,
      loading,
      error,
      notification,
      refreshAll,
      refreshLive,
      refreshApplicants,
      refreshMonitorings,
      refreshChecks,
      refreshSettings,
      refreshNationalities,
      notify,
      dismissNotification
    ]
  )

  return <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>
}

export function useAppStore(): AppStoreValue {
  const value = useContext(AppStoreContext)
  if (!value) throw new Error('useAppStore debe usarse dentro de AppProvider.')
  return value
}
