import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { UserService } from '#services/user_service'
import UserTransformer from '#transformers/user_transformer'
import {
  deleteUserValidator,
  getUserValidator,
  updateUserValidator,
} from '#validators/user_validator'

@inject()
export default class UsersController {
  constructor(protected userService: UserService) {}

  async index({ serialize }: HttpContext) {
    const users = await this.userService.listUsers()
    return serialize(UserTransformer.transform(users))
  }

  async show({ request, serialize }: HttpContext) {
    const { params } = await request.validateUsing(getUserValidator)
    const user = await this.userService.getUserByUuid(params.uuid)
    return serialize(UserTransformer.transform(user))
  }

  async update({ request, serialize }: HttpContext) {
    const payload = await request.validateUsing(updateUserValidator)
    const user = await this.userService.updateUser(payload)
    return serialize(UserTransformer.transform(user))
  }

  async destroy({ request, response }: HttpContext) {
    const { params } = await request.validateUsing(deleteUserValidator)
    await this.userService.deleteUser(params.uuid)
    return response.noContent()
  }
}
