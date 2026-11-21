import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import type { MultipartFile } from '@adonisjs/core/bodyparser'
import drive from '@adonisjs/drive/services/main'
import db from '@adonisjs/lucid/services/db'
import type Candidate from '#models/candidate'
import CandidateActivity from '#models/candidate_activity'
import CandidateDocument from '#models/candidate_document'
import { CANDIDATE_ACTIVITY, type DocumentType } from '#shared/candidate'
import { decryptFile, encryptFile } from '#utils/sensitive_data'

/**
 * Storing and serving candidate documents (passport scans etc.).
 *
 * Files are encrypted before they reach the Drive disk (local disk now, a cloud bucket later),
 * under `tenants/<tenant>/candidates/<candidate>/`. What sits in storage is unreadable on its
 * own, so there are no public or signed links: a file only leaves through `read()`, called by a
 * route that has checked the user's login, company and permission.
 */
export class DocumentService {
  async upload(candidate: Candidate, file: MultipartFile, type: DocumentType) {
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
