/**
 * Records as the API returns them (JSON serialized: camelCase keys, dates as ISO strings)
 */
import type { AuditAction, AuditSubject } from './audit.js'
import type {
  BilledTo,
  CandidateActivityType,
  CandidateMedicalStatus,
  CandidateStage,
  CandidateStep,
  CandidateVisaStatus,
  ChargeStatus,
  DocumentType,
  ExpiryWarningType,
  PaymentKind,
  PaymentMethod,
} from './candidate.js'
import type { ContractStatus } from './contract.js'
import type { GrantedPermission } from './permissions.js'
import type { ISODateString, UUID } from './utils.js'

interface Timestamps {
  createdAt: ISODateString
  updatedAt: ISODateString
}

/**
 * Public company profile, shown before login
 */
export interface Tenant {
  name: string
  subdomain: string
  companyWebsite: string | null
  contactEmail: string | null
  contactPhone: string | null
  address: string | null
  isActive: boolean
  /** Sample data company, can be reset from the platform page */
  isDemo: boolean
  color: string | null
  logoUrl: string | null
  tagline: string | null
  description: string | null
}

export interface Role extends Timestamps {
  uuid: UUID
  name: string
  /** What the role lets someone do, in plain sentences and the request's language */
  description: string
  permissions: GrantedPermission[]
  isSystem: boolean
}

export interface User extends Timestamps {
  uuid: UUID
  fullName: string | null
  email: string
  roleUuid: UUID | null
  role: Role | null
  /** Resolved from the role, `['*']` means everything */
  permissions: GrantedPermission[]
  isActive: boolean
}

export interface AccessToken {
  value: string
  expiresAt: ISODateString
}

export interface Trade extends Timestamps {
  uuid: UUID
  name: string
  description: string | null
}

/**
 * Returned by login and register
 */
export interface AuthSession {
  user: User
  token: AccessToken
}

/**
 * Foreign employer that sends visas (e.g. a Saudi construction company)
 */
export interface Company extends Timestamps {
  uuid: UUID
  name: string
  arabicName: string | null
  companyWebsite: string | null
  contactInfo: string | null
  country: string
  contractsCount: number
  activeContractsCount: number
  /** Visas across all of the company's contracts */
  totalVisas: number
  allocatedVisas: number
}

/**
 * Local sub-agent who brings in candidates
 */
export interface Agent extends Timestamps {
  uuid: UUID
  name: string
  contactPhone: string | null
  contactEmail: string | null
  hireDate: ISODateString | null
  notes: string | null
  isActive: boolean
  /** Agreed amount charged per candidate, whole rupees */
  candidateFee: number | null
  /** Days the agent has to pay a charge */
  paymentTermsDays: number
  candidatesCount: number
  departedCount: number
  /** Null for users who can't see money, `candidateFee` is then null too */
  account: AgentAccountSummary | null
}

/**
 * Where an agent's account stands. Their payments clear charges oldest due date first, so
 * `overdue` is the part of the balance whose due date has passed.
 */
export interface AgentAccountSummary {
  charged: number
  received: number
  refunded: number
  /** charged - received + refunded, negative when the agent is in credit */
  balance: number
  overdue: number
  /** Payments received since the 1st of this month */
  paidThisMonth: number
  lastPayment: { amount: number; paidOn: ISODateString } | null
}

/** One calendar month, `month` is `YYYY-MM` */
export interface MonthlyMoney {
  month: string
  /** Payments received less refunds paid out that month */
  collected: number
  /** What agents owed past its due date at the end of the month (today for this month) */
  overdue: number
}

/** Money collected in a period from one agent, or from candidates paying directly */
export interface CollectedByAgent {
  /** Null for candidates who pay directly */
  agent: { uuid: UUID; name: string } | null
  collected: number
}

/** The unpaid balance by how long ago it fell due */
export interface AgentAging {
  notDue: number
  days1To30: number
  days31To60: number
  over60: number
}

/** What an agent owes for one of their candidates */
export interface AgentCandidateCharges {
  candidate: { uuid: UUID; name: string; stage: CandidateStage }
  charged: number
  /** Covered by the agent's payments so far */
  paid: number
  status: ChargeStatus
  /** Earliest due date of what's still unpaid */
  dueOn: ISODateString | null
}

/** What an agent owes for the candidates placed on one contract */
export interface AgentContractCharges {
  /** Null for candidates not placed yet and charges not for a candidate */
  contract: {
    uuid: UUID
    contractNumber: string
    title: string
    company: { name: string; country: string }
  } | null
  candidatesCount: number
  charged: number
  paid: number
  status: ChargeStatus
  dueOn: ISODateString | null
}

