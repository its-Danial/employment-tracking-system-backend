import vine from '@vinejs/vine'
import { excludeRouteRecord, existingUuid, paginationRule } from '#validators/common_validator'

export const createTradeValidator = vine.compile(
  vine.object({
    name: vine
      .string()
      .trim()
      .minLength(2)
      .maxLength(100)
      .isUnique({ table: 'trades', column: 'name' }),
    description: vine.string().trim().maxLength(255).optional(),
  })
)

export const updateTradeValidator = vine.compile(
  vine.object({
    params: vine.object({ uuid: existingUuid('trades') }),
    name: vine
      .string()
      .trim()
      .minLength(2)
      .maxLength(100)
      .isUnique({ table: 'trades', column: 'name', whereNot: excludeRouteRecord })
      .optional(),
    description: vine.string().trim().maxLength(255).optional(),
  })
)

export const listTradesValidator = vine.compile(
  paginationRule(['name', 'createdAt', 'updatedAt'] as const)
)

export const getTradeValidator = vine.compile(
  vine.object({ params: vine.object({ uuid: existingUuid('trades') }) })
)

export const deleteTradeValidator = vine.compile(
  vine.object({ params: vine.object({ uuid: existingUuid('trades') }) })
)
