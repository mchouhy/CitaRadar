import { AppError } from '@core/errors'
import type { Logger } from '@core/logger'
import type { ApplicantRepository } from '@database/repositories'
import {
  formatValidationIssues,
  validateApplicantInput
} from '@shared/applicant-validation'
import type { Applicant, ApplicantInput } from '@shared/types'

export class ApplicantService {
  constructor(
    private readonly repository: ApplicantRepository,
    private readonly logger: Logger
  ) {}

  list(): Applicant[] {
    return this.repository.list()
  }

  get(id: string): Applicant {
    const applicant = this.repository.getById(id)
    if (!applicant) {
      throw new AppError('NOT_FOUND', 'El solicitante no existe.')
    }
    return applicant
  }

  create(input: ApplicantInput): Applicant {
    this.assertValid(input)
    const applicant = this.repository.create(input)
    this.logger.info('Solicitante creado', { applicantId: applicant.id })
    return applicant
  }

  update(id: string, input: ApplicantInput): Applicant {
    this.assertValid(input)
    const existing = this.repository.getById(id)
    if (!existing) {
      throw new AppError('NOT_FOUND', 'El solicitante no existe.')
    }
    const applicant = this.repository.update(id, input)
    this.logger.info('Solicitante actualizado', { applicantId: id })
    return applicant
  }

  remove(id: string): void {
    const existing = this.repository.getById(id)
    if (!existing) {
      throw new AppError('NOT_FOUND', 'El solicitante no existe.')
    }
    this.repository.remove(id)
    this.logger.info('Solicitante eliminado', { applicantId: id })
  }

  private assertValid(input: ApplicantInput): void {
    const result = validateApplicantInput(input)
    if (!result.valid) {
      throw new AppError('VALIDATION_ERROR', formatValidationIssues(result.issues), {
        issues: result.issues
      })
    }
  }
}
