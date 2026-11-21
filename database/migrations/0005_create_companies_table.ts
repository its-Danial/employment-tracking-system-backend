import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'companies'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('uuid').primary().defaultTo(this.raw('gen_random_uuid()'))
      table.uuid('tenant_uuid').references('uuid').inTable('tenants').notNullable()

      table.string('name').notNullable()
      table.string('arabic_name').nullable()
      table.string('company_website').nullable()
      table.text('contact_info').nullable()
      table.string('country').notNullable()

      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()

      // unique constraint for tenant_uuid and name
      table.unique(['tenant_uuid', 'name'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
