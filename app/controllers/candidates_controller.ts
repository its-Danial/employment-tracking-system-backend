import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import type Candidate from '#models/candidate'
import { AuditService } from '#services/audit_service'
import { CandidateFormService } from '#services/candidate_form_service'
import { CandidateService } from '#services/candidate_service'
import type { SuccessResponse } from '#shared/api'
import { AUDIT_ACTION } from '#shared/audit'
import type { CandidateFilterOptions, CandidateFormOptions } from '#shared/entities'
import CandidateTransformer, {
  CandidateSummaryTransformer,
} from '#transformers/candidate_transformer'
import {
  createCandidateValidator,
  getCandidateValidator,
  listCandidatesValidator,
  recordCandidateStepValidator,
  updateCandidateValidator,
} from '#validators/candidate_validator'

@inject()
export default class CandidatesController {
  constructor(
    protected candidateService: CandidateService,
    protected candidateFormService: CandidateFormService,
    protected auditService: AuditService
  ) {}

  async index({ request, serialize }: HttpContext) {
    const {
      page = 1,
      perPage = 20,
      ...filters
    } = await request.validateUsing(listCandidatesValidator)
    const candidates = await this.candidateService.paginateCandidates(filters, page, perPage)
    // A number search finds who holds a passport or CNIC, so it's logged (without the number).
    // Name searches aren't, they'd fill the log with every keystroke pause.
    if (page === 1 && /\d/.test(filters.search ?? '')) {
      await this.auditService.record(AUDIT_ACTION.candidateSearched)
    }
    return serialize(CandidateSummaryTransformer.paginate(candidates.all(), candidates.getMeta()))
  }

  async show({ request, serialize }: HttpContext) {
    const { params } = await request.validateUsing(getCandidateValidator)
    const candidate = await this.candidateService.getCandidateByUuid(params.uuid)
    return serialize(CandidateTransformer.transform(candidate))
  }

  /**
   * Agents, employers and trades for the candidate list filters
   */
  async filterOptions(): Promise<SuccessResponse<CandidateFilterOptions>> {
    return { data: await this.candidateService.getFilterOptions() }
  }

  /**
   * Agents and open visas for the candidate form dropdowns
   */
  async formOptions(): Promise<SuccessResponse<CandidateFormOptions>> {
    return { data: await this.candidateFormService.getFormOptions() }
  }

  async store({ request, response, serialize }: HttpContext) {
    const payload = await request.validateUsing(createCandidateValidator)
    const candidate = await this.candidateFormService.createCandidate(payload)
    response.status(201)
    return this.showCandidate(candidate.uuid, serialize)
  }

  async update({ request, serialize }: HttpContext) {
    const payload = await request.validateUsing(updateCandidateValidator)
    const candidate = await this.candidateFormService.updateCandidate(payload)
    return this.showCandidate(candidate.uuid, serialize)
  }

  /**
   * Records the candidate's next step (medical result, visa, flight...), see CANDIDATE_STEP
   */
  async recordStep({ request, serialize }: HttpContext) {
    const payload = await request.validateUsing(recordCandidateStepValidator)
    const candidate = await this.candidateFormService.recordStep(payload)
    return this.showCandidate(candidate.uuid, serialize)
  }

  /** The full profile, as `show` returns it, so the page updates without another request */
  private async showCandidate(uuid: Candidate['uuid'], serialize: HttpContext['serialize']) {
    const candidate = await this.candidateService.getCandidateByUuid(uuid)
    return serialize(CandidateTransformer.transform(candidate))
  }
}
