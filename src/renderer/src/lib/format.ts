import type { DocumentType } from '@shared/types'

const dateTimeFormatter = new Intl.DateTimeFormat('es-ES', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit'
})

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return dateTimeFormatter.format(date)
}

export function formatRelative(value: string | null | undefined): string {
  if (!value) return 'Sin comprobaciones'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Sin comprobaciones'

  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000)
  const abs = Math.abs(diffSeconds)
  const formatter = new Intl.RelativeTimeFormat('es-ES', { numeric: 'auto' })

  if (abs < 60) return formatter.format(diffSeconds, 'second')
  if (abs < 3600) return formatter.format(Math.round(diffSeconds / 60), 'minute')
  if (abs < 86400) return formatter.format(Math.round(diffSeconds / 3600), 'hour')
  return formatter.format(Math.round(diffSeconds / 86400), 'day')
}

export function formatInterval(seconds: number): string {
  if (seconds < 60) return `${seconds} s`
  if (seconds % 3600 === 0) return `${seconds / 3600} h`
  if (seconds % 60 === 0) return `${seconds / 60} min`
  return `${Math.round(seconds / 60)} min`
}

export function secondsToMinutes(seconds: number): number {
  return Math.max(1, Math.round(seconds / 60))
}

export function minutesToSeconds(minutes: number): number {
  return Math.max(60, Math.round(minutes * 60))
}

export function documentTypeLabel(type: DocumentType): string {
  return type === 'DNI' ? 'D.N.I.' : 'Pasaporte'
}

export function maskDocument(value: string): string {
  if (value.length <= 4) return '••••'
  return `${'•'.repeat(Math.min(value.length - 4, 6))}${value.slice(-4)}`
}

export function maskName(value: string): string {
  const parts = value.trim().split(/\s+/)
  if (parts.length <= 1) return value
  return `${parts[0]} ${parts
    .slice(1)
    .map((part) => `${part.charAt(0).toUpperCase()}.`)
    .join(' ')}`
}
