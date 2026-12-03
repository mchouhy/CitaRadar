import { useMemo, useState, type FormEvent } from 'react'
import {
  DOCUMENT_NUMBER_MAX_LENGTH,
  validateApplicantInput
} from '@shared/applicant-validation'
import type { Applicant, ApplicantInput, DocumentType } from '@shared/types'
import { api } from '../lib/api'
import { documentTypeLabel, maskDocument } from '../lib/format'
import { useAppStore } from '../lib/store'
import { Modal } from '../components/Modal'
import {
  AlertIcon,
  GlobeIcon,
  PlusIcon,
  RefreshIcon,
  ShieldIcon,
  TrashIcon,
  UsersIcon
} from '../components/icons'
import {
  Button,
  Card,
  EmptyState,
  Field,
  SectionHeader,
  inputClass
} from '../components/ui'

interface FormState {
  fullName: string
  documentType: DocumentType
  documentNumber: string
  birthYear: string
  nationalityCode: string
  nationalityLabel: string
}

const EMPTY_FORM: FormState = {
  fullName: '',
  documentType: 'DNI',
  documentNumber: '',
  birthYear: '',
  nationalityCode: '',
  nationalityLabel: ''
}

function toFormState(applicant: Applicant): FormState {
  return {
    fullName: applicant.fullName,
    documentType: applicant.documentType,
    documentNumber: applicant.documentNumber,
    birthYear: String(applicant.birthYear),
    nationalityCode: applicant.nationalityCode,
    nationalityLabel: applicant.nationalityLabel
  }
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/)
  return `${parts[0]?.charAt(0) ?? ''}${parts[1]?.charAt(0) ?? ''}`.toUpperCase() || '?'
}

