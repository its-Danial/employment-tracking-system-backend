import { BaseSchema } from '@adonisjs/lucid/schema'
import { TENANT_DEFAULT_COLOR } from '#constants/tenant/color'

export default class extends BaseSchema {
  protected tableName = 'tenants'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('uuid').primary().defaultTo(this.raw('gen_random_uuid()'))

      table.string('name').notNullable().unique()
      table.string('subdomain').notNullable().unique()
      table.string('company_website').nullable()
      table.string('contact_email').notNullable()
      table.string('contact_phone').nullable()
      table.string('address').nullable()
      table.boolean('is_active').defaultTo(true).notNullable()
      table.string('color').defaultTo(TENANT_DEFAULT_COLOR).nullable()
      table.string('logo_url').nullable()
      table.string('tagline').nullable()
      table.text('description').nullable()

      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
