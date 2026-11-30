import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * One-time links sent by email (password reset, email verification). Only a hash of the token
 * is stored, so a database leak can't be used to reset passwords.
 */
export default class extends BaseSchema {
  protected tableName = 'user_tokens'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('uuid').primary().defaultTo(this.raw('gen_random_uuid()'))
      table.uuid('tenant_uuid').references('uuid').inTable('tenants').notNullable()
      table
        .uuid('user_uuid')
        .references('uuid')
        .inTable('users')
        .onDelete('CASCADE')
        .notNullable()
        .index()
      table.string('type').notNullable()
      table.string('token_hash').notNullable().unique()
      table.timestamp('expires_at').notNullable()
      table.timestamp('created_at').notNullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
