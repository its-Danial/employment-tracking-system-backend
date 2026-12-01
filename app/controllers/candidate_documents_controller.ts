import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import Candidate from '#models/candidate'
import { CandidateService } from '#services/candidate_service'
import { DocumentService } from '#services/document_service'
import CandidateTransformer from '#transformers/candidate_transformer'
import { documentParamsValidator, uploadDocumentValidator } from '#validators/document_validator'

@inject()
export default class CandidateDocumentsController {
  constructor(
    protected documentService: DocumentService,
    protected candidateService: CandidateService
  ) {}

  async store({ request, response, serialize, tenant }: HttpContext) {
    const { params, type, file } = await request.validateUsing(uploadDocumentValidator)
    const candidate = await Candidate.findOrFail(params.uuid)
    await this.documentService.upload(tenant, candidate, file, type)
    response.status(201)
    return this.showCandidate(candidate.uuid, serialize)
  }

  /**
   * Sends the decrypted file. Always a download (never rendered by this origin) and never
   * cached, so a scan doesn't linger in a shared computer's browser cache.
   */
  async download({ request, response }: HttpContext) {
    const { params } = await request.validateUsing(documentParamsValidator)
    const document = await this.documentService.find(params.uuid, params.documentUuid)
    const fileName = encodeURIComponent(document.originalName)

    response.header('Content-Type', document.mimeType)
    response.header('Content-Disposition', `attachment; filename*=UTF-8''${fileName}`)
    response.header('Cache-Control', 'no-store')
    return response.send(await this.documentService.read(document))
  }

  async destroy({ request, serialize }: HttpContext) {
    const { params } = await request.validateUsing(documentParamsValidator)
    const document = await this.documentService.find(params.uuid, params.documentUuid)
    await this.documentService.delete(document)
    return this.showCandidate(params.uuid, serialize)
  }

  /** The full profile, so the page updates without another request */
  private async showCandidate(uuid: Candidate['uuid'], serialize: HttpContext['serialize']) {
    const candidate = await this.candidateService.getCandidateByUuid(uuid)
    return serialize(CandidateTransformer.transform(candidate))
  }
}
