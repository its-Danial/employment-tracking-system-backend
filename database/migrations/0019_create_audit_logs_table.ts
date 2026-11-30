import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Who did what, and when. Rows are never edited. The user's name and email are copied in, so an
 * entry still says who it was after the user is deleted.
 */
export default class extends BaseSchema {
  protected tableName = 'audit_logs'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('uuid').primary().defaultTo(this.raw('gen_random_uuid()'))
      table.uuid('tenant_uuid').references('uuid').inTable('tenants').notNullable()
      table.uuid('user_uuid').references('uuid').inTable('users').onDelete('SET NULL').nullable()
      table.string('user_name').nullable()
      table.string('user_email').nullable()
      table.string('action').notNullable()
      table.string('subject_type').nullable()
      table.uuid('subject_uuid').nullable()
      table.string('ip_address').nullable()
      table.string('user_agent').nullable()
      table.timestamp('created_at').notNullable()

      table.index(['tenant_uuid', 'created_at'])
      table.index(['tenant_uuid', 'user_uuid'])
      table.index(['tenant_uuid', 'subject_uuid'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
