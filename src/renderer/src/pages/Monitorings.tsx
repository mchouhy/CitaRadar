import { useEffect, useMemo, useState, type FormEvent } from 'react'
import type { MonitoringWithDetails } from '@shared/types'
import { api } from '../lib/api'
import { formatInterval, formatRelative, maskName, secondsToMinutes } from '../lib/format'
import { useAppStore } from '../lib/store'
import type { PageId } from '../lib/navigation'
import { Modal } from '../components/Modal'
import {
  AlertIcon,
  BellIcon,
  HistoryIcon,
  PlayIcon,
  PlusIcon,
  RadarIcon,
  StopIcon,
  TrashIcon
} from '../components/icons'
import {
  Button,
  Card,
  EmptyState,
  Field,
  OutcomePill,
  SectionHeader,
  StatusPill,
  inputClass
} from '../components/ui'

interface CreateForm {
  applicantId: string
  procedureId: string
  officeValue: string
  minutes: string
}

export function Monitorings({
  onOpenHistory,
  onNavigate
}: {
  onOpenHistory: (monitoringId: string) => void
  onNavigate: (page: PageId) => void
}) {
  const {
    applicants,
    procedures,
    monitorings,
    settings,
    refreshAll,
    refreshMonitorings,
    notify,
    setError
  } = useAppStore()

  const [open, setOpen] = useState(false)
  const [form, setForm] = useState<CreateForm>({
    applicantId: '',
    procedureId: '',
    officeValue: '',
    minutes: '5'
  })
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<MonitoringWithDetails | null>(null)
  const [closingBrowser, setClosingBrowser] = useState(false)

  const activeId = useMemo(
    () =>
      monitorings.find((item) => item.status === 'running' || item.status === 'waiting')?.id ??
      null,
    [monitorings]
  )

  const blockingId = useMemo(
    () =>
      monitorings.find(
        (item) =>
          item.status === 'running' ||
          item.status === 'waiting' ||
          item.status === 'found' ||
          item.status === 'needs_intervention'
      )?.id ?? null,
    [monitorings]
  )

  const selectedProcedure = procedures.find((item) => item.id === form.procedureId)

  useEffect(() => {
    if (!open) return
    const procedure = procedures[0]
    const defaultMinutes = settings
      ? String(secondsToMinutes(settings.defaultIntervalSeconds))
      : '5'
    setForm({
      applicantId: applicants[0]?.id ?? '',
      procedureId: procedure?.id ?? '',
      officeValue: procedure?.defaultOffice.value ?? '99',
      minutes: defaultMinutes
    })
    setFormError(null)
  }, [open, applicants, procedures, settings])

  const openCreate = (): void => {
    if (applicants.length === 0) {
      onNavigate('applicants')
      return
    }
    setOpen(true)
  }

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    setFormError(null)

    if (!form.applicantId) {
      setFormError('Selecciona un solicitante.')
      return
    }
    if (!form.procedureId) {
      setFormError('Selecciona un procedimiento.')
      return
    }
    const minutes = Number(form.minutes)
    if (!Number.isFinite(minutes) || minutes <= 0) {
      setFormError('El intervalo debe ser un número de minutos mayor que cero.')
      return
    }

    setSaving(true)
    try {
      await api().monitorings.create({
        applicantId: form.applicantId,
        procedureId: form.procedureId,
        officeValue: form.officeValue,
        intervalSeconds: Math.round(minutes * 60)
      })
      await refreshAll()
      setOpen(false)
      notify({
        title: 'Monitorización creada',
        body: 'Puedes iniciarla cuando quieras. Sólo se permite una sesión activa a la vez.',
        kind: 'info'
      })
    } catch (cause) {
      setFormError(
        cause instanceof Error ? cause.message : 'No se ha podido crear la monitorización.'
      )
    } finally {
      setSaving(false)
    }
  }

  const start = async (id: string): Promise<void> => {
    setBusyId(id)
    try {
      await api().monitorings.start(id)
      await refreshMonitorings()
      notify({
        title: 'Monitorización iniciada',
        body: 'Se abrirá un navegador visible para recorrer el portal.',
        kind: 'info'
      })
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'No se ha podido iniciar.'
      setError(message)
      notify({ title: 'No se ha podido iniciar', body: message, kind: 'error' })
    } finally {
      setBusyId(null)
    }
  }

  const stop = async (id: string): Promise<void> => {
    setBusyId(id)
    try {
      await api().monitorings.stop(id)
      await refreshMonitorings()
      notify({ title: 'Monitorización detenida', body: 'El navegador se ha cerrado.', kind: 'info' })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se ha podido detener.')
    } finally {
      setBusyId(null)
    }
  }

  const closeBrowser = async (): Promise<void> => {
    setClosingBrowser(true)
    try {
      await api().monitorings.closeBrowser()
      await refreshMonitorings()
      notify({
        title: 'Navegador cerrado',
        body: 'La sesión conservada se ha liberado.',
        kind: 'info'
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se ha podido cerrar el navegador.')
    } finally {
      setClosingBrowser(false)
    }
  }

  const remove = async (): Promise<void> => {
    if (!pendingDelete) return
    try {
      await api().monitorings.remove(pendingDelete.id)
      await refreshAll()
      setPendingDelete(null)
      notify({ title: 'Monitorización eliminada', body: 'Se ha borrado también su historial.', kind: 'info' })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se ha podido eliminar.')
      setPendingDelete(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Monitorizaciones</h1>
          <p className="mt-1 text-sm text-slate-500">
            Una única sesión activa contra el portal. Intervalos con variación aleatoria y espera
            progresiva ante errores.
          </p>
        </div>
        <Button icon={<PlusIcon className="h-4 w-4" />} onClick={openCreate}>
          Nueva monitorización
        </Button>
      </div>

      {activeId ? (
        <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs font-medium text-sky-800">
          <RadarIcon className="h-4 w-4" />
          Hay una sesión activa. Detén la monitorización actual antes de iniciar otra.
        </div>
      ) : null}

      <Card>
        <div className="border-b border-slate-100 px-6 py-4">
          <SectionHeader
            title={`${monitorings.length} ${
              monitorings.length === 1 ? 'monitorización' : 'monitorizaciones'
            }`}
            description="Inicia, detén o revisa el historial de cada proceso."
          />
        </div>

        {monitorings.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<RadarIcon className="h-6 w-6" />}
              title="Sin monitorizaciones"
              description={
                applicants.length === 0
                  ? 'Primero crea un solicitante y después configura su monitorización.'
                  : 'Configura una monitorización para el procedimiento de Madrid – Asignación de N.I.E.'
              }
              action={
                <Button onClick={applicants.length === 0 ? () => onNavigate('applicants') : openCreate}>
                  {applicants.length === 0 ? 'Crear solicitante' : 'Crear monitorización'}
                </Button>
              }
            />
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {monitorings.map((item) => {
              const isActive = item.status === 'running' || item.status === 'waiting'
              const isFound = item.status === 'found'
              const isIntervention = item.status === 'needs_intervention'
              const blockedByOther = blockingId !== null && blockingId !== item.id
              const canStart = !isActive && !isFound && !isIntervention && !blockedByOther
              const busy = busyId === item.id

              return (
                <div key={item.id} className="px-6 py-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex min-w-0 items-start gap-4">
                      <div
                        className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl ${
                          isFound
                            ? 'bg-emerald-50 text-emerald-600'
                            : isActive
                              ? 'bg-indigo-50 text-indigo-600'
                              : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {isFound ? (
                          <BellIcon className="h-5 w-5" />
                        ) : (
                          <RadarIcon className="h-5 w-5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900">
                            {item.applicantName}
                          </p>
                          <StatusPill status={item.status} />
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">{item.procedureName}</p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                          <span>Oficina {item.officeValue === '99' ? 'cualquiera' : item.officeValue}</span>
                          <span>·</span>
                          <span>Cada {formatInterval(item.intervalSeconds)}</span>
                          <span>·</span>
                          <span>Última: {formatRelative(item.lastCheckAt)}</span>
                          {item.lastOutcome ? (
                            <>
                              <span>·</span>
                              <OutcomePill outcome={item.lastOutcome} />
                            </>
                          ) : null}
                        </div>
                        {item.lastError && item.status !== 'found' ? (
                          <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-700">
                            <AlertIcon className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
                            <span>{item.lastError}</span>
                          </p>
                        ) : null}
                        {isFound ? (
                          <p className="mt-2 text-xs font-medium text-emerald-700">
                            Revisa el navegador y continúa manualmente. No se ha reservado ninguna
                            cita.
                          </p>
                        ) : null}
                        {isIntervention ? (
                          <p className="mt-2 text-xs font-medium text-amber-700">
                            El navegador sigue abierto para revisión manual. Ciérralo antes de
                            reintentar.
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isActive ? (
                        <Button
                          variant="outline"
                          size="sm"
                          loading={busy}
                          icon={<StopIcon className="h-3.5 w-3.5" />}
                          onClick={() => stop(item.id)}
                        >
                          Detener
                        </Button>
                      ) : isFound || isIntervention ? (
                        <Button
                          variant="outline"
                          size="sm"
                          loading={closingBrowser}
                          onClick={closeBrowser}
                        >
                          Cerrar navegador
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          loading={busy}
                          disabled={!canStart}
                          title={
                            blockedByOther
                              ? 'Ya hay otra sesión activa contra el portal.'
                              : undefined
                          }
                          icon={<PlayIcon className="h-3.5 w-3.5" />}
                          onClick={() => start(item.id)}
                        >
                          {item.status === 'needs_intervention' ? 'Reintentar' : 'Iniciar'}
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={<HistoryIcon className="h-3.5 w-3.5" />}
                        onClick={() => onOpenHistory(item.id)}
                      >
                        Historial
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                        icon={<TrashIcon className="h-3.5 w-3.5" />}
                        onClick={() => setPendingDelete(item)}
                      >
                        Eliminar
                      </Button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Nueva monitorización"
        description="Selecciona el solicitante y el procedimiento. La oficina se mantiene en «Cualquier oficina» por defecto."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" form="monitoring-form" loading={saving}>
              Crear monitorización
            </Button>
          </>
        }
      >
        <form id="monitoring-form" className="space-y-5" onSubmit={submit}>
          {formError ? (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
              <AlertIcon className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span>{formError}</span>
            </div>
          ) : null}

          <Field label="Solicitante" htmlFor="applicant" required>
            <select
              id="applicant"
              className={inputClass}
              value={form.applicantId}
              onChange={(event) => {
                const applicantId = event.target.value
                setForm((current) => ({ ...current, applicantId }))
              }}
            >
              <option value="">Seleccionar…</option>
              {applicants.map((applicant) => (
                <option key={applicant.id} value={applicant.id}>
                  {applicant.fullName}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Procedimiento" htmlFor="procedure" required>
            <select
              id="procedure"
              className={inputClass}
              value={form.procedureId}
              onChange={(event) => {
                const procedureId = event.target.value
                const procedure = procedures.find((item) => item.id === procedureId)
                setForm((current) => ({
                  ...current,
                  procedureId,
                  officeValue: procedure?.defaultOffice.value ?? current.officeValue
                }))
              }}
            >
              <option value="">Seleccionar…</option>
              {procedures.map((procedure) => (
                <option key={procedure.id} value={procedure.id}>
                  {procedure.name}
                </option>
              ))}
            </select>
          </Field>

          {selectedProcedure ? (
            <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-center text-xs">
              <div>
                <p className="text-slate-400">Provincia</p>
                <p className="font-semibold text-slate-700">{selectedProcedure.province}</p>
              </div>
              <div>
                <p className="text-slate-400">Organismo</p>
                <p className="font-semibold text-slate-700">{selectedProcedure.organism}</p>
              </div>
              <div>
                <p className="text-slate-400">Código</p>
                <p className="font-semibold text-slate-700">{selectedProcedure.procedureCode}</p>
              </div>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Oficina" htmlFor="office">
              <select
                id="office"
                className={inputClass}
                value={form.officeValue}
                onChange={(event) =>
                  setForm((current) => ({ ...current, officeValue: event.target.value }))
                }
              >
                <option value={selectedProcedure?.defaultOffice.value ?? '99'}>
                  {selectedProcedure?.defaultOffice.label ?? 'Cualquier oficina'}
                </option>
              </select>
            </Field>

            <Field
              label="Intervalo (minutos)"
              htmlFor="minutes"
              hint={
                settings
                  ? `Mínimo ${secondsToMinutes(settings.minIntervalSeconds)} min · máximo ${secondsToMinutes(
                      settings.maxIntervalSeconds
                    )} min.`
                  : 'Se aplicará un mínimo prudente.'
              }
            >
              <input
                id="minutes"
                type="number"
                min={settings ? secondsToMinutes(settings.minIntervalSeconds) : 1}
                max={settings ? secondsToMinutes(settings.maxIntervalSeconds) : 60}
                className={inputClass}
                value={form.minutes}
                onChange={(event) =>
                  setForm((current) => ({ ...current, minutes: event.target.value }))
                }
              />
            </Field>
          </div>

          <p className="text-xs text-slate-500">
            Se aplica una variación aleatoria moderada al intervalo y espera progresiva si hay
            errores. No se eluden CAPTCHA ni bloqueos: ante una anomalía se detiene la sesión.
          </p>
        </form>
      </Modal>

      <Modal
        open={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        title="Eliminar monitorización"
        description="Se eliminarán también las comprobaciones registradas."
        footer={
          <>
            <Button variant="ghost" onClick={() => setPendingDelete(null)}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={remove} icon={<TrashIcon className="h-4 w-4" />}>
              Eliminar
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          ¿Eliminar la monitorización de{' '}
          <span className="font-semibold text-slate-900">
            {pendingDelete ? maskName(pendingDelete.applicantName) : ''}
          </span>
          ?
        </p>
      </Modal>
    </div>
  )
}
