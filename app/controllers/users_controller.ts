import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { AccountService } from '#services/account_service'
import { TeamService } from '#services/team_service'
import RoleTransformer from '#transformers/role_transformer'
import UserTransformer from '#transformers/user_transformer'
import {
  createUserValidator,
  updateUserValidator,
  userParamsValidator,
} from '#validators/user_validator'

/**
 * The company's own users, managed by its admins on the Team page
 */
@inject()
export default class UsersController {
  constructor(
    protected teamService: TeamService,
    protected accountService: AccountService
  ) {}

  async index({ tenant, serialize }: HttpContext) {
    return serialize(UserTransformer.transform(await this.teamService.listUsers(tenant.uuid)))
  }

  async roles({ tenant, serialize }: HttpContext) {
    return serialize(RoleTransformer.transform(await this.teamService.listRoles(tenant.uuid)))
  }

  async store({ request, response, tenant, serialize }: HttpContext) {
    const payload = await request.validateUsing(createUserValidator)
    const user = await this.teamService.createUser(tenant.uuid, payload)
    await this.accountService.sendWelcome(user, tenant)
    response.status(201)
    return serialize(UserTransformer.transform(user))
  }

  async update({ request, tenant, auth, serialize }: HttpContext) {
    const { params, ...changes } = await request.validateUsing(updateUserValidator)
    const user = await this.teamService.updateUser(
      tenant.uuid,
      params.uuid,
      changes,
      auth.getUserOrFail().uuid
    )
    return serialize(UserTransformer.transform(user))
  }

  async signOut({ request, response, tenant, auth }: HttpContext) {
    const { params } = await request.validateUsing(userParamsValidator)
    await this.teamService.signOutUser(tenant.uuid, params.uuid, auth.getUserOrFail().uuid)
    return response.noContent()
  }

  async signOutAll({ response, tenant, auth }: HttpContext) {
    await this.teamService.signOutEveryone(tenant.uuid, auth.getUserOrFail().uuid)
    return response.noContent()
  }

  async destroy({ request, response, tenant, auth }: HttpContext) {
    const { params } = await request.validateUsing(userParamsValidator)
    await this.teamService.deleteUser(tenant.uuid, params.uuid, auth.getUserOrFail().uuid)
    return response.noContent()
  }
}
