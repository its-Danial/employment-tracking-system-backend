import { BaseSchema } from '@adonisjs/lucid/schema'

/** Tables other rows point at, each gets a unique (tenant_uuid, uuid) for the keys below */
const PARENTS = [
  'roles',
  'users',
  'companies',
  'agents',
  'trades',
  'contracts',
  'contract_visas',
  'candidates',
]

/**
 * [table, column, parent, on delete]. `SET NULL (column)` clears only the reference and keeps
 * the row's tenant_uuid, a plain SET NULL would clear both.
 */
const REFERENCES: [string, string, string, string][] = [
  ['users', 'role_uuid', 'roles', 'SET NULL (role_uuid)'],
  ['contracts', 'company_uuid', 'companies', 'NO ACTION'],
  ['contract_visas', 'contract_uuid', 'contracts', 'CASCADE'],
  ['contract_visas', 'trade_uuid', 'trades', 'NO ACTION'],
  ['candidates', 'agent_uuid', 'agents', 'SET NULL (agent_uuid)'],
  ['candidates', 'contract_visa_uuid', 'contract_visas', 'SET NULL (contract_visa_uuid)'],
  ['candidate_activities', 'candidate_uuid', 'candidates', 'CASCADE'],
  ['candidate_activities', 'performed_by_uuid', 'users', 'NO ACTION'],
  ['candidate_documents', 'candidate_uuid', 'candidates', 'CASCADE'],
  ['candidate_documents', 'uploaded_by_uuid', 'users', 'NO ACTION'],
  ['candidate_payments', 'candidate_uuid', 'candidates', 'CASCADE'],
  ['candidate_payments', 'agent_uuid', 'agents', 'NO ACTION'],
  ['candidate_payments', 'recorded_by_uuid', 'users', 'NO ACTION'],
  ['user_tokens', 'user_uuid', 'users', 'CASCADE'],
  ['audit_logs', 'user_uuid', 'users', 'SET NULL (user_uuid)'],
]

/** What the uuid-only keys did before, for rolling back */
const plainOnDelete = (onDelete: string) => onDelete.replace(/ \(.*\)$/, '')

/**
 * Every reference to another record now includes the company, so the database itself refuses a
 * row that points at another company's record. Until now only the validators prevented that.
 */
export default class extends BaseSchema {
  async up() {
    for (const parent of PARENTS) {
      this.schema.raw(
        `ALTER TABLE ${parent} ADD CONSTRAINT ${parent}_tenant_uuid_uuid_unique UNIQUE (tenant_uuid, uuid)`
      )
    }
    for (const [table, column, parent, onDelete] of REFERENCES) {
      this.schema.raw(`ALTER TABLE ${table} DROP CONSTRAINT ${table}_${column}_foreign`)
      this.schema.raw(
        `ALTER TABLE ${table} ADD CONSTRAINT ${table}_${column}_foreign
         FOREIGN KEY (tenant_uuid, ${column}) REFERENCES ${parent} (tenant_uuid, uuid)
         ON DELETE ${onDelete}`
      )
    }
  }

  async down() {
    for (const [table, column, parent, onDelete] of REFERENCES) {
      this.schema.raw(`ALTER TABLE ${table} DROP CONSTRAINT ${table}_${column}_foreign`)
      this.schema.raw(
        `ALTER TABLE ${table} ADD CONSTRAINT ${table}_${column}_foreign
         FOREIGN KEY (${column}) REFERENCES ${parent} (uuid) ON DELETE ${plainOnDelete(onDelete)}`
      )
    }
    for (const parent of PARENTS) {
      this.schema.raw(`ALTER TABLE ${parent} DROP CONSTRAINT ${parent}_tenant_uuid_uuid_unique`)
    }
  }
}
