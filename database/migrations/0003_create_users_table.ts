import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('uuid').primary().defaultTo(this.raw('gen_random_uuid()'))
      table.uuid('tenant_uuid').references('uuid').inTable('tenants').notNullable()
      // Nullable: a user without a role can log in but has no permissions
      table
        .uuid('role_uuid')
        .references('uuid')
        .inTable('roles')
        .onDelete('SET NULL')
        .nullable()
        .index()

      table.string('full_name').nullable()
      table.string('email', 254).notNullable()
      table.string('password').notNullable()
      table.boolean('is_active').defaultTo(true).notNullable()

      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()

      // unique constraint for tenant_uuid and email
      table.unique(['tenant_uuid', 'email'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
