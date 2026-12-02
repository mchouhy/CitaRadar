import { useEffect, useState, type FormEvent } from 'react'
import type { AppSettings, BrowserChannel } from '@shared/types'
import { api } from '../lib/api'
import { secondsToMinutes } from '../lib/format'
import { useAppStore } from '../lib/store'
import {
  AlertIcon,
  GlobeIcon,
  RefreshIcon,
  ShieldIcon
} from '../components/icons'
import {
  Button,
  Card,
  Field,
  SectionHeader,
  Toggle,
  inputClass
} from '../components/ui'

interface SettingsForm {
  defaultMinutes: string
  minMinutes: string
  maxMinutes: string
  browserChannel: BrowserChannel
  notificationsEnabled: boolean
}

const CHANNEL_LABELS: Record<BrowserChannel, string> = {
  chromium: 'Chromium de Playwright (recomendado)',
  chrome: 'Google Chrome instalado',
  msedge: 'Microsoft Edge instalado'
}

export function Settings() {
  const { settings, refreshSettings, refreshNationalities, notify, setError } = useAppStore()
  const [form, setForm] = useState<SettingsForm | null>(null)
  const [saving, setSaving] = useState(false)
  const [refreshingCountries, setRefreshingCountries] = useState(false)
  const [closingBrowser, setClosingBrowser] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    if (!settings) return
    setForm({
      defaultMinutes: String(secondsToMinutes(settings.defaultIntervalSeconds)),
      minMinutes: String(secondsToMinutes(settings.minIntervalSeconds)),
      maxMinutes: String(secondsToMinutes(settings.maxIntervalSeconds)),
      browserChannel: settings.browserChannel,
      notificationsEnabled: settings.notificationsEnabled
    })
  }, [settings])

  const update = (patch: Partial<SettingsForm>): void => {
    setForm((current) => (current ? { ...current, ...patch } : current))
  }

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    if (!form) return
    setFormError(null)

    const minMinutes = Number(form.minMinutes)
    const maxMinutes = Number(form.maxMinutes)
    const defaultMinutes = Number(form.defaultMinutes)

    if (![minMinutes, maxMinutes, defaultMinutes].every((value) => Number.isFinite(value) && value > 0)) {
      setFormError('Los intervalos deben ser números de minutos mayores que cero.')
      return
    }
    if (minMinutes > maxMinutes) {
      setFormError('El intervalo mínimo no puede ser mayor que el máximo.')
      return
    }
    if (defaultMinutes < minMinutes || defaultMinutes > maxMinutes) {
      setFormError('El intervalo por defecto debe estar entre el mínimo y el máximo.')
      return
    }

    const payload: AppSettings = {
      minIntervalSeconds: Math.round(minMinutes * 60),
      maxIntervalSeconds: Math.round(maxMinutes * 60),
      defaultIntervalSeconds: Math.round(defaultMinutes * 60),
      browserChannel: form.browserChannel,
      notificationsEnabled: form.notificationsEnabled
    }

    setSaving(true)
    try {
      const saved = await api().settings.update(payload)
      await refreshSettings()
      setForm({
        defaultMinutes: String(secondsToMinutes(saved.defaultIntervalSeconds)),
        minMinutes: String(secondsToMinutes(saved.minIntervalSeconds)),
        maxMinutes: String(secondsToMinutes(saved.maxIntervalSeconds)),
        browserChannel: saved.browserChannel,
        notificationsEnabled: saved.notificationsEnabled
      })
      notify({
        title: 'Configuración guardada',
        body: 'Los cambios se aplicarán en las próximas comprobaciones.',
        kind: 'info'
      })
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'No se ha podido guardar.')
    } finally {
      setSaving(false)
    }
  }

  const refreshCountries = async (): Promise<void> => {
    setRefreshingCountries(true)
    try {
      const options = await api().nationalities.refresh()
      await refreshNationalities()
      notify({
        title: 'Países actualizados',
        body: `Se han cargado ${options.length} países desde el portal.`,
        kind: 'info'
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se ha podido actualizar el listado.')
    } finally {
      setRefreshingCountries(false)
    }
  }

  const closeBrowser = async (): Promise<void> => {
    setClosingBrowser(true)
    try {
      await api().monitorings.closeBrowser()
      notify({ title: 'Navegador cerrado', body: 'Se ha liberado la sesión automatizada.', kind: 'info' })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se ha podido cerrar el navegador.')
    } finally {
      setClosingBrowser(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Configuración</h1>
        <p className="mt-1 text-sm text-slate-500">
          Intervalos, navegador y notificaciones. Todo se guarda localmente.
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="border-b border-slate-100 px-6 py-5">
            <SectionHeader
              title="Parámetros de comprobación"
              description="Se aplican a las nuevas comprobaciones y monitorizaciones."
            />
          </div>
          <form className="space-y-5 px-6 py-5" onSubmit={submit}>
            {formError ? (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
                <AlertIcon className="mt-0.5 h-4 w-4 flex-shrink-0" />
                <span>{formError}</span>
              </div>
            ) : null}

            {form ? (
              <>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Intervalo por defecto (min)" htmlFor="defaultMinutes">
                    <input
                      id="defaultMinutes"
                      type="number"
                      min={1}
                      className={inputClass}
                      value={form.defaultMinutes}
                      onChange={(event) => update({ defaultMinutes: event.target.value })}
                    />
                  </Field>
                  <Field label="Mínimo (min)" htmlFor="minMinutes">
                    <input
                      id="minMinutes"
                      type="number"
                      min={1}
                      className={inputClass}
                      value={form.minMinutes}
                      onChange={(event) => update({ minMinutes: event.target.value })}
                    />
                  </Field>
                  <Field label="Máximo (min)" htmlFor="maxMinutes">
                    <input
                      id="maxMinutes"
                      type="number"
                      min={1}
                      className={inputClass}
                      value={form.maxMinutes}
                      onChange={(event) => update({ maxMinutes: event.target.value })}
                    />
                  </Field>
                </div>

                <Field
                  label="Navegador automatizado"
                  htmlFor="browserChannel"
                  hint="Siempre se usa un directorio de datos independiente, nunca tu perfil personal."
                >
                  <select
                    id="browserChannel"
                    className={inputClass}
                    value={form.browserChannel}
                    onChange={(event) =>
                      update({ browserChannel: event.target.value as BrowserChannel })
                    }
                  >
                    {(Object.keys(CHANNEL_LABELS) as BrowserChannel[]).map((channel) => (
                      <option key={channel} value={channel}>
                        {CHANNEL_LABELS[channel]}
                      </option>
                    ))}
                  </select>
                </Field>

                <div className="rounded-xl border border-slate-200 px-4 py-3.5">
                  <Toggle
                    checked={form.notificationsEnabled}
                    onChange={(value) => update({ notificationsEnabled: value })}
                    label="Notificaciones nativas"
                    description="Avisa cuando se detecte posible disponibilidad de citas."
                  />
                </div>

                <div className="flex justify-end">
                  <Button type="submit" loading={saving}>
                    Guardar configuración
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-sm text-slate-500">Cargando configuración…</p>
            )}
          </form>
        </Card>

        <div className="space-y-6">
          <Card className="p-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <GlobeIcon className="h-4 w-4 text-indigo-500" />
              Datos del portal
            </div>
            <p className="mt-2 text-xs text-slate-500">
              El listado de países se obtiene del propio formulario del portal. Actualizarlo abre
              un navegador visible y navega hasta la pantalla de datos personales sin enviar datos
              del solicitante.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-4 w-full"
              loading={refreshingCountries}
              icon={<RefreshIcon className="h-4 w-4" />}
              onClick={refreshCountries}
            >
              Actualizar países
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="mt-2 w-full"
              loading={closingBrowser}
              onClick={closeBrowser}
            >
              Cerrar navegador automatizado
            </Button>
          </Card>

          <Card className="border-emerald-200 p-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ShieldIcon className="h-4 w-4 text-emerald-500" />
              Privacidad
            </div>
            <ul className="mt-3 space-y-2 text-xs text-slate-500">
              <li>Datos cifrados con AES-256-GCM en SQLite local.</li>
              <li>Clave protegida con el almacén seguro del sistema cuando está disponible.</li>
              <li>Sin telemetría ni envío de datos a servicios externos.</li>
              <li>Logs y mensajes de error sin datos personales.</li>
            </ul>
          </Card>

          <Card className="p-6">
            <p className="text-sm font-semibold text-slate-900">Uso responsable</p>
            <p className="mt-2 text-xs text-slate-500">
              La aplicación no elude CAPTCHA, bloqueos ni límites. Ante pantallas desconocidas o
              anomalías, detiene la sesión y solicita intervención manual. No reserva citas en esta
              versión.
            </p>
          </Card>
        </div>
      </div>
    </div>
  )
}
