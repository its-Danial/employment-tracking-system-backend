import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import type { MultipartFile } from '@adonisjs/core/bodyparser'
import { HttpContext } from '@adonisjs/core/http'
import drive from '@adonisjs/drive/services/main'
import db from '@adonisjs/lucid/services/db'
import type Candidate from '#models/candidate'
import CandidateActivity from '#models/candidate_activity'
import CandidateDocument from '#models/candidate_document'
import type Tenant from '#models/tenant'
import { CANDIDATE_ACTIVITY, type DocumentType } from '#shared/candidate'
import { fieldError } from '#utils/errors'
import { decryptFile, encryptFile } from '#utils/sensitive_data'

const MB = 1024 * 1024

/**
 * Storage a company may fill with documents. Everything shares one small server disk (and its
 * nightly backups), and demo logins are handed out to prospects, so demos get much less.
 */
export const STORAGE_QUOTA_MB = { company: 5 * 1024, demo: 100 } as const

/**
 * Storing and serving candidate documents (passport scans etc.).
 *
 * Files are encrypted before they reach the Drive disk (local disk now, a cloud bucket later),
 * under `tenants/<tenant>/candidates/<candidate>/`. What sits in storage is unreadable on its
 * own, so there are no public or signed links: a file only leaves through `read()`, called by a
 * route that has checked the user's login, company and permission.
 */
export class DocumentService {
  async upload(tenant: Tenant, candidate: Candidate, file: MultipartFile, type: DocumentType) {
    const quotaMb = tenant.isDemo ? STORAGE_QUOTA_MB.demo : STORAGE_QUOTA_MB.company
    const usage = await CandidateDocument.query().sum('size_bytes as total').first()
    const usedBytes = Number(usage?.$extras.total ?? 0)
    if (usedBytes + file.size > quotaMb * MB) {
      throw fieldError('file', 'storageFull', {
        quota: quotaMb >= 1024 ? `${quotaMb / 1024} GB` : `${quotaMb} MB`,
      })
    }

    // Random file name: never trust or expose the uploaded name in the storage path
    const fileKey = `tenants/${candidate.tenantUuid}/candidates/${candidate.uuid}/${randomUUID()}.enc`
    await drive.use().put(fileKey, encryptFile(await readFile(file.tmpPath!)), {
      visibility: 'private',
    })

    try {
      return await db.transaction(async (trx) => {
        const document = await CandidateDocument.create(
          {
            tenantUuid: candidate.tenantUuid,
            candidateUuid: candidate.uuid,
            uploadedByUuid: HttpContext.get()?.auth.user?.uuid ?? null,
            type,
            fileKey,
            originalName: file.clientName,
            mimeType: `${file.type}/${file.subtype}`,
            sizeBytes: file.size,
          },
          { client: trx }
        )
        await CandidateActivity.create(
          {
            tenantUuid: candidate.tenantUuid,
            candidateUuid: candidate.uuid,
            activityType: CANDIDATE_ACTIVITY.documentUploaded,
            newValue: type,
          },
          { client: trx }
        )
        return document
      })
    } catch (error) {
      // Don't leave an orphaned file behind if the database insert fails
      await drive.use().delete(fileKey)
      throw error
    }
  }

  /**
   * The document of this candidate, never another candidate's or company's
   */
  async find(candidateUuid: Candidate['uuid'], documentUuid: CandidateDocument['uuid']) {
    return CandidateDocument.query()
      .where('uuid', documentUuid)
      .where('candidate_uuid', candidateUuid)
      .firstOrFail()
  }

  /**
   * The original file contents, decrypted
   */
  async read(document: CandidateDocument) {
    return decryptFile(Buffer.from(await drive.use().getBytes(document.fileKey)))
  }

  async delete(document: CandidateDocument) {
    await drive.use().delete(document.fileKey)
    await CandidateActivity.create({
      candidateUuid: document.candidateUuid,
      activityType: CANDIDATE_ACTIVITY.documentDeleted,
      newValue: document.type,
    })
    await document.delete()
  }
}
