import { useState, type ComponentType, type ReactElement } from 'react'
import type { PageId } from './lib/navigation'
import { useAppStore } from './lib/store'
import {
  ActivityIcon,
  AlertIcon,
  BellIcon,
  CloseIcon,
  DashboardIcon,
  HistoryIcon,
  RadarIcon,
  SettingsIcon,
  ShieldIcon,
  SpinnerIcon,
  UsersIcon
} from './components/icons'
import { Button } from './components/ui'
import { Dashboard } from './pages/Dashboard'
import { Applicants } from './pages/Applicants'
import { Monitorings } from './pages/Monitorings'
import { History } from './pages/History'
import { Settings } from './pages/Settings'

const NAV_ITEMS: {
  id: PageId
  label: string
  description: string
  icon: ComponentType<{ className?: string }>
}[] = [
  { id: 'dashboard', label: 'Dashboard', description: 'Resumen y avisos', icon: DashboardIcon },
  { id: 'applicants', label: 'Solicitantes', description: 'Perfiles cifrados', icon: UsersIcon },
  { id: 'monitorings', label: 'Monitorizaciones', description: 'Procesos y sesiones', icon: ActivityIcon },
  { id: 'history', label: 'Historial', description: 'Resultados', icon: HistoryIcon },
  { id: 'settings', label: 'Configuración', description: 'Intervalos y navegador', icon: SettingsIcon }
]

const PAGE_META: Record<PageId, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Dashboard',
    subtitle: 'Vista general de la disponibilidad y del estado de las monitorizaciones.'
  },
  applicants: {
    title: 'Solicitantes',
    subtitle: 'Gestiona perfiles reutilizables con almacenamiento local cifrado.'
  },
  monitorings: {
    title: 'Monitorizaciones',
    subtitle: 'Configura y controla las comprobaciones contra el portal.'
  },
  history: {
    title: 'Historial',
    subtitle: 'Consulta las comprobaciones registradas y su diagnóstico.'
  },
  settings: {
    title: 'Configuración',
    subtitle: 'Ajusta intervalos, navegador y notificaciones.'
  }
}

function Toast(): ReactElement | null {
  const { notification, dismissNotification } = useAppStore()
  if (!notification) return null

  const tone =
    notification.kind === 'availability'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
      : notification.kind === 'error'
        ? 'border-rose-200 bg-rose-50 text-rose-900'
        : 'border-indigo-200 bg-indigo-50 text-indigo-900'

  return (
    <div className="fixed bottom-6 right-6 z-[60] w-96 max-w-[calc(100vw-3rem)]">
      <div className={`rounded-2xl border p-4 shadow-xl shadow-slate-900/10 ${tone}`}>
        <div className="flex items-start gap-3">
          <div className="mt-0.5">
            {notification.kind === 'availability' ? (
              <BellIcon className="h-5 w-5" />
            ) : notification.kind === 'error' ? (
              <AlertIcon className="h-5 w-5" />
            ) : (
              <RadarIcon className="h-5 w-5" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{notification.title}</p>
            <p className="mt-1 text-xs opacity-80">{notification.body}</p>
          </div>
          <button
            type="button"
            onClick={dismissNotification}
            className="rounded-lg p-1 opacity-60 transition hover:bg-black/5 hover:opacity-100"
            aria-label="Cerrar aviso"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

export function App() {
  const [page, setPage] = useState<PageId>('dashboard')
  const [historyFilter, setHistoryFilter] = useState<string | null>(null)
  const { monitorings, loading, error, setError } = useAppStore()

  const hasFound = monitorings.some((item) => item.status === 'found')
  const activeCount = monitorings.filter(
    (item) => item.status === 'running' || item.status === 'waiting'
  ).length

  const navigate = (next: PageId): void => {
    if (next === 'history') setHistoryFilter(null)
    setPage(next)
  }

  const openHistory = (monitoringId: string): void => {
    setHistoryFilter(monitoringId)
    setPage('history')
  }

  const meta = PAGE_META[page]

  return (
    <div className="flex h-full overflow-hidden">
      <aside className="flex w-64 flex-shrink-0 flex-col border-r border-slate-900/50 bg-slate-950 text-slate-300">
        <div className="flex items-center gap-3 px-5 py-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-teal-400 text-white shadow-lg shadow-indigo-900/40">
            <RadarIcon className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-white">CitaRadar</p>
            <p className="text-[11px] text-slate-500">Monitor de citas · ICP Plus</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const active = page === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                  active
                    ? 'bg-white/10 text-white shadow-sm ring-1 ring-white/10'
                    : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                }`}
              >
                <Icon
                  className={`h-[18px] w-[18px] ${
                    active ? 'text-indigo-300' : 'text-slate-500 group-hover:text-slate-300'
                  }`}
                />
                <span className="flex-1">
                  <span className="block text-sm font-medium">{item.label}</span>
                  <span className="block text-[11px] text-slate-500">{item.description}</span>
                </span>
                {item.id === 'monitorings' && hasFound ? (
                  <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
                ) : item.id === 'monitorings' && activeCount > 0 ? (
                  <span className="h-2 w-2 rounded-full bg-indigo-400" />
                ) : null}
              </button>
            )
          })}
        </nav>

        <div className="m-3 rounded-xl border border-white/5 bg-white/5 p-3">
          <div className="flex items-center gap-2 text-[11px] font-medium text-slate-300">
            <ShieldIcon className="h-4 w-4 text-emerald-400" />
            Datos sólo en este equipo
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
            Perfiles cifrados, sin telemetría y con una única sesión activa contra el portal.
          </p>
          <p className="mt-2 text-[10px] text-slate-600">CitaRadar 0.1.0 · MVP Madrid N.I.E.</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="z-20 border-b border-slate-200/80 bg-slate-100/80 px-8 py-5 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-slate-900">{meta.title}</h1>
              <p className="text-sm text-slate-500">{meta.subtitle}</p>
            </div>
            <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-500 shadow-sm">
              <span
                className={`h-2 w-2 rounded-full ${
                  activeCount > 0 ? 'bg-indigo-500 animate-pulse' : 'bg-slate-300'
                }`}
              />
              {activeCount > 0 ? `${activeCount} activa(s)` : 'Sin sesión activa'}
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-6xl px-8 py-7">
            {error ? (
              <div className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                <div className="flex items-start gap-2">
                  <AlertIcon className="mt-0.5 h-4 w-4 flex-shrink-0" />
                  <span>{error}</span>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setError(null)}>
                  Descartar
                </Button>
              </div>
            ) : null}

            {loading ? (
              <div className="flex h-64 flex-col items-center justify-center gap-3 text-slate-400">
                <SpinnerIcon className="h-6 w-6 animate-spin" />
                <p className="text-sm">Cargando datos locales…</p>
              </div>
            ) : page === 'dashboard' ? (
              <Dashboard onNavigate={navigate} />
            ) : page === 'applicants' ? (
              <Applicants />
            ) : page === 'monitorings' ? (
              <Monitorings onOpenHistory={openHistory} onNavigate={navigate} />
            ) : page === 'history' ? (
              <History
                initialMonitoringId={historyFilter}
                onClearFilter={() => setHistoryFilter(null)}
              />
            ) : (
              <Settings />
            )}
          </div>
        </main>
      </div>

      <Toast />
    </div>
  )
}
