import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'contracts'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('uuid').primary().defaultTo(this.raw('gen_random_uuid()'))
      table.uuid('tenant_uuid').references('uuid').inTable('tenants').notNullable()

      table.uuid('company_uuid').references('uuid').inTable('companies').notNullable().index()

      table.string('contract_number').notNullable()
      table.string('title').notNullable()
      table.string('status').notNullable()
      table.date('start_date').nullable()
      table.date('end_date').nullable()
      table.text('note').nullable()

      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()

      // unique constraint for tenant_uuid and contract_number
      table.unique(['tenant_uuid', 'contract_number'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
