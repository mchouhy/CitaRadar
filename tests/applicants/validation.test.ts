import { describe, expect, it } from 'vitest'
import { validateApplicantInput } from '@shared/applicant-validation'
import type { ApplicantInput } from '@shared/types'

const valid: ApplicantInput = {
  fullName: 'María José Núñez',
  documentType: 'DNI',
  documentNumber: '12345678Z',
  birthYear: 1988,
  nationalityCode: '1',
  nationalityLabel: 'ARGENTINA'
}

describe('validación de solicitantes', () => {
  it('acepta un perfil válido', () => {
    expect(validateApplicantInput(valid)).toEqual({ valid: true, issues: [] })
  })

  it('rechaza nombres con números', () => {
    const result = validateApplicantInput({ ...valid, fullName: 'Ana 2' })
    expect(result.valid).toBe(false)
    expect(result.issues.some((issue) => issue.field === 'fullName')).toBe(true)
  })

  it('rechaza un D.N.I. de más de 9 caracteres', () => {
    const result = validateApplicantInput({ ...valid, documentNumber: '1234567890' })
    expect(result.valid).toBe(false)
    expect(result.issues.some((issue) => issue.field === 'documentNumber')).toBe(true)
  })

  it('acepta un pasaporte de hasta 14 caracteres', () => {
    const result = validateApplicantInput({
      ...valid,
      documentType: 'PASSPORT',
      documentNumber: 'AB123456789012'
    })
    expect(result.valid).toBe(true)
  })

  it('rechaza años fuera de rango o en el futuro', () => {
    expect(validateApplicantInput({ ...valid, birthYear: 1899 }).valid).toBe(false)
    expect(
      validateApplicantInput({ ...valid, birthYear: new Date().getFullYear() + 1 }).valid
    ).toBe(false)
    expect(
      validateApplicantInput({ ...valid, birthYear: new Date().getFullYear() }).valid
    ).toBe(true)
  })

  it('exige nacionalidad distinta del placeholder', () => {
    const result = validateApplicantInput({ ...valid, nationalityCode: '0' })
    expect(result.valid).toBe(false)
  })
})
