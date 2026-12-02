import type { Page } from 'playwright'

export async function findUnknownRequiredFields(
  page: Page,
  knownIdentifiers: Iterable<string>
): Promise<string[]> {
  const known = Array.from(knownIdentifiers)
  return page.locator('input, select, textarea').evaluateAll((elements, knownList) => {
    const knownSet = new Set(knownList as string[])
    const unknown: string[] = []

    for (const element of elements) {
      const field = element as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      const type = (field.getAttribute('type') ?? '').toLowerCase()
      if (type === 'hidden' || type === 'radio' || type === 'checkbox') continue
      if (field.disabled) continue

      const required =
        field.hasAttribute('required') || field.getAttribute('aria-required') === 'true'
      if (!required) continue

      const rect = field.getBoundingClientRect()
      if (rect.width === 0 && rect.height === 0) continue

      const value = (field.value ?? '').trim()
      const isEmpty = value === '' || (field.tagName === 'SELECT' && value === '0')
      if (!isEmpty) continue

      const identifier =
        field.id || field.getAttribute('name') || field.tagName.toLowerCase()
      if (!knownSet.has(identifier)) {
        unknown.push(identifier)
      }
    }

    return unknown
  }, known)
}
