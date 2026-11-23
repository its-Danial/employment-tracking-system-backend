import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { AgentService } from '#services/agent_service'
import { AgentTransformer } from '#transformers/directory_transformer'
import {
  agentParamsValidator,
  agentValidator,
  listAgentsValidator,
} from '#validators/agent_validator'

@inject()
export default class AgentsController {
  constructor(protected agentService: AgentService) {}

  async index({ request, serialize }: HttpContext) {
    const { page = 1, perPage = 20, ...filters } = await request.validateUsing(listAgentsValidator)
    const agents = await this.agentService.paginateAgents(filters, page, perPage)
    return serialize(AgentTransformer.paginate(agents.all(), agents.getMeta()))
  }

  async store({ request, response, serialize }: HttpContext) {
    const agent = await this.agentService.createAgent(await request.validateUsing(agentValidator))
    response.status(201)
    return serialize(AgentTransformer.transform(agent))
  }

  async update({ request, serialize }: HttpContext) {
    const { params } = await request.validateUsing(agentParamsValidator)
    const data = await request.validateUsing(agentValidator)
    return serialize(
      AgentTransformer.transform(await this.agentService.updateAgent(params.uuid, data))
    )
  }

  async destroy({ request, response }: HttpContext) {
    const { params } = await request.validateUsing(agentParamsValidator)
    await this.agentService.deleteAgent(params.uuid)
    return response.noContent()
  }
}
