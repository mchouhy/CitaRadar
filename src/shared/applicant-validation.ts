import type {
  ApplicantInput,
  DocumentType,
  ValidationIssue,
  ValidationResult
} from './types'

export const DOCUMENT_NUMBER_MAX_LENGTH: Record<DocumentType, number> = {
  DNI: 9,
  PASSPORT: 14
}

const NAME_PATTERN = /^[\p{L}\p{M}\s.'-]+$/u
const DOCUMENT_NUMBER_PATTERN = /^[A-Za-z0-9]+$/
const NATIONALITY_CODE_PATTERN = /^\d+$/

export function validateApplicantInput(
  input: Partial<ApplicantInput>
): ValidationResult {
  const issues: ValidationIssue[] = []
  const fullName = (input.fullName ?? '').trim()
  const documentType = input.documentType
  const documentNumber = (input.documentNumber ?? '').trim()
  const birthYear = input.birthYear
  const nationalityCode = (input.nationalityCode ?? '').trim()
  const nationalityLabel = (input.nationalityLabel ?? '').trim()

  if (fullName.length === 0) {
    issues.push({ field: 'fullName', message: 'El nombre y apellidos es obligatorio.' })
  } else if (fullName.length > 50) {
    issues.push({ field: 'fullName', message: 'El nombre no puede superar los 50 caracteres.' })
  } else if (/\d/.test(fullName)) {
    issues.push({ field: 'fullName', message: 'El nombre no puede contener números.' })
  } else if (!NAME_PATTERN.test(fullName)) {
    issues.push({
      field: 'fullName',
      message: 'El nombre contiene caracteres no admitidos por el portal.'
    })
  }

  if (documentType !== 'DNI' && documentType !== 'PASSPORT') {
    issues.push({ field: 'documentType', message: 'Selecciona un tipo de documento.' })
  }

  if (documentNumber.length === 0) {
    issues.push({ field: 'documentNumber', message: 'El número de documento es obligatorio.' })
  } else if (!DOCUMENT_NUMBER_PATTERN.test(documentNumber)) {
    issues.push({
      field: 'documentNumber',
      message: 'El número de documento sólo puede contener letras y números.'
    })
  } else if (
    documentType === 'DNI' ||
    documentType === 'PASSPORT'
  ) {
    const max = DOCUMENT_NUMBER_MAX_LENGTH[documentType]
    if (documentNumber.length > max) {
      issues.push({
        field: 'documentNumber',
        message: `El número de documento no puede superar los ${max} caracteres.`
      })
    }
  }

  const currentYear = new Date().getFullYear()
  if (typeof birthYear !== 'number' || !Number.isInteger(birthYear)) {
    issues.push({ field: 'birthYear', message: 'El año de nacimiento es obligatorio.' })
  } else if (birthYear < 1900 || birthYear > currentYear) {
    issues.push({
      field: 'birthYear',
      message: `El año de nacimiento debe estar entre 1900 y ${currentYear}.`
    })
  }

  if (nationalityCode.length === 0 || nationalityCode === '0') {
    issues.push({ field: 'nationalityCode', message: 'Selecciona el país de nacionalidad.' })
  } else if (!NATIONALITY_CODE_PATTERN.test(nationalityCode)) {
    issues.push({ field: 'nationalityCode', message: 'El país seleccionado no es válido.' })
  }

  if (nationalityLabel.length === 0) {
    issues.push({ field: 'nationalityLabel', message: 'Selecciona el país de nacionalidad.' })
  }

  return { valid: issues.length === 0, issues }
}

export function formatValidationIssues(issues: ValidationIssue[]): string {
  return issues.map((issue) => issue.message).join(' ')
}
