import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Demand details: the date on the employer's demand letter, and the Protector of Emigrants
 * (BE&OE) permission for it
 */
export default class extends BaseSchema {
  protected tableName = 'contracts'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.date('demand_letter_date').nullable()
      table.string('permission_number').nullable()
      table.date('permission_date').nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('demand_letter_date')
      table.dropColumn('permission_number')
      table.dropColumn('permission_date')
    })
  }
}