export function Applicants() {
  const {
    applicants,
    nationalities,
    refreshApplicants,
    refreshAll,
    refreshNationalities,
    notify,
    setError
  } = useAppStore()

  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Applicant | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [refreshingCountries, setRefreshingCountries] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<Applicant | null>(null)
  const currentYear = new Date().getFullYear()

  const nationalitiesById = useMemo(
    () => new Map(nationalities.map((option) => [option.code, option.label])),
    [nationalities]
  )

  const openCreate = (): void => {
    setEditing(null)
    setForm(EMPTY_FORM)
    setErrors({})
    setFormError(null)
    setOpen(true)
  }

  const openEdit = (applicant: Applicant): void => {
    setEditing(applicant)
    setForm(toFormState(applicant))
    setErrors({})
    setFormError(null)
    setOpen(true)
  }

  const update = (patch: Partial<FormState>): void => {
    setForm((current) => ({ ...current, ...patch }))
  }

  const loadCountries = async (): Promise<void> => {
    setRefreshingCountries(true)
    setFormError(null)
    try {
      const options = await api().nationalities.refresh()
      await refreshNationalities()
      notify({
        title: 'Listado de países actualizado',
        body: `Se han cargado ${options.length} países desde el portal.`,
        kind: 'info'
      })
    } catch (cause) {
      const message =
        cause instanceof Error
          ? cause.message
          : 'No se ha podido cargar el listado de países.'
      setFormError(message)
      notify({ title: 'No se pudo actualizar el listado', body: message, kind: 'error' })
    } finally {
      setRefreshingCountries(false)
    }
  }

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    setFormError(null)

    const birthYear = Number(form.birthYear)
    const payload: ApplicantInput = {
      fullName: form.fullName,
      documentType: form.documentType,
      documentNumber: form.documentNumber,
      birthYear,
      nationalityCode: form.nationalityCode,
      nationalityLabel: form.nationalityLabel
    }

    const validation = validateApplicantInput(payload)
    if (!validation.valid) {
      const nextErrors: Record<string, string> = {}
      for (const issue of validation.issues) {
        if (!nextErrors[issue.field]) nextErrors[issue.field] = issue.message
      }
      setErrors(nextErrors)
      return
    }

    setSaving(true)
    try {
      if (editing) {
        await api().applicants.update(editing.id, payload)
      } else {
        await api().applicants.create(payload)
      }
      await refreshApplicants()
      setOpen(false)
      notify({
        title: editing ? 'Solicitante actualizado' : 'Solicitante creado',
        body: 'El perfil se ha guardado localmente con los datos cifrados.',
        kind: 'info'
      })
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'No se ha podido guardar el perfil.')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (): Promise<void> => {
    if (!pendingDelete) return
    try {
      await api().applicants.remove(pendingDelete.id)
      await refreshAll()
      setPendingDelete(null)
      notify({
        title: 'Solicitante eliminado',
        body: 'El perfil y sus monitorizaciones asociadas se han eliminado.',
        kind: 'info'
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se ha podido eliminar el perfil.')
      setPendingDelete(null)
    }
  }

  const maxLength = DOCUMENT_NUMBER_MAX_LENGTH[form.documentType]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Solicitantes</h1>
          <p className="mt-1 text-sm text-slate-500">
            Perfiles reutilizables. Los datos sensibles se guardan cifrados en este equipo.
          </p>
        </div>
        <Button icon={<PlusIcon className="h-4 w-4" />} onClick={openCreate}>
          Nuevo solicitante
        </Button>
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <SectionHeader
            title={`${applicants.length} ${
              applicants.length === 1 ? 'perfil guardado' : 'perfiles guardados'
            }`}
            description={`${nationalities.length} países disponibles en la caché local.`}
          />
          <Button
            variant="outline"
            size="sm"
            loading={refreshingCountries}
            icon={<GlobeIcon className="h-4 w-4" />}
            onClick={loadCountries}
          >
            Actualizar países
          </Button>
        </div>

        {applicants.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<UsersIcon className="h-6 w-6" />}
              title="Todavía no hay solicitantes"
              description="Crea un perfil con los datos que solicita el procedimiento. Podrás reutilizarlo en varias monitorizaciones."
              action={
                <Button onClick={openCreate} icon={<PlusIcon className="h-4 w-4" />}>
                  Crear el primer perfil
                </Button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left">
              <thead>
                <tr className="border-b border-slate-100 text-xs uppercase tracking-wider text-slate-400">
                  <th className="px-6 py-3 font-semibold">Solicitante</th>
                  <th className="px-6 py-3 font-semibold">Documento</th>
                  <th className="px-6 py-3 font-semibold">Nacimiento</th>
                  <th className="px-6 py-3 font-semibold">Nacionalidad</th>
                  <th className="px-6 py-3 text-right font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {applicants.map((applicant) => (
                  <tr key={applicant.id} className="transition hover:bg-slate-50/60">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-600">
                          {initials(applicant.fullName)}
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {applicant.fullName}
                          </p>
                          <p className="text-xs text-slate-400">
                            Alta {new Date(applicant.createdAt).toLocaleDateString('es-ES')}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-600">
                      <p>{documentTypeLabel(applicant.documentType)}</p>
                      <p className="font-mono text-xs text-slate-400">
                        {maskDocument(applicant.documentNumber)}
                      </p>
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-600">{applicant.birthYear}</td>
                    <td className="px-6 py-4 text-sm text-slate-600">
                      {applicant.nationalityLabel ||
                        nationalitiesById.get(applicant.nationalityCode) ||
                        '—'}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="sm" onClick={() => openEdit(applicant)}>
                          Editar
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                          icon={<TrashIcon className="h-4 w-4" />}
                          onClick={() => setPendingDelete(applicant)}
                        >
                          Eliminar
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white/60 px-5 py-4 text-xs text-slate-500">
        <ShieldIcon className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-500" />
        <p>
          Los perfiles se almacenan en una base de datos SQLite local. El nombre, el documento y el
          país se cifran con AES-256-GCM. La clave se protege con el mecanismo seguro del sistema
          operativo cuando está disponible. No se envían datos a servicios externos.
        </p>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Editar solicitante' : 'Nuevo solicitante'}
        description="Estos datos se usarán para completar la pantalla de datos personales del portal."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" form="applicant-form" loading={saving}>
              {editing ? 'Guardar cambios' : 'Crear perfil'}
            </Button>
          </>
        }
      >
        <form id="applicant-form" className="space-y-5" onSubmit={submit}>
          {formError ? (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
              <AlertIcon className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span>{formError}</span>
            </div>
          ) : null}

          <Field label="Nombre y apellidos" htmlFor="fullName" required error={errors.fullName}>
            <input
              id="fullName"
              className={inputClass}
              value={form.fullName}
              maxLength={50}
              autoComplete="off"
              placeholder="Tal y como aparece en el documento"
              onChange={(event) => update({ fullName: event.target.value })}
            />
          </Field>

          <div className="space-y-1.5">
            <span className="text-sm font-medium text-slate-700">
              Tipo de documento <span className="text-rose-500">*</span>
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(['DNI', 'PASSPORT'] as DocumentType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => update({ documentType: type })}
                  className={`h-10 rounded-xl border text-sm font-semibold transition ${
                    form.documentType === type
                      ? 'border-indigo-300 bg-indigo-50 text-indigo-700 ring-2 ring-indigo-100'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {documentTypeLabel(type)}
                </button>
              ))}
            </div>
            {errors.documentType ? (
              <p className="text-xs font-medium text-rose-600">{errors.documentType}</p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Número de documento"
              htmlFor="documentNumber"
              required
              error={errors.documentNumber}
              hint={`Máximo ${maxLength} caracteres para ${documentTypeLabel(form.documentType)}.`}
            >
              <input
                id="documentNumber"
                className={inputClass}
                value={form.documentNumber}
                maxLength={maxLength}
                autoComplete="off"
                onChange={(event) => update({ documentNumber: event.target.value })}
              />
            </Field>

            <Field
              label="Año de nacimiento"
              htmlFor="birthYear"
              required
              error={errors.birthYear}
              hint={`Cuatro cifras, entre 1900 y ${currentYear}.`}
            >
              <input
                id="birthYear"
                type="number"
                min={1900}
                max={currentYear}
                className={inputClass}
                value={form.birthYear}
                onChange={(event) => update({ birthYear: event.target.value })}
              />
            </Field>
          </div>

          <Field
            label="País de nacionalidad"
            htmlFor="nationality"
            required
            error={errors.nationalityCode ?? errors.nationalityLabel}
            hint="El listado se obtiene del propio portal ICP Plus."
          >
            <select
              id="nationality"
              className={inputClass}
              value={form.nationalityCode}
              onChange={(event) => {
                const code = event.target.value
                update({
                  nationalityCode: code,
                  nationalityLabel: nationalitiesById.get(code) ?? ''
                })
              }}
              disabled={nationalities.length === 0}
            >
              <option value="">
                {nationalities.length === 0 ? 'Sin países cargados' : 'Seleccionar…'}
              </option>
              {nationalities.map((option) => (
                <option key={option.code} value={option.code}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>

          {nationalities.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
              <p className="text-xs text-amber-800">
                Necesitas cargar los países desde el portal. Se abrirá un navegador visible y se
                navegará hasta la pantalla de datos personales sin enviar ningún dato.
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                loading={refreshingCountries}
                icon={<RefreshIcon className="h-3.5 w-3.5" />}
                onClick={loadCountries}
              >
                Cargar países
              </Button>
            </div>
          ) : null}
        </form>
      </Modal>

      <Modal
        open={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        title="Eliminar solicitante"
        description="También se eliminarán sus monitorizaciones y el historial asociado."
        footer={
          <>
            <Button variant="ghost" onClick={() => setPendingDelete(null)}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={remove} icon={<TrashIcon className="h-4 w-4" />}>
              Eliminar definitivamente
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          ¿Quieres eliminar el perfil de{' '}
          <span className="font-semibold text-slate-900">{pendingDelete?.fullName}</span>? Esta
          acción no se puede deshacer.
        </p>
      </Modal>
    </div>
  )
}
