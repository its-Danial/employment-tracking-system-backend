import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Role descriptions are generated from the permissions when sent (app/utils/role_description.ts),
 * so nothing reads the stored column.
 */
export default class extends BaseSchema {
  protected tableName = 'roles'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('description')
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('description').nullable()
    })
  }
}