/** An agent's statement, `entries` newest first */
export interface AgentAccount {
  agent: Agent
  summary: AgentAccountSummary & { aging: AgentAging }
  entries: (Payment & { balanceAfter: number })[]
  contracts: AgentContractCharges[]
  candidates: AgentCandidateCharges[]
}

/** Body of `POST /agents/:uuid/payments`. Dates are `YYYY-MM-DD`. */
export interface AgentPaymentRequest {
  kind: PaymentKind
  amount: number
  description?: string | null
  method?: PaymentMethod | null
  reference?: string | null
  paidOn: ISODateString
  /** Charges only, defaults to the agent's payment terms */
  dueOn?: ISODateString | null
  /** Charges only: the candidate it's for */
  candidateUuid?: UUID | null
}

/**
 * Visas for one trade under a contract, e.g. 20 electrician visas
 */
export interface ContractVisa {
  uuid: UUID
  visaNumber: string
  totalVisas: number
  allocatedVisas: number
  note: string | null
  trade: { uuid: UUID; name: string }
}

export interface Contract extends Timestamps {
  uuid: UUID
  contractNumber: string
  title: string
  status: ContractStatus
  startDate: ISODateString | null
  endDate: ISODateString | null
  note: string | null
  demandLetterDate: ISODateString | null
  /** Protector of Emigrants (BE&OE) permission for the demand */
  permissionNumber: string | null
  permissionDate: ISODateString | null
  company: { uuid: UUID; name: string; country: string }
  visas: ContractVisa[]
}

/**
 * A candidate as shown in lists
 */
export interface CandidateSummary extends Timestamps {
  uuid: UUID
  name: string
  fatherName: string
  passportNumber: string
  passportExpiryDate: ISODateString | null
  phoneNumber: string | null
  stage: CandidateStage
  medicalStatus: CandidateMedicalStatus
  visaStatus: CandidateVisaStatus
  flightDate: ISODateString | null
  flightNumber: string | null
  /** Passport or medical expired or running out, empty once departed */
  expiryWarnings: { type: ExpiryWarningType; date: ISODateString }[]
  /** From the visa the candidate is placed on, null until placed */
  trade: { uuid: UUID; name: string } | null
  company: { uuid: UUID; name: string; country: string } | null
  agent: { uuid: UUID; name: string } | null
  billedTo: BilledTo
}

export interface CandidateActivity {
  uuid: UUID
  activityType: CandidateActivityType
  /** For `stage_changed`: the stage moved to */
  newValue: string | null
  performedBy: { uuid: UUID; fullName: string | null } | null
  createdAt: ISODateString
}

export interface CandidateDocument {
  uuid: UUID
  type: DocumentType
  originalName: string
  mimeType: string
  sizeBytes: number
  createdAt: ISODateString
}

export interface Candidate extends CandidateSummary {
  dateOfBirth: ISODateString
  cnicNumber: string
  medicalDate: ISODateString | null
  eNumber: string | null
  eNumberApplicationDate: ISODateString | null
  dropboxSubmissionDate: ISODateString | null
  visaIssuedDate: ISODateString | null
  fileDeliveredDate: ISODateString | null
  protectorDate: ISODateString | null
  protectorRegistrationNumber: string | null
  insurancePolicyNumber: string | null
  notes: string | null
  contract: { uuid: UUID; contractNumber: string; title: string } | null
  /** The visa the candidate is placed on */
  contractVisaUuid: UUID | null
  visaNumber: string | null
  /** What can be recorded next, null once departed */
  nextStep: CandidateStep | null
  /** Newest first */
  activities: CandidateActivity[]
  documents: CandidateDocument[]
}

export interface Dashboard {
  totalCandidates: number
  /** Every stage is present, 0 when empty */
  stageCounts: Record<CandidateStage, number>
  departedLast30Days: number
  /** Medically unfit or visa rejected, they can't move forward */
  blockedCount: number
  /** Not departed, with a passport or medical expired or running out */
  expiringCount: number
  visas: { total: number; allocated: number }
  /** Money owed by agents on their accounts, null for users who can't see money */
  agentAccounts: { balance: number; overdue: number; overdueAgents: number } | null
  /** Payments received less refunds, null for users who can't see money */
  collected: { thisMonth: number; lastMonth: number; thisYear: number } | null
  /** Ticketed candidates flying from today on, soonest first */
  upcomingFlights: CandidateSummary[]
  /** Newest first */
  recentActivity: (CandidateActivity & { candidate: { uuid: UUID; name: string } })[]
}

/**
 * Body of `POST /candidates` and `PUT /candidates/:uuid`. Dates are `YYYY-MM-DD`.
 */
