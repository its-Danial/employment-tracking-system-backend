import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Downloading a candidate's scans used to come with seeing candidates. It's now its own
 * permission, given to every existing role that can already upload them (Manager, Data Entry
 * and custom roles with `candidates.update`), so only read-only roles lose it.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.raw(`
      UPDATE roles SET permissions = permissions || '["documents.download"]'::jsonb
      WHERE permissions @> '["candidates.update"]'::jsonb
        AND NOT permissions @> '["documents.download"]'::jsonb
    `)
  }

  async down() {
    this.schema.raw(`UPDATE roles SET permissions = permissions - 'documents.download'`)
  }
}
