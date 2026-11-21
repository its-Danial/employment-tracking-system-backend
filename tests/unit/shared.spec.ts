import { readFile, readdir } from 'node:fs/promises'
import { test } from '@japa/runner'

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