export interface CandidateRequest {
  name: string
  fatherName: string
  dateOfBirth: ISODateString
  /** Two letters and seven digits, e.g. AB1234567 */
  passportNumber: string
  passportExpiryDate: ISODateString
  /** 12345-1234567-1 */
  cnicNumber: string
  phoneNumber?: string | null
  agentUuid?: UUID | null
  /** `agent` needs an agent. Defaults to the agent when there is one. */
  billedTo?: BilledTo
  /** Create only: put a first charge on the agent's account, e.g. the agreed fee */
  agentCharge?: { amount: number; description: string } | null
  /** The visa they are placed on, uses one of its places */
  contractVisaUuid?: UUID | null
  notes?: string | null
}

/**
 * Body of `POST /candidates/:uuid/steps`, one shape per step. Dates are `YYYY-MM-DD`.
 */
export type CandidateStepRequest =
  | { step: 'medical'; medicalDate: ISODateString; medicalStatus: 'fit' | 'unfit' }
  | { step: 'e_number_application'; eNumberApplicationDate: ISODateString }
  | { step: 'e_number_issue'; eNumber: string }
  | { step: 'dropbox'; dropboxSubmissionDate: ISODateString }
  | {
      step: 'visa'
      visaStatus: 'issued' | 'rejected'
      visaIssuedDate?: ISODateString | null
      /** Needed for an issued visa when the candidate isn't placed yet */
      contractVisaUuid?: UUID | null
    }
  | {
      step: 'protector'
      protectorDate: ISODateString
      protectorRegistrationNumber?: string | null
      insurancePolicyNumber?: string | null
    }
  | { step: 'flight'; flightDate: ISODateString; flightNumber: string }
  | { step: 'departure'; fileDeliveredDate?: ISODateString | null }

/**
 * Choices for the candidate form: agents and visas that still have places
 */
export interface CandidateFormOptions {
  agents: { uuid: UUID; name: string; candidateFee: number | null }[]
  visas: {
    uuid: UUID
    visaNumber: string
    trade: string
    company: string
    country: string
    contractNumber: string
    remaining: number
  }[]
}

/**
 * One line of money, on a candidate's or an agent's account. Amounts are whole Pakistani rupees.
 */
export interface Payment {
  uuid: UUID
  kind: PaymentKind
  amount: number
  /** What a charge is for, e.g. "Service fee", optional on payments */
  description: string | null
  method: PaymentMethod | null
  /** Receipt, bank or cheque number */
  reference: string | null
  paidOn: ISODateString
  /** Charges on an agent's account */
  dueOn: ISODateString | null
  recordedBy: { uuid: UUID; fullName: string | null } | null
  /** Empty for an agent's payments and refunds */
  candidate: { uuid: UUID; name: string } | null
  /** Set when the entry is on an agent's account */
  agent: { uuid: UUID; name: string } | null
  createdAt: ISODateString
}

export interface PaymentTotals {
  charged: number
  received: number
  refunded: number
  /** charged - received + refunded, what's still owed */
  outstanding: number
}

/**
 * A candidate's whole ledger, newest first. When the agent is billed, `received` is how much
 * of the candidate's charges the agent's payments have covered.
 */
export interface CandidateLedger {
  entries: Payment[]
  totals: PaymentTotals
  billing: {
    billedTo: BilledTo
    agent: {
      uuid: UUID
      name: string
      candidateFee: number | null
      paymentTermsDays: number
    } | null
    /** For charges on the agent's account, null when there are none */
    status: ChargeStatus | null
  }
}

/** Body of `POST /candidates/:uuid/payments` */
export interface PaymentRequest {
  kind: PaymentKind
  amount: number
  description?: string | null
  method?: PaymentMethod | null
  reference?: string | null
  paidOn: ISODateString
  /** Charges billed to an agent, defaults to the agent's payment terms */
  dueOn?: ISODateString | null
}

/** Choices for the candidate list filters */
export interface CandidateFilterOptions {
  agents: { uuid: UUID; name: string }[]
  companies: { uuid: UUID; name: string }[]
  trades: { uuid: UUID; name: string }[]
}

/** Body of `POST /users` (and the platform's per company equivalent) */
export interface CreateUserRequest {
  fullName: string
  email: string
  password: string
  roleUuid?: UUID | null
  isActive?: boolean
}

/** Body of `PUT /users/:uuid`. A new password or deactivating signs the user out everywhere. */
export type UpdateUserRequest = Partial<CreateUserRequest>

/**
 * One activity log entry. `user` and `subject.label` are null when the user or record is gone
 * (the user's name and email are kept).
 */
export interface AuditLogEntry {
  uuid: UUID
  action: AuditAction
  user: { uuid: UUID | null; fullName: string | null; email: string | null }
  /** Done by the platform owner (`user` is empty) */
  byPlatform: boolean
  subject: { type: AuditSubject; uuid: UUID; label: string | null } | null
  ipAddress: string | null
  userAgent: string | null
  createdAt: ISODateString
}
