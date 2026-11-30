import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Agent accounts: the company bills the agent for the candidates they bring and the agent pays
 * in instalments. A ledger row with `agent_uuid` is on that agent's account, without it on the
 * candidate's. Agent payments and refunds aren't tied to one candidate.
 *
 * Existing money stays where it is: only candidates with an agent and no ledger entries yet are
 * switched to being billed to their agent.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('agents', (table) => {
      table.dropColumn('commission_rate')
      table.renameColumn('fee', 'candidate_fee')
      table.integer('payment_terms_days').notNullable().defaultTo(30)
    })
    // Whole rupees like the ledger
    this.schema.raw(
      'ALTER TABLE agents ALTER COLUMN candidate_fee TYPE integer USING round(candidate_fee)'
    )

    this.schema.alterTable('candidates', (table) => {
      // See BILLED_TO
      table.string('billed_to').notNullable().defaultTo('candidate')
    })
    this.defer(async (db) => {
      await db
        .from('candidates')
        .whereNotNull('agent_uuid')
        .whereNotExists((q) =>
          q
            .from('candidate_payments')
            .whereColumn('candidate_payments.candidate_uuid', 'candidates.uuid')
        )
        .update({ billed_to: 'agent' })
    })

    this.schema.alterTable('candidate_payments', (table) => {
      table.uuid('candidate_uuid').nullable().alter()
      table.uuid('agent_uuid').references('uuid').inTable('agents').nullable()
      // Charges on an agent's account fall due on this day
      table.date('due_on').nullable()
      table.index(['agent_uuid', 'paid_on'])
    })
    this.schema.raw(`
      ALTER TABLE candidate_payments ADD CONSTRAINT candidate_payments_owner_check
        CHECK (candidate_uuid IS NOT NULL OR agent_uuid IS NOT NULL);
      ALTER TABLE candidate_payments ADD CONSTRAINT candidate_payments_due_on_check
        CHECK (due_on IS NULL OR (kind = 'charge' AND agent_uuid IS NOT NULL));
    `)
  }

  async down() {
    this.schema.raw(`
      ALTER TABLE candidate_payments DROP CONSTRAINT candidate_payments_due_on_check;
      ALTER TABLE candidate_payments DROP CONSTRAINT candidate_payments_owner_check;
    `)
    // Agent charges would otherwise land on the candidates' own ledgers
    this.defer(async (db) => {
      await db.from('candidate_payments').whereNotNull('agent_uuid').delete()
    })
    this.schema.alterTable('candidate_payments', (table) => {
      table.dropIndex(['agent_uuid', 'paid_on'])
      table.dropColumn('due_on')
      table.dropColumn('agent_uuid')
      table.uuid('candidate_uuid').notNullable().alter()
    })
    this.schema.alterTable('candidates', (table) => {
      table.dropColumn('billed_to')
    })
    this.schema.alterTable('agents', (table) => {
      table.dropColumn('payment_terms_days')
      table.renameColumn('candidate_fee', 'fee')
      table.decimal('commission_rate', 5, 4).nullable()
    })
    this.schema.raw('ALTER TABLE agents ALTER COLUMN fee TYPE decimal(10, 2)')
  }
}
