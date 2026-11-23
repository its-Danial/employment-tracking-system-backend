import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Demo companies hold sample data, which the platform page can wipe and load again.
 * Real companies never can.
 */
export default class extends BaseSchema {
  protected tableName = 'tenants'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.boolean('is_demo').notNullable().defaultTo(false)
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('is_demo')
    })
  }
}
