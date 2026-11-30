import { readFile, readdir } from 'node:fs/promises'
import { test } from '@japa/runner'
import { addMonths, expiryWarnings } from '#shared/candidate'

/**
 * shared/ is copied into the frontend, so it can only import its own files
 */
test('shared/ files only import from shared/', async ({ assert }) => {
  const folder = new URL('../../shared/', import.meta.url)
  const entries = await readdir(folder)
  const files = entries.filter((file) => file.endsWith('.ts'))

  for (const file of files) {
    const source = await readFile(new URL(file, folder), 'utf8')
    const imports = [...source.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((match) => match[1])
    for (const path of imports) {
      assert.match(path, /^\.\/[\w-]+\.js$/, `${file} imports "${path}"`)
    }
  }
})

test('six months from the end of a month lands on the last day of the shorter month', ({
  assert,
}) => {
  assert.equal(addMonths('2026-08-31', 6), '2027-02-28')
  assert.equal(addMonths('2027-08-31', 6), '2028-02-29')
  assert.equal(addMonths('2026-11-23', 6), '2027-05-23')
})

test('expiry warnings start six months before the passport expires', ({ assert }) => {
  const today = '2026-11-23'
  const warnings = (candidate: Partial<Parameters<typeof expiryWarnings>[0]>) =>
    expiryWarnings(
      {
        stage: 'medical',
        passportExpiryDate: null,
        medicalStatus: 'pending',
        medicalDate: null,
        ...candidate,
      },
      today
    ).map((warning) => warning.type)

  assert.deepEqual(warnings({ passportExpiryDate: '2027-05-23' }), [])
  assert.deepEqual(warnings({ passportExpiryDate: '2027-05-22' }), ['passport_expiring'])
  assert.deepEqual(warnings({ passportExpiryDate: '2026-11-23' }), ['passport_expiring'])
  assert.deepEqual(warnings({ passportExpiryDate: '2026-11-22' }), ['passport_expired'])

  // Off until the 90 days are confirmed (DOCUMENT_VALIDITY.medicalWarnings). When it's turned
  // on, test the 14 day cut-off here: a medical taken 2026-09-07 is the first to warn.
  assert.deepEqual(warnings({ medicalStatus: 'fit', medicalDate: '2026-01-01' }), [])
  assert.deepEqual(warnings({ stage: 'departed', passportExpiryDate: '2020-01-01' }), [])
})
