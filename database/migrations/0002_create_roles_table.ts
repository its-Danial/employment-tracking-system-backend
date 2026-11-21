import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'roles'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('uuid').primary().defaultTo(this.raw('gen_random_uuid()'))
      table
        .uuid('tenant_uuid')
        .references('uuid')
        .inTable('tenants')
        .onDelete('CASCADE')
        .notNullable()

      table.string('name').notNullable()
      table.string('description').nullable()
      table.jsonb('permissions').notNullable().defaultTo('[]')
      table.boolean('is_system').notNullable().defaultTo(false)

      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()

      // unique constraint for tenant_uuid and name (also serves as the tenant_uuid index)
      table.unique(['tenant_uuid', 'name'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
