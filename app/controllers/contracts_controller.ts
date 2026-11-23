import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { ContractService } from '#services/contract_service'
import { ContractTransformer } from '#transformers/directory_transformer'
import {
  contractParamsValidator,
  contractValidator,
  listContractsValidator,
  updateContractValidator,
} from '#validators/contract_validator'

@inject()
export default class ContractsController {
  constructor(protected contractService: ContractService) {}

  async index({ request, serialize }: HttpContext) {
    const {
      page = 1,
      perPage = 20,
      ...filters
    } = await request.validateUsing(listContractsValidator)
    const contracts = await this.contractService.paginateContracts(filters, page, perPage)
    return serialize(ContractTransformer.paginate(contracts.all(), contracts.getMeta()))
  }

  async show({ request, serialize }: HttpContext) {
    const { params } = await request.validateUsing(contractParamsValidator)
    return serialize(
      ContractTransformer.transform(await this.contractService.getContract(params.uuid))
    )
  }

  async store({ request, response, serialize }: HttpContext) {
    const contract = await this.contractService.createContract(
      await request.validateUsing(contractValidator)
    )
    response.status(201)
    return serialize(ContractTransformer.transform(contract))
  }

  async update({ request, serialize }: HttpContext) {
    const { params, ...data } = await request.validateUsing(updateContractValidator)
    const contract = await this.contractService.updateContract(params.uuid, data)
    return serialize(ContractTransformer.transform(contract))
  }

  async destroy({ request, response }: HttpContext) {
    const { params } = await request.validateUsing(contractParamsValidator)
    await this.contractService.deleteContract(params.uuid)
    return response.noContent()
  }
}
