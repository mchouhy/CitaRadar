import type { ReactNode } from 'react'
import { api } from '../lib/api'
import { formatInterval, formatRelative } from '../lib/format'
import { useAppStore } from '../lib/store'
import {
  ActivityIcon,
  AlertIcon,
  BellIcon,
  CheckCircleIcon,
  ClockIcon,
  RadarIcon,
  RefreshIcon
} from '../components/icons'
import {
  Button,
  Card,
  EmptyState,
  OutcomePill,
  SectionHeader,
  StatusPill
} from '../components/ui'
import type { PageId } from '../lib/navigation'

function StatCard({
  icon,
  label,
  value,
  tone
}: {
  icon: ReactNode
  label: string
  value: number | string
  tone: string
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{label}</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">{value}</p>
        </div>
        <div className={`flex h-11 w-11 items-center justify-center rounded-2xl ${tone}`}>
          {icon}
        </div>
      </div>
    </Card>
  )
}

export function Dashboard({ onNavigate }: { onNavigate: (page: PageId) => void }) {
  const { monitorings, checks, refreshLive, refreshAll, setError } = useAppStore()

  const active = monitorings.filter((item) => item.status === 'running' || item.status === 'waiting')
  const found = monitorings.filter((item) => item.status === 'found')
  const interventions = monitorings.filter(
    (item) => item.status === 'needs_intervention' || item.status === 'error'
  )

  const today = new Date().toDateString()
  const checksToday = checks.filter(
    (check) => new Date(check.startedAt).toDateString() === today
  ).length

  const recent = checks.slice(0, 7)
  const byId = new Map(monitorings.map((item) => [item.id, item]))

  const closeBrowser = async (): Promise<void> => {
    try {
      await api().monitorings.closeBrowser()
      await refreshLive()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo cerrar el navegador.')
    }
  }

  const refresh = async (): Promise<void> => {
    await refreshAll()
  }

  return (
    <div className="space-y-6">
      {found.length > 0 ? (
        <div className="overflow-hidden rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-emerald-50 to-teal-50 p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
                <BellIcon className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-emerald-900">
                  Posibles citas disponibles
                </h2>
                <p className="mt-1 max-w-2xl text-sm text-emerald-800/80">
                  La monitorización se ha detenido y el navegador se mantiene abierto. Continúa
                  manualmente en la ventana del navegador para revisar el calendario. No se ha
                  seleccionado ninguna fecha ni confirmado ninguna cita.
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={closeBrowser}>
                Cerrar navegador
              </Button>
              <Button variant="success" onClick={() => onNavigate('monitorings')}>
                Ver monitorizaciones
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Estado de la monitorización
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Resumen local de disponibilidad, comprobaciones y avisos.
          </p>
        </div>
        <Button variant="outline" icon={<RefreshIcon className="h-4 w-4" />} onClick={refresh}>
          Actualizar
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={<ActivityIcon className="h-5 w-5" />}
          label="Activas"
          value={active.length}
          tone="bg-indigo-50 text-indigo-600"
        />
        <StatCard
          icon={<CheckCircleIcon className="h-5 w-5" />}
          label="Citas encontradas"
          value={found.length}
          tone="bg-emerald-50 text-emerald-600"
        />
        <StatCard
          icon={<AlertIcon className="h-5 w-5" />}
          label="Requieren intervención"
          value={interventions.length}
          tone="bg-amber-50 text-amber-600"
        />
        <StatCard
          icon={<ClockIcon className="h-5 w-5" />}
          label="Comprobaciones hoy"
          value={checksToday}
          tone="bg-sky-50 text-sky-600"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="border-b border-slate-100 px-6 py-5">
            <SectionHeader
              title="Monitorizaciones activas"
              description="Sesiones en curso o en espera de la siguiente comprobación."
              actions={
                active.length > 0 ? (
                  <StatusPill
                    status={
                      active.some((item) => item.status === 'waiting') ? 'waiting' : 'running'
                    }
                  />
                ) : null
              }
            />
          </div>
          <div className="divide-y divide-slate-100">
            {active.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={<RadarIcon className="h-6 w-6" />}
                  title="No hay monitorizaciones activas"
                  description="Crea una monitorización para empezar a comprobar disponibilidad con el intervalo configurado."
                  action={
                    <Button onClick={() => onNavigate('monitorings')}>Ir a monitorizaciones</Button>
                  }
                />
              </div>
            ) : (
              active.map((item) => (
                <div key={item.id} className="flex flex-wrap items-center gap-4 px-6 py-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <RadarIcon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {item.applicantName}
                    </p>
                    <p className="truncate text-xs text-slate-500">{item.procedureName}</p>
                  </div>
                  <div className="text-right">
                    <StatusPill status={item.status} />
                    <p className="mt-1 text-xs text-slate-400">
                      Cada {formatInterval(item.intervalSeconds)} · {formatRelative(item.lastCheckAt)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card>
          <div className="border-b border-slate-100 px-6 py-5">
            <SectionHeader title="Actividad reciente" description="Últimos resultados registrados." />
          </div>
          <div className="divide-y divide-slate-100">
            {recent.length === 0 ? (
              <p className="px-6 py-8 text-sm text-slate-500">Todavía no hay comprobaciones.</p>
            ) : (
              recent.map((check) => {
                const monitoring = byId.get(check.monitoringId)
                return (
                  <div key={check.id} className="px-6 py-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <OutcomePill outcome={check.outcome} />
                      <span className="text-xs text-slate-400">
                        {formatRelative(check.finishedAt)}
                      </span>
                    </div>
                    <p className="mt-1.5 truncate text-xs text-slate-500">
                      {monitoring?.applicantName ?? 'Monitorización eliminada'}
                    </p>
                  </div>
                )
              })
            )}
          </div>
        </Card>
      </div>

      {interventions.length > 0 ? (
        <Card className="border-amber-200">
          <div className="border-b border-amber-100 bg-amber-50/60 px-6 py-5">
            <SectionHeader
              title="Requieren intervención manual"
              description="La automatización se ha detenido para no insistir contra el portal."
              actions={
                <Button variant="outline" onClick={() => onNavigate('monitorings')}>
                  Revisar
                </Button>
              }
            />
          </div>
          <div className="divide-y divide-amber-100">
            {interventions.map((item) => (
              <div key={item.id} className="flex items-start gap-3 px-6 py-4">
                <AlertIcon className="mt-0.5 h-5 w-5 flex-shrink-0 text-amber-500" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">{item.applicantName}</p>
                  <p className="text-xs text-slate-500">{item.lastError ?? item.procedureName}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  )
}
