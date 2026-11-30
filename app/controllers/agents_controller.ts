import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import type Agent from '#models/agent'
import { AgentAccountService, accountSummaryOf } from '#services/agent_account_service'
import { AgentService } from '#services/agent_service'
import type { SuccessResponse } from '#shared/api'
import type { AgentAccount } from '#shared/entities'
import { AgentTransformer } from '#transformers/directory_transformer'
import PaymentTransformer from '#transformers/payment_transformer'
import { canSeeMoney } from '#utils/money_access'
import {
  agentParamsValidator,
  agentValidator,
  listAgentsValidator,
} from '#validators/agent_validator'
import {
  agentPaymentParamsValidator,
  createAgentPaymentValidator,
} from '#validators/payment_validator'

@inject()
export default class AgentsController {
  constructor(
    protected agentService: AgentService,
    protected agentAccounts: AgentAccountService
  ) {}

  async index({ request, serialize }: HttpContext) {
    const { page = 1, perPage = 20, ...filters } = await request.validateUsing(listAgentsValidator)
    if ((filters.sortBy === 'balance' || filters.sortBy === 'overdue') && !canSeeMoney()) {
      filters.sortBy = 'name'
    }
    const agents = await this.agentService.paginateAgents(filters, page, perPage)
    return serialize(AgentTransformer.paginate(agents.all(), agents.getMeta()))
  }

  async store({ request, response, serialize }: HttpContext) {
    const agent = await this.agentService.createAgent(await request.validateUsing(agentValidator))
    response.status(201)
    return serialize(AgentTransformer.transform(await this.agentService.findAgent(agent.uuid)))
  }

  async update({ request, serialize }: HttpContext) {
    const { params } = await request.validateUsing(agentParamsValidator)
    const data = await request.validateUsing(agentValidator)
    await this.agentService.updateAgent(params.uuid, data)
    return serialize(AgentTransformer.transform(await this.agentService.findAgent(params.uuid)))
  }

  async destroy({ request, response }: HttpContext) {
    const { params } = await request.validateUsing(agentParamsValidator)
    await this.agentService.deleteAgent(params.uuid)
    return response.noContent()
  }

  /** The agent's statement: totals, aging, every entry and their candidates' charges */
  async account({ request }: HttpContext) {
    const { params } = await request.validateUsing(agentParamsValidator)
    return this.statement(params.uuid)
  }

  async recordPayment({ request, response }: HttpContext) {
    const { params } = await request.validateUsing(agentParamsValidator)
    await this.agentAccounts.record(
      params.uuid,
      await request.validateUsing(createAgentPaymentValidator)
    )
    response.status(201)
    return this.statement(params.uuid)
  }

  async deletePayment({ request }: HttpContext) {
    const { params } = await request.validateUsing(agentPaymentParamsValidator)
    await this.agentAccounts.delete(params.uuid, params.paymentUuid)
    return this.statement(params.uuid)
  }

  private async statement(agentUuid: Agent['uuid']): Promise<SuccessResponse<AgentAccount>> {
    const [agent, { aging, statement, contracts, candidates }] = await Promise.all([
      this.agentService.findAgent(agentUuid),
      this.agentAccounts.getStatement(agentUuid),
    ])
    return {
      data: {
        agent: new AgentTransformer(agent).toObject(),
        summary: { ...accountSummaryOf(agent), aging },
        entries: statement.map(({ entry, balanceAfter }) => ({
          ...new PaymentTransformer(entry).toObject(),
          balanceAfter,
        })),
        contracts,
        candidates,
      },
    }
  }
}
