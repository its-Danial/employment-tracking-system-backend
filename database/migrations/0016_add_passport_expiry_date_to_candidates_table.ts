import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Passport expiry, for the expiry warnings. Nullable because existing candidates don't have it
 * yet, the form asks for it from now on.
 */
export default class extends BaseSchema {
  protected tableName = 'candidates'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.date('passport_expiry_date').nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('passport_expiry_date')
    })
  }
}
