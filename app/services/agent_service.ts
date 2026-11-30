import { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
import { type Infer } from '@vinejs/vine/types'
import Agent from '#models/agent'
import { AgentAccountService } from '#services/agent_account_service'
import { CANDIDATE_STAGE, DEFAULT_PAYMENT_TERMS_DAYS } from '#shared/candidate'
import { conflictError } from '#utils/errors'
import { canSeeMoney } from '#utils/money_access'
import { type agentValidator, type listAgentsValidator } from '#validators/agent_validator'

type AgentFilters = Omit<Infer<typeof listAgentsValidator>, 'page' | 'perPage'>
type AgentData = Infer<typeof agentValidator>

/**
 * Local agents who bring in candidates. Queries are tenant scoped (see BaseTenantModel).
 */
@inject()
export class AgentService {
  constructor(protected agentAccounts: AgentAccountService) {}

  async paginateAgents(
    { search, sortBy = 'name', sortOrder = 'asc' }: AgentFilters,
    page: number,
    perPage: number
  ) {
    const query = this.agentAccounts
      .withAccount(Agent.query())
      .withCount('candidates')
      .withCount('candidates', (candidates) =>
        candidates.where('stage', CANDIDATE_STAGE.departed).as('departed_count')
      )
    if (sortBy === 'balance' || sortBy === 'overdue') {
      this.agentAccounts.orderByMoney(query, sortBy, sortOrder)
    } else {
      query.orderBy(sortBy, sortOrder)
    }
    query.orderBy('agents.name').orderBy('agents.uuid')

    if (search) {
      query.where((q) =>
        q
          .whereILike('name', `%${search}%`)
          .orWhereILike('contact_phone', `%${search}%`)
          .orWhereILike('contact_email', `%${search}%`)
      )
    }
    return query.paginate(page, perPage)
  }
  /** One agent with the same counts and account totals as the list */
  async findAgent(agentUuid: Agent['uuid']) {
    return this.agentAccounts
      .withAccount(Agent.query())
      .where('agents.uuid', agentUuid)
      .withCount('candidates')
      .withCount('candidates', (candidates) =>
        candidates.where('stage', CANDIDATE_STAGE.departed).as('departed_count')
      )
      .firstOrFail()
  }

  async createAgent({ hireDate, ...data }: AgentData) {
    return Agent.create({
      ...data,
      candidateFee: canSeeMoney() ? (data.candidateFee ?? null) : null,
      paymentTermsDays: data.paymentTermsDays ?? DEFAULT_PAYMENT_TERMS_DAYS,
      hireDate: hireDate ? DateTime.fromJSDate(hireDate) : null,
    })
  }

  /** The agreed fee is money: kept as it is when not sent, or for users who can't see it */
  async updateAgent(
    agentUuid: Agent['uuid'],
    { hireDate, candidateFee, paymentTermsDays, ...data }: AgentData
  ) {
    const agent = await Agent.findOrFail(agentUuid)
    agent.merge({ ...data, hireDate: hireDate ? DateTime.fromJSDate(hireDate) : null })
    if (paymentTermsDays !== undefined) agent.paymentTermsDays = paymentTermsDays
    if (canSeeMoney() && candidateFee !== undefined) agent.candidateFee = candidateFee
    await agent.save()
    return agent
  }

  /** Agents with candidates or money on their account are kept, mark them inactive instead */
  async deleteAgent(agentUuid: Agent['uuid']) {
    const agent = await Agent.query()
      .where('uuid', agentUuid)
      .withCount('candidates')
      .withCount('payments')
      .firstOrFail()
    if (Number(agent.$extras.candidates_count) > 0 || Number(agent.$extras.payments_count) > 0) {
      throw conflictError('E_AGENT_IN_USE')
    }
    await agent.delete()
  }
}
