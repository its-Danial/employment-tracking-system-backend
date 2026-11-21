import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'candidate_documents'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('uuid').primary().defaultTo(this.raw('gen_random_uuid()'))
      table.uuid('tenant_uuid').references('uuid').inTable('tenants').notNullable().index()
      table
        .uuid('candidate_uuid')
        .references('uuid')
        .inTable('candidates')
        .onDelete('CASCADE')
        .notNullable()
        .index()
      table.uuid('uploaded_by_uuid').references('uuid').inTable('users').nullable()

      // See DOCUMENT_TYPE: passport, cnic, photo, medical_report...
      table.string('type').notNullable()
      // Location of the file on the storage disk (Drive), never sent to the browser
      table.string('file_key').notNullable().unique()
      table.string('original_name').notNullable()
      table.string('mime_type').notNullable()
      table.integer('size_bytes').notNullable()

      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
