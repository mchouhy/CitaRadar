import { useEffect, useMemo, useState } from 'react'
import { OUTCOME_LABELS, type CheckOutcome } from '@shared/types'
import { formatDateTime } from '../lib/format'
import { useAppStore } from '../lib/store'
import {
  ClockIcon,
  HistoryIcon,
  RefreshIcon
} from '../components/icons'
import {
  Button,
  Card,
  EmptyState,
  OutcomePill,
  SectionHeader,
  inputClass
} from '../components/ui'

export function History({
  initialMonitoringId,
  onClearFilter
}: {
  initialMonitoringId: string | null
  onClearFilter: () => void
}) {
  const { checks, monitorings, refreshChecks } = useAppStore()
  const [monitoringFilter, setMonitoringFilter] = useState(initialMonitoringId ?? '')
  const [outcomeFilter, setOutcomeFilter] = useState<CheckOutcome | ''>('')

  useEffect(() => {
    setMonitoringFilter(initialMonitoringId ?? '')
  }, [initialMonitoringId])

  const monitoringById = useMemo(
    () => new Map(monitorings.map((item) => [item.id, item])),
    [monitorings]
  )

  const filtered = useMemo(
    () =>
      checks.filter((check) => {
        if (monitoringFilter && check.monitoringId !== monitoringFilter) return false
        if (outcomeFilter && check.outcome !== outcomeFilter) return false
        return true
      }),
    [checks, monitoringFilter, outcomeFilter]
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Historial</h1>
          <p className="mt-1 text-sm text-slate-500">
            Registro local de comprobaciones. Los mensajes no incluyen datos personales.
          </p>
        </div>
        <Button
          variant="outline"
          icon={<RefreshIcon className="h-4 w-4" />}
          onClick={() => refreshChecks()}
        >
          Actualizar
        </Button>
      </div>

      <Card>
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <SectionHeader
            title={`${filtered.length} ${filtered.length === 1 ? 'resultado' : 'resultados'}`}
            description="Se muestran hasta 120 comprobaciones recientes."
          />
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500" htmlFor="history-monitoring">
                Monitorización
              </label>
              <select
                id="history-monitoring"
                className={`${inputClass} h-9 w-64`}
                value={monitoringFilter}
                onChange={(event) => {
                  setMonitoringFilter(event.target.value)
                  if (event.target.value === '') onClearFilter()
                }}
              >
                <option value="">Todas</option>
                {monitorings.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.applicantName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500" htmlFor="history-outcome">
                Resultado
              </label>
              <select
                id="history-outcome"
                className={`${inputClass} h-9 w-48`}
                value={outcomeFilter}
                onChange={(event) => setOutcomeFilter(event.target.value as CheckOutcome | '')}
              >
                <option value="">Todos</option>
                {(Object.keys(OUTCOME_LABELS) as CheckOutcome[]).map((outcome) => (
                  <option key={outcome} value={outcome}>
                    {OUTCOME_LABELS[outcome]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<HistoryIcon className="h-6 w-6" />}
              title="Sin resultados"
              description="Todavía no hay comprobaciones que coincidan con los filtros seleccionados."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left">
              <thead>
                <tr className="border-b border-slate-100 text-xs uppercase tracking-wider text-slate-400">
                  <th className="px-6 py-3 font-semibold">Fecha</th>
                  <th className="px-6 py-3 font-semibold">Monitorización</th>
                  <th className="px-6 py-3 font-semibold">Resultado</th>
                  <th className="px-6 py-3 font-semibold">Etapa</th>
                  <th className="px-6 py-3 font-semibold">Mensaje</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((check) => {
                  const monitoring = monitoringById.get(check.monitoringId)
                  return (
                    <tr key={check.id} className="align-top transition hover:bg-slate-50/60">
                      <td className="whitespace-nowrap px-6 py-3.5">
                        <div className="flex items-center gap-1.5 text-xs text-slate-500">
                          <ClockIcon className="h-3.5 w-3.5 text-slate-400" />
                          {formatDateTime(check.finishedAt)}
                        </div>
                      </td>
                      <td className="px-6 py-3.5">
                        <p className="text-sm font-medium text-slate-800">
                          {monitoring?.applicantName ?? 'Eliminada'}
                        </p>
                        <p className="text-xs text-slate-400">{monitoring?.procedureName ?? '—'}</p>
                      </td>
                      <td className="px-6 py-3.5">
                        <OutcomePill outcome={check.outcome} />
                      </td>
                      <td className="px-6 py-3.5 text-xs text-slate-500">
                        {check.stage ?? '—'}
                      </td>
                      <td className="px-6 py-3.5">
                        <p className="max-w-md text-xs text-slate-500">{check.message}</p>
                        {check.screenshotPath ? (
                          <p className="mt-1 text-[11px] text-slate-400" title={check.screenshotPath}>
                            Captura de diagnóstico guardada localmente
                          </p>
                        ) : null}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
