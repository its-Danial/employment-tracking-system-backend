import vine from '@vinejs/vine'
import { PAYMENT_KIND, PAYMENT_METHOD } from '#shared/candidate'
import { existingUuid, paginationRule } from '#validators/common_validator'

const day = () => vine.date({ formats: ['YYYY-MM-DD'] })

export const candidatePaymentsValidator = vine.compile(
  vine.object({ params: vine.object({ uuid: existingUuid('candidates') }) })
)

export const createPaymentValidator = vine.compile(
  vine.object({
    params: vine.object({ uuid: existingUuid('candidates') }),
    kind: vine.enum(Object.values(PAYMENT_KIND)),
    // Whole rupees, up to 10 million per entry
    amount: vine.number().withoutDecimals().min(1).max(10_000_000),
    description: vine
      .string()
      .trim()
      .maxLength(120)
      .nullable()
      .optional()
      .requiredWhen('kind', '=', PAYMENT_KIND.charge),
    method: vine.enum(Object.values(PAYMENT_METHOD)).nullable().optional(),
    reference: vine.string().trim().maxLength(60).nullable().optional(),
    paidOn: day().beforeOrEqual('today'),
  })
)

export const deletePaymentValidator = vine.compile(
  vine.object({
    params: vine.object({
      uuid: existingUuid('candidates'),
      paymentUuid: existingUuid('candidate_payments'),
    }),
  })
)

const ledgerFilters = {
  kind: vine.enum(Object.values(PAYMENT_KIND)).optional(),
  method: vine.enum(Object.values(PAYMENT_METHOD)).optional(),
  from: day().optional(),
  to: day().optional(),
}

export const listPaymentsValidator = vine.compile(
  vine.object({
    ...paginationRule(['paidOn', 'amount', 'createdAt'] as const).getProperties(),
    ...ledgerFilters,
  })
)

export const paymentTotalsValidator = vine.compile(
  vine.object({ search: vine.string().trim().maxLength(100).optional(), ...ledgerFilters })
)
