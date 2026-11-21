import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'candidate_activities'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('uuid').primary().defaultTo(this.raw('gen_random_uuid()'))
      table.uuid('tenant_uuid').references('uuid').inTable('tenants').notNullable().index()

      table
        .uuid('candidate_uuid')
        .references('uuid')
        .inTable('candidates')
        .onDelete('CASCADE')
        .notNullable()
      table.uuid('performed_by_uuid').references('uuid').inTable('users').notNullable().index()

      table.string('activity_type').notNullable()
      table.text('description').nullable()
      table.text('old_value').nullable()
      table.text('new_value').nullable()

      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()

      // candidate timeline is always read newest first
      table.index(['candidate_uuid', 'created_at'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
