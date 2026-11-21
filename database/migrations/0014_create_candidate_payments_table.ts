import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Money ledger per candidate: charges (what they owe), payments received and refunds.
 * Amounts are whole Pakistani rupees.
 */
export default class extends BaseSchema {
  protected tableName = 'candidate_payments'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('uuid').primary().defaultTo(this.raw('gen_random_uuid()'))
      table.uuid('tenant_uuid').references('uuid').inTable('tenants').notNullable()
      table
        .uuid('candidate_uuid')
        .references('uuid')
        .inTable('candidates')
        .onDelete('CASCADE')
        .notNullable()
        .index()
      table.uuid('recorded_by_uuid').references('uuid').inTable('users').nullable()

      // See PAYMENT_KIND and PAYMENT_METHOD
      table.string('kind').notNullable()
      table.integer('amount').notNullable()
      table.string('description').nullable()
      table.string('method').nullable()
      table.string('reference').nullable()
      table.date('paid_on').notNullable()

      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()

      // The payments page lists a company's entries by date
      table.index(['tenant_uuid', 'paid_on'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
