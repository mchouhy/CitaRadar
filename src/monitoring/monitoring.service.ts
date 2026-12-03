import { AppError } from '@core/errors'
import type { Logger } from '@core/logger'
import type { Repositories } from '@database/repositories'
import type { ProcedureRegistry } from '@procedures/registry'
import type {
  Monitoring,
  MonitoringInput,
  MonitoringWithDetails
} from '@shared/types'
import type { SettingsService } from './settings.service'

export class MonitoringService {
  constructor(
    private readonly repositories: Repositories,
    private readonly registry: ProcedureRegistry,
    private readonly settings: SettingsService,
    private readonly logger: Logger
  ) {}

  listWithDetails(): MonitoringWithDetails[] {
    return this.repositories.monitorings.list().map((monitoring) => {
      const applicant = this.repositories.applicants.getById(monitoring.applicantId)
      const procedure = this.registry.get(monitoring.procedureId)

      return {
        ...monitoring,
        applicantName: applicant?.fullName ?? 'Solicitante no disponible',
        applicantDocumentType: applicant?.documentType ?? 'DNI',
        procedureName: procedure?.metadata.name ?? 'Procedimiento no disponible'
      }
    })
  }

  create(input: MonitoringInput): Monitoring {
    const applicant = this.repositories.applicants.getById(input.applicantId)
    if (!applicant) {
      throw new AppError('NOT_FOUND', 'El solicitante seleccionado no existe.')
    }

    const procedure = this.registry.get(input.procedureId)
    if (!procedure) {
      throw new AppError('NOT_FOUND', 'El procedimiento seleccionado no está disponible.')
    }

    const settings = this.settings.get()
    const requested = Number.isFinite(input.intervalSeconds)
      ? input.intervalSeconds
      : settings.defaultIntervalSeconds
    const intervalSeconds = Math.min(
      Math.max(Math.round(requested), settings.minIntervalSeconds),
      settings.maxIntervalSeconds
    )

    const officeValue = input.officeValue?.trim() || procedure.defaultOptions.officeValue

    const monitoring = this.repositories.monitorings.create({
      applicantId: input.applicantId,
      procedureId: input.procedureId,
      officeValue,
      intervalSeconds
    })

    this.logger.info('Monitorización creada', {
      monitoringId: monitoring.id,
      procedureId: monitoring.procedureId
    })

    return monitoring
  }

  reconcileInterrupted(): void {
    for (const monitoring of this.repositories.monitorings.list()) {
      if (
        monitoring.status === 'running' ||
        monitoring.status === 'waiting' ||
        monitoring.status === 'found'
      ) {
        this.repositories.monitorings.updateStatus(monitoring.id, {
          status: 'stopped',
          lastError: null
        })
        this.logger.warn('Monitorización interrumpida marcada como detenida', {
          monitoringId: monitoring.id
        })
      }
    }
  }

  remove(id: string): void {
    this.repositories.monitorings.remove(id)
    this.logger.info('Monitorización eliminada', { monitoringId: id })
  }
}
