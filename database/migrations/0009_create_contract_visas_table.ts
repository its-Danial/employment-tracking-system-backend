import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'contract_visas'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('uuid').primary().defaultTo(this.raw('gen_random_uuid()'))
      table.uuid('tenant_uuid').references('uuid').inTable('tenants').notNullable().index()

      table
        .uuid('contract_uuid')
        .references('uuid')
        .inTable('contracts')
        .onDelete('CASCADE')
        .notNullable()
      table.uuid('trade_uuid').references('uuid').inTable('trades').notNullable().index()

      table.string('visa_number').notNullable() // Like 1305083051, 1305170502
      table.integer('total_visas').notNullable()
      table.integer('allocated_visas').defaultTo(0).notNullable()
      table.text('note').nullable()

      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()

      // unique constraint for contract_uuid and visa_number
      table.unique(['contract_uuid', 'visa_number'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
