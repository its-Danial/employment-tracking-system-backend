import { DateTime } from 'luxon'
import type { UUID } from 'node:crypto'
import { HttpContext } from '@adonisjs/core/http'
import logger from '@adonisjs/core/services/logger'
import { type Infer } from '@vinejs/vine/types'
import Agent from '#models/agent'
import AuditLog from '#models/audit_log'
import Candidate from '#models/candidate'
import Company from '#models/company'
import Contract from '#models/contract'
import type Tenant from '#models/tenant'
import Trade from '#models/trade'
import User from '#models/user'
import { AUDIT_SUBJECT, type AuditAction, type AuditSubject, auditSubjectOf } from '#shared/audit'
import { type listAuditLogsValidator } from '#validators/audit_validator'

type ListFilters = Omit<Infer<typeof listAuditLogsValidator>, 'page' | 'perPage'>

interface RecordOptions {
  /** Who did it, defaults to the logged in user */
  user?: User | null
  /** For failed logins: the email that was tried */
  email?: string
  subjectUuid?: UUID | null
  /** For platform actions, which run outside a company. Defaults to the request's company. */
  tenant?: Tenant
  /** Done by the platform owner, who isn't a company user */
  byPlatform?: boolean
}

/**
 * The activity log: who did what, and when. Routes record through the `audit` middleware,
 * sign-ins and platform actions record here directly. The database refuses edits and deletes
 * (migration 0020).
 */
export class AuditService {
  async record(action: AuditAction, options: RecordOptions = {}) {
    const ctx = HttpContext.get()
    const { email, subjectUuid, byPlatform = false } = options
    const tenant = options.tenant ?? ctx?.tenant
    const subjectType = subjectUuid ? auditSubjectOf(action) : null

    try {
      if (!tenant) throw new Error('No company to log against')
      let user = byPlatform ? null : (options.user ?? ctx?.auth.user ?? null)
      if (!user && email) {
        user = await User.query().where('tenant_uuid', tenant.uuid).where('email', email).first()
      }
      // A demo company's login can be shared with prospects, who mustn't see each other's
      // addresses, devices or mistyped emails
      const isPrivate = tenant.isDemo
      await AuditLog.create({
        tenantUuid: tenant.uuid,
        userUuid: user?.uuid ?? null,
        userName: user?.fullName ?? null,
        userEmail: user?.email ?? (isPrivate ? null : (email ?? null)),
        byPlatform,
        action,
        subjectType,
        subjectUuid: subjectType ? subjectUuid : null,
        ipAddress: isPrivate ? null : (ctx?.request.ip() ?? null),
        userAgent: isPrivate ? null : (ctx?.request.header('user-agent')?.slice(0, 255) ?? null),
      })
    } catch (error) {
      // The action itself already happened, so a failed log entry mustn't fail the request
      logger.error({ err: error, action }, 'Could not write the activity log')
    }
  }

  async paginate(filters: ListFilters, page: number, perPage: number) {
    const query = AuditLog.query().orderBy('created_at', 'desc').orderBy('uuid')
    if (filters.userUuid) query.where('user_uuid', filters.userUuid)
    if (filters.subjectUuid) query.where('subject_uuid', filters.subjectUuid)
    if (filters.action) query.where('action', filters.action)
    if (filters.from) query.where('created_at', '>=', DateTime.fromJSDate(filters.from).toSQL()!)
    if (filters.to) {
      query.where('created_at', '<', DateTime.fromJSDate(filters.to).plus({ days: 1 }).toSQL()!)
    }
    const logs = await query.paginate(page, perPage)
    const labels = await this.subjectLabels(logs.all())
    for (const log of logs) {
      if (log.subjectUuid) log.$extras.subjectLabel = labels.get(log.subjectUuid)
    }
    return logs
  }

  /**
   * Current names of the records on this page, by uuid. Records deleted since have none.
   */
  private async subjectLabels(logs: AuditLog[]) {
    const uuidsOf = (type: AuditSubject) => [
      ...new Set(logs.filter((log) => log.subjectType === type).map((log) => log.subjectUuid!)),
    ]
    const load = async <T extends { uuid: UUID }>(
      type: AuditSubject,
      find: (uuids: UUID[]) => Promise<T[]>,
      label: (record: T) => string
    ) => {
      const uuids = uuidsOf(type)
      const records = uuids.length ? await find(uuids) : []
      return records.map((record) => [record.uuid, label(record)] as const)
    }

    const entries = await Promise.all([
      load(
        AUDIT_SUBJECT.candidate,
        // Only the name, so the encrypted columns aren't decrypted for nothing
        (uuids) => Candidate.query().select('uuid', 'name').whereIn('uuid', uuids),
        (candidate) => candidate.name
      ),
      load(
        AUDIT_SUBJECT.contract,
        (uuids) => Contract.query().whereIn('uuid', uuids),
        (contract) => contract.contractNumber
      ),
      load(
        AUDIT_SUBJECT.company,
        (uuids) => Company.query().whereIn('uuid', uuids),
        (company) => company.name
      ),
      load(
        AUDIT_SUBJECT.agent,
        (uuids) => Agent.query().whereIn('uuid', uuids),
        (agent) => agent.name
      ),
      load(
        AUDIT_SUBJECT.trade,
        (uuids) => Trade.query().whereIn('uuid', uuids),
        (trade) => trade.name
      ),
      load(
        AUDIT_SUBJECT.user,
        (uuids) => User.query().whereIn('uuid', uuids),
        (user) => user.fullName ?? user.email
      ),
    ])
    return new Map<UUID, string>(entries.flat())
  }
}
