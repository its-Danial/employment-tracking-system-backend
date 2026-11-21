import vine from '@vinejs/vine'
import { DOCUMENT_TYPE, DOCUMENT_UPLOAD } from '#shared/candidate'
import { existingUuid } from '#validators/common_validator'

export const uploadDocumentValidator = vine.compile(
  vine.object({
    params: vine.object({ uuid: existingUuid('candidates') }),
    type: vine.enum(Object.values(DOCUMENT_TYPE)),
    file: vine.file({
      size: `${DOCUMENT_UPLOAD.maxSizeMb}mb`,
      extnames: [...DOCUMENT_UPLOAD.extensions],
    }),
  })
)

export const documentParamsValidator = vine.compile(
  vine.object({
    params: vine.object({
      uuid: existingUuid('candidates'),
      documentUuid: existingUuid('candidate_documents'),
    }),
  })
)
