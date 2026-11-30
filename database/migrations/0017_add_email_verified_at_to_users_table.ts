import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Defaults to now, so existing users and users added by an admin count as verified. Only self
 * sign-up stores null.
 */
export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.timestamp('email_verified_at').nullable().defaultTo(this.now())
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('email_verified_at')
    })
  }
}
