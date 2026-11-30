import { BaseSchema } from '@adonisjs/lucid/schema'

/** Nullable because existing candidates don't have it yet */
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
