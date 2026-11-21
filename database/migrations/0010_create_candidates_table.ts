import { BaseSchema } from '@adonisjs/lucid/schema'
import { CANDIDATE_MEDICAL_STATUS, CANDIDATE_STAGE, CANDIDATE_VISA_STATUS } from '#shared/candidate'

export default class extends BaseSchema {
  protected tableName = 'candidates'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('uuid').primary().defaultTo(this.raw('gen_random_uuid()'))
      table.uuid('tenant_uuid').references('uuid').inTable('tenants').notNullable()
      // Optional foreign keys
      table
        .uuid('agent_uuid')
        .references('uuid')
        .inTable('agents')
        .onDelete('SET NULL')
        .nullable()
        .index()
      table
        .uuid('contract_visa_uuid')
        .references('uuid')
        .inTable('contract_visas')
        .onDelete('SET NULL')
        .nullable()
        .index()

      // Personal information
      table.string('name').notNullable()
      table.string('father_name').notNullable()
      table.date('date_of_birth').notNullable()
      // Encrypted (see app/utils/sensitive_data.ts). The *_hash columns are keyed hashes for
      // exact-match search and uniqueness, they can't be turned back into the number.
      table.text('passport_number').notNullable()
      table.string('passport_number_hash').notNullable()
      table.text('cnic_number').notNullable()
      table.string('cnic_number_hash').notNullable()
      table.text('phone_number').nullable()

      // Where the candidate is in the process, see CANDIDATE_STAGE
      table.string('stage').notNullable().defaultTo(CANDIDATE_STAGE.registered)

      // Medical
      table.string('medical_status').notNullable().defaultTo(CANDIDATE_MEDICAL_STATUS.pending)
      table.date('medical_date').nullable()

      // E-Number (issued when `e_number` is set)
      table.string('e_number').nullable()
      table.date('e_number_application_date').nullable()

      // Dropbox (submitted when the date is set)
      table.date('dropbox_submission_date').nullable()

      // Visa
      table.string('visa_status').notNullable().defaultTo(CANDIDATE_VISA_STATUS.pending)
      table.date('visa_issued_date').nullable()

      // Protector of Emigrants (emigration clearance stamp)
      table.date('protector_date').nullable()
      table.string('protector_registration_number').nullable()
      table.string('insurance_policy_number').nullable()

      // Flight
      table.date('flight_date').nullable()
      table.string('flight_number').nullable()

      // File delivery
      table.date('file_delivered_date').nullable()

      table.text('notes').nullable()

      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()

      // unique constraints (also serve as the tenant_uuid index)
      table.unique(['tenant_uuid', 'passport_number_hash'])
      table.unique(['tenant_uuid', 'cnic_number_hash'])
      // dashboards count candidates per stage
      table.index(['tenant_uuid', 'stage'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
