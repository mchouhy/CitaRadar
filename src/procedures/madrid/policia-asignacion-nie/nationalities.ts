import type { Page } from 'playwright'
import type { NationalityOption } from '@shared/types'
import { MADRID_NIE_SELECTORS as SEL } from './selectors'

export async function scrapeNationalities(page: Page): Promise<NationalityOption[]> {
  const options = await page.locator(`${SEL.nationalitySelect} option`).evaluateAll(
    (elements) =>
      elements.map((element) => {
        const option = element as HTMLOptionElement
        return { code: option.value.trim(), label: (option.textContent ?? '').trim() }
      })
  )

  return options.filter(
    (option) => option.code !== '' && option.code !== '0' && option.label !== ''
  )
}
