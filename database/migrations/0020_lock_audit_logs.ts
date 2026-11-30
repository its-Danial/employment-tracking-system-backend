import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Makes the activity log append-only in the database itself, so even a bug or an injected
 * query in the app can't rewrite history. The only changes allowed:
 * - `user_uuid` cleared when that user is deleted (the name and email stay)
 * - deleting a company's entries while that company is deleted, which sets
 *   `ets.deleting_tenant` for its transaction (see PlatformTenantService)
 *
 * Also adds `by_platform`, for actions taken by the platform owner rather than a company user.
 */
export default class extends BaseSchema {
  protected tableName = 'audit_logs'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.boolean('by_platform').notNullable().defaultTo(false)
    })

    this.schema.raw(`
      CREATE FUNCTION audit_logs_append_only() RETURNS trigger AS $$
      BEGIN
        IF TG_OP = 'UPDATE'
          AND NEW.user_uuid IS NULL
          AND (to_jsonb(NEW) - 'user_uuid') = (to_jsonb(OLD) - 'user_uuid') THEN
          RETURN NEW;
        END IF;
        IF TG_OP = 'DELETE'
          AND current_setting('ets.deleting_tenant', true) = OLD.tenant_uuid::text THEN
          RETURN OLD;
        END IF;
        RAISE EXCEPTION 'The activity log can''t be changed or deleted';
      END;
      $$ LANGUAGE plpgsql;

      CREATE TRIGGER audit_logs_append_only
        BEFORE UPDATE OR DELETE ON audit_logs
        FOR EACH ROW EXECUTE FUNCTION audit_logs_append_only();

      CREATE FUNCTION audit_logs_no_truncate() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'The activity log can''t be emptied';
      END;
      $$ LANGUAGE plpgsql;

      CREATE TRIGGER audit_logs_no_truncate
        BEFORE TRUNCATE ON audit_logs
        FOR EACH STATEMENT EXECUTE FUNCTION audit_logs_no_truncate();
    `)
  }

  async down() {
    this.schema.raw(`
      DROP TRIGGER audit_logs_no_truncate ON audit_logs;
      DROP TRIGGER audit_logs_append_only ON audit_logs;
      DROP FUNCTION audit_logs_no_truncate();
      DROP FUNCTION audit_logs_append_only();
    `)
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('by_platform')
    })
  }
}
