import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { DirectoryService } from '#services/directory_service'
import { AgentTransformer } from '#transformers/directory_transformer'
import { listAgentsValidator } from '#validators/directory_validator'

@inject()
export default class AgentsController {
  constructor(protected directoryService: DirectoryService) {}

  async index({ request, serialize }: HttpContext) {
    const { page = 1, perPage = 20, ...filters } = await request.validateUsing(listAgentsValidator)
    const records = await this.directoryService.paginateAgents(filters, page, perPage)
    return serialize(AgentTransformer.paginate(records.all(), records.getMeta()))
  }
}
