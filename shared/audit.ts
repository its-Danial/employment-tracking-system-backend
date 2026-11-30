import type { ObjectValues } from './utils.js'

/**
 * Everything the activity log records. Format: `<subject>.<what happened>`.
 */
export const AUDIT_ACTION = {
  login: 'auth.login',
  loginFailed: 'auth.login_failed',
  logout: 'auth.logout',
  signedOutOthers: 'auth.signed_out_others',
  passwordReset: 'auth.password_reset',

  candidateViewed: 'candidate.viewed',
  candidateCreated: 'candidate.created',
  candidateUpdated: 'candidate.updated',
  candidateStepRecorded: 'candidate.step_recorded',
  documentUploaded: 'document.uploaded',
  documentDownloaded: 'document.downloaded',
  documentDeleted: 'document.deleted',
  paymentCreated: 'payment.created',
  paymentDeleted: 'payment.deleted',

  contractCreated: 'contract.created',
  contractUpdated: 'contract.updated',
  contractDeleted: 'contract.deleted',
  companyCreated: 'company.created',
  companyUpdated: 'company.updated',
  companyDeleted: 'company.deleted',
  agentCreated: 'agent.created',
  agentUpdated: 'agent.updated',
  agentDeleted: 'agent.deleted',
  agentPaymentCreated: 'agent_payment.created',
  agentPaymentDeleted: 'agent_payment.deleted',
  tradeCreated: 'trade.created',
  tradeUpdated: 'trade.updated',
  tradeDeleted: 'trade.deleted',

  userCreated: 'user.created',
  userUpdated: 'user.updated',
  userDeleted: 'user.deleted',
  userSignedOut: 'user.signed_out',
  everyoneSignedOut: 'team.signed_out_all',

  /** Only searches that look like a passport or CNIC number, the number itself isn't kept */
  candidateSearched: 'candidate.searched',
  auditViewed: 'audit.viewed',

  tenantCreated: 'platform.company_created',
  tenantUpdated: 'platform.company_updated',
  sampleDataReset: 'platform.sample_data_reset',
} as const

export type AuditAction = ObjectValues<typeof AUDIT_ACTION>

export const AUDIT_SUBJECT = {
  candidate: 'candidate',
  contract: 'contract',
  company: 'company',
  agent: 'agent',
  trade: 'trade',
  user: 'user',
} as const

export type AuditSubject = ObjectValues<typeof AUDIT_SUBJECT>

/**
 * The record an action is about. Documents and payments belong to a candidate, so they're
 * logged against the candidate, and an agent's payments against the agent. Sign-ins have none.
 */
export function auditSubjectOf(action: AuditAction): AuditSubject | null {
  const [prefix = ''] = action.split('.')
  if (prefix === 'document' || prefix === 'payment') return AUDIT_SUBJECT.candidate
  if (prefix === 'agent_payment') return AUDIT_SUBJECT.agent
  return prefix in AUDIT_SUBJECT ? (prefix as AuditSubject) : null
}
