import { DateTime } from 'luxon'
import { type Infer } from '@vinejs/vine/types'
import Agent from '#models/agent'
import { CANDIDATE_STAGE } from '#shared/candidate'
import { conflictError } from '#utils/errors'
import { type agentValidator, type listAgentsValidator } from '#validators/agent_validator'

type AgentFilters = Omit<Infer<typeof listAgentsValidator>, 'page' | 'perPage'>
type AgentData = Infer<typeof agentValidator>

/**
 * Local agents who bring in candidates. Queries are tenant scoped (see BaseTenantModel).
 */
export class AgentService {
  async paginateAgents(
    { search, sortBy = 'name', sortOrder = 'asc' }: AgentFilters,
    page: number,
    perPage: number
  ) {
    const query = Agent.query()
      .withCount('candidates')
      .withCount('candidates', (candidates) =>
        candidates.where('stage', CANDIDATE_STAGE.departed).as('departed_count')
      )
      .orderBy(sortBy, sortOrder)
      .orderBy('uuid')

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
  async createAgent({ hireDate, ...data }: AgentData) {
    return Agent.create({ ...data, hireDate: hireDate ? DateTime.fromJSDate(hireDate) : null })
  }

  async updateAgent(agentUuid: Agent['uuid'], { hireDate, ...data }: AgentData) {
    const agent = await Agent.findOrFail(agentUuid)
    agent.merge({ ...data, hireDate: hireDate ? DateTime.fromJSDate(hireDate) : null })
    await agent.save()
    return agent
  }

  /** Agents with candidates are kept for the history, mark them inactive instead */
  async deleteAgent(agentUuid: Agent['uuid']) {
    const agent = await Agent.query().where('uuid', agentUuid).withCount('candidates').firstOrFail()
    if (Number(agent.$extras.candidates_count) > 0) throw conflictError('E_AGENT_IN_USE')
    await agent.delete()
  }
}
