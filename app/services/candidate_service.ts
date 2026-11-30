import { type Infer } from '@vinejs/vine/types'
import Agent from '#models/agent'
import Candidate from '#models/candidate'
import Company from '#models/company'
import Trade from '#models/trade'
import { CANDIDATE_MEDICAL_STATUS, CANDIDATE_VISA_STATUS } from '#shared/candidate'
import type { CandidateFilterOptions } from '#shared/entities'
import { lookupHash } from '#utils/sensitive_data'
import { type listCandidatesValidator } from '#validators/candidate_validator'

type CandidateFilters = Omit<Infer<typeof listCandidatesValidator>, 'page' | 'perPage'>

/**
 * All queries are scoped to the current tenant automatically (see BaseTenantModel)
 */
export class CandidateService {
  /**
   * One page of matching candidates, for lists. Most recently changed first by default.
   */
  async paginateCandidates(filters: CandidateFilters, page: number, perPage: number) {
    return this.buildListQuery(filters).paginate(page, perPage)
  }

  /**
   * Everything the candidate list can be filtered by, inactive agents included (their
   * candidates are still in the list)
   */
  async getFilterOptions(): Promise<CandidateFilterOptions> {
    const [agents, companies, trades] = await Promise.all([
      Agent.query().orderBy('name'),
      Company.query().orderBy('name'),
      Trade.query().orderBy('name'),
    ])
    const pick = ({ uuid, name }: { uuid: Agent['uuid']; name: string }) => ({ uuid, name })
    return { agents: agents.map(pick), companies: companies.map(pick), trades: trades.map(pick) }
  }

  /**
   * One candidate with placement, history (newest first) and documents
   */
  async getCandidateByUuid(candidateUuid: Candidate['uuid']) {
    return Candidate.query()
      .where('uuid', candidateUuid)
      .apply((scopes) => scopes.withPlacement())
      .preload('activities', (activities) =>
        activities.orderBy('created_at', 'desc').preload('performedBy')
      )
      .preload('documents', (documents) => documents.orderBy('created_at', 'desc'))
      .firstOrFail()
  }

  private buildListQuery({
    search,
    stage,
    agentUuid,
    companyUuid,
    tradeUuid,
    needsAttention,
    expiring,
    sortBy = 'updatedAt',
    sortOrder = 'desc',
  }: CandidateFilters) {
    // uuid breaks ties so rows don't jump between pages
    const query = Candidate.query()
      .apply((scopes) => scopes.withPlacement())
      .orderBy(sortBy, sortOrder)
      .orderBy('uuid')

    if (stage) query.where('stage', stage)
    if (agentUuid) query.where('agent_uuid', agentUuid)
    if (tradeUuid) query.whereHas('contractVisa', (visa) => visa.where('trade_uuid', tradeUuid))
    if (needsAttention) {
      query.where((q) =>
        q
          .where('medical_status', CANDIDATE_MEDICAL_STATUS.unfit)
          .orWhere('visa_status', CANDIDATE_VISA_STATUS.rejected)
      )
    }
    if (expiring) query.apply((scopes) => scopes.withExpiryWarnings())
    if (companyUuid) {
      query.whereHas('contractVisa', (visa) =>
        visa.whereHas('contract', (contract) => contract.where('company_uuid', companyUuid))
      )
    }
    // Grouped in a sub-where so the OR can't escape the automatic tenant condition
    if (search) {
      query.where((q) =>
        q
          .whereILike('name', `%${search}%`)
          .orWhereILike('father_name', `%${search}%`)
          // Passport and CNIC are encrypted, so they match on the whole number only
          .orWhere('passport_number_hash', lookupHash(search))
          .orWhere('cnic_number_hash', lookupHash(search))
      )
    }
    return query
  }
}
