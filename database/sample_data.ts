/**
 * Sample data for demo companies: used by the local seeder and by the platform page, where a
 * company can be created with sample data or have it reset. Only touches the company it's given.
 */
import { DateTime } from 'luxon'
import drive from '@adonisjs/drive/services/main'
import db from '@adonisjs/lucid/services/db'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import type { FactoryContextContract } from '@adonisjs/lucid/types/factory'
import { DEFAULT_ROLES } from '#constants/role/index'
import { AgentFactory } from '#database/factories/agent_factory'
import { CandidateFactory } from '#database/factories/candidate_factory'
import { ContractFactory } from '#database/factories/contract_factory'
import { ContractVisaFactory } from '#database/factories/contract_visa_factory'
import { UserFactory } from '#database/factories/user_factory'
import type Agent from '#models/agent'
import type Candidate from '#models/candidate'
import Company from '#models/company'
import type ContractVisa from '#models/contract_visa'
import type Tenant from '#models/tenant'
import Trade from '#models/trade'
import type User from '#models/user'
import type { RoleService } from '#services/role_service'
import {
  BILLED_TO,
  CANDIDATE_ACTIVITY,
  CANDIDATE_MEDICAL_STATUS,
  CANDIDATE_STAGE,
  CANDIDATE_VISA_STATUS,
} from '#shared/candidate'
import {
  CANDIDATE_STAGE_ORDER,
  type CandidateActivityType,
  PAYMENT_KIND,
  PAYMENT_METHOD,
  type PaymentKind,
  type PaymentMethod,
} from '#shared/candidate'

type Faker = FactoryContextContract['faker']

/**
 * Invented Gulf employers (not real companies), with the Arabic name shown on their documents
 */
const EMPLOYERS = [
  { name: 'Al-Noor Contracting Co.', arabicName: 'شركة النور للمقاولات', country: 'Saudi Arabia' },
  {
    name: 'Desert Falcon Construction',
    arabicName: 'صقر الصحراء للإنشاءات',
    country: 'United Arab Emirates',
  },
  { name: 'Najd Facility Services', arabicName: 'نجد لخدمات المرافق', country: 'Saudi Arabia' },
  { name: 'Pearl Coast Hospitality', arabicName: 'ساحل اللؤلؤ للضيافة', country: 'Qatar' },
  { name: 'Red Sea Steel Works', arabicName: 'أعمال البحر الأحمر للحديد', country: 'Saudi Arabia' },
  { name: 'Muscat Marine Engineering', arabicName: 'مسقط للهندسة البحرية', country: 'Oman' },
  { name: 'Gulf Crescent Trading', arabicName: 'الهلال الخليجي للتجارة', country: 'Kuwait' },
  { name: 'Manama Building Group', arabicName: 'مجموعة المنامة للبناء', country: 'Bahrain' },
]

const TRADE_NAMES = [
  'Electrician',
  'Plumber',
  'Mason',
  'Carpenter',
  'Steel Fixer',
  'Welder',
  'Heavy Driver',
  'Light Driver',
  'AC Technician',
  'Painter',
  'Foreman',
  'Cook',
  'Waiter',
  'Cleaner',
  'Security Guard',
  'General Labour',
]

type DefaultRoles = Awaited<ReturnType<RoleService['createDefaultRoles']>>

interface SampleDataOptions {
  candidateCount?: number
  /** A transaction, so a reset either fully happens or not at all */
  client?: QueryClientContract
}

/**
 * Deletes a company's recruitment data, keeping the company, its roles and users. Children
 * first, so foreign keys never block. Uploaded files are removed by `deleteTenantFiles`, after
 * the transaction has committed.
 */
export async function clearRecruitmentData(
  tenantUuid: Tenant['uuid'],
  client: QueryClientContract = db.connection()
) {
  for (const table of [
    'candidate_payments',
    'candidate_documents',
    'candidate_activities',
    'candidates',
    'contract_visas',
    'contracts',
    'companies',
    'agents',
    'trades',
  ]) {
    await client.from(table).where('tenant_uuid', tenantUuid).delete()
  }
}

/** A company's uploaded documents */
export async function deleteTenantFiles(tenantUuid: Tenant['uuid']) {
  await drive.use().deleteAll(`tenants/${tenantUuid}`)
}

/**
 * Fills a company with sample trades, employers, contracts, agents, candidates at every stage,
 * their history and payments. `staff` are the users shown as having done the work.
 */
export async function fillWithSampleData(
  tenant: Tenant,
  staff: User[],
  { candidateCount = 150, client = db.connection() }: SampleDataOptions = {}
) {
  const tenantUuid = tenant.uuid

  const trades = await Trade.createMany(
    TRADE_NAMES.map((name) => ({ tenantUuid, name, description: `${name} for Gulf projects` })),
    { client }
  )
  const companies = await Company.createMany(
    EMPLOYERS.map((employer) => ({
      ...employer,
      tenantUuid,
      companyWebsite: null,
      contactInfo: `+966 ${Math.floor(10000000 + Math.random() * 89999999)}`,
    })),
    { client }
  )
  const agents = await AgentFactory.merge({ tenantUuid }).client(client).createMany(5)

  const contractVisas: ContractVisa[] = []
  for (const company of companies) {
    const contracts = await ContractFactory.merge({
      tenantUuid,
      companyUuid: company.uuid,
    })
      .client(client)
      .createMany(Math.random() < 0.5 ? 1 : 2)
    for (const contract of contracts) {
      const visaTrades = [...trades].sort(() => Math.random() - 0.5).slice(0, 3)
      for (const trade of visaTrades) {
        contractVisas.push(
          await ContractVisaFactory.merge({
            tenantUuid,
            contractUuid: contract.uuid,
            tradeUuid: trade.uuid,
          })
            .client(client)
            .create()
        )
      }
    }
  }

  const allocations = new Map<ContractVisa['uuid'], number>()
  const candidates = await CandidateFactory.merge({ tenantUuid })
    .client(client)
    .tap((candidate, { faker }) => {
      applyPipelineProgress(candidate, faker)
      // A few passports expire soon
      if (faker.datatype.boolean({ probability: 0.08 })) {
        candidate.passportExpiryDate = DateTime.fromJSDate(faker.date.soon({ days: 150 }))
      }
      candidate.agentUuid =
        faker.helpers.maybe(() => faker.helpers.arrayElement(agents).uuid, {
          probability: 0.8,
        }) ?? null
      // Most of the money comes through agents, a few of their candidates pay directly
      candidate.billedTo =
        candidate.agentUuid && faker.datatype.boolean({ probability: 0.9 })
          ? BILLED_TO.agent
          : BILLED_TO.candidate

      // Only medically fit candidates are placed against a visa, within its quota
      if (candidate.medicalStatus !== CANDIDATE_MEDICAL_STATUS.fit) return
      const openVisas = contractVisas.filter(
        (contractVisa) => (allocations.get(contractVisa.uuid) ?? 0) < contractVisa.totalVisas
      )
      const visa = openVisas.length ? faker.helpers.arrayElement(openVisas) : undefined
      if (!visa) return
      candidate.contractVisaUuid = visa.uuid
      allocations.set(visa.uuid, (allocations.get(visa.uuid) ?? 0) + 1)
    })
    .createMany(candidateCount)

  // Through `client`: factory-made models don't keep the transaction, so `visa.save()` would
  // run on another connection that can't see these uncommitted rows and update nothing
  for (const [visaUuid, allocated] of allocations) {
    await client
      .from('contract_visas')
      .where('uuid', visaUuid)
      .update({ allocated_visas: allocated })
  }

  const activityRows = candidates.flatMap((candidate) =>
    buildActivities(candidate).map((activity) => ({
      tenant_uuid: tenantUuid,
      candidate_uuid: candidate.uuid,
      performed_by_uuid: staff[Math.floor(Math.random() * staff.length)].uuid,
      activity_type: activity.type,
      description: activity.description,
      created_at: activity.date.toJSDate(),
      updated_at: activity.date.toJSDate(),
    }))
  )
  // Bulk insert: a few hundred rows per tenant would otherwise be one query each
  if (activityRows.length) await client.table('candidate_activities').multiInsert(activityRows)

  const toRow = (entry: LedgerEntry) => ({
    tenant_uuid: tenantUuid,
    candidate_uuid: entry.candidateUuid ?? null,
    agent_uuid: entry.agentUuid ?? null,
    recorded_by_uuid: staff[Math.floor(Math.random() * staff.length)].uuid,
    kind: entry.kind,
    amount: entry.amount,
    description: entry.description ?? null,
    method: entry.method ?? null,
    reference: entry.reference ?? null,
    paid_on: entry.date.toSQLDate(),
    due_on: entry.dueOn?.toSQLDate() ?? null,
    created_at: entry.date.toJSDate(),
    updated_at: entry.date.toJSDate(),
  })
  const paymentRows = candidates
    .filter((candidate) => candidate.billedTo === BILLED_TO.candidate)
    .flatMap((candidate) =>
      buildPayments(candidate).map((entry) => toRow({ ...entry, candidateUuid: candidate.uuid }))
    )
  for (const agent of agents) {
    const billed = candidates.filter(
      (candidate) => candidate.agentUuid === agent.uuid && candidate.billedTo === BILLED_TO.agent
    )
    paymentRows.push(...buildAgentAccount(agent, billed).map(toRow))
  }
  if (paymentRows.length) await client.table('candidate_payments').multiInsert(paymentRows)
}

/**
 * One sample user per default role (`manager@<subdomain>.test` ...), plus a disabled user and
 * one without a role for trying out permissions. `withAdmin: false` skips the admin, for a
 * company that already has one. The password defaults to the factory's (`Password@123`, for
 * local seeds); public demo companies pass a random one, so nobody can guess their way in.
 */
export async function createSampleStaff(
  tenant: Tenant,
  roles: DefaultRoles,
  { withAdmin = true, password }: { withAdmin?: boolean; password?: string } = {}
) {
  const domain = `${tenant.subdomain}.test`
  const login = password ? { password } : {}

  const users: User[] = []
  for (const [key, role] of Object.entries(roles)) {
    if (key === 'admin' && !withAdmin) continue
    const roleName = DEFAULT_ROLES[key as keyof typeof DEFAULT_ROLES].name
    users.push(
      await UserFactory.merge({
        tenantUuid: tenant.uuid,
        roleUuid: role.uuid,
        fullName: `${roleName} User`,
        email: `${roleName.toLowerCase().replace(' ', '-')}@${domain}`,
        ...login,
      }).create()
    )
  }
  // Edge cases for testing login/permissions
  users.push(
    await UserFactory.merge({
      tenantUuid: tenant.uuid,
      roleUuid: roles.viewer.uuid,
      fullName: 'Disabled User',
      email: `disabled@${domain}`,
      ...login,
    })
      .apply('inactive')
      .create(),
    await UserFactory.merge({
      tenantUuid: tenant.uuid,
      roleUuid: null,
      fullName: 'No Role User',
      email: `no-role@${domain}`,
      ...login,
    }).create()
  )
  return users
}

/**
 * Moves a candidate through the pipeline (medical → e-number → dropbox → visa → flight) with a
 * realistic drop-off at each step, so dashboards and charts have meaningful data.
 */
function applyPipelineProgress(candidate: Candidate, faker: Faker) {
  const now = DateTime.now()
  let date = DateTime.fromJSDate(faker.date.recent({ days: 180 }))
  candidate.createdAt = date

  // Returns null when the next step would be in the future, i.e. it hasn't happened yet
  const nextStep = (minDays = 2, maxDays = 14) => {
    date = date.plus({ days: faker.number.int({ min: minDays, max: maxDays }) })
    return date <= now ? date : null
  }
  const reached = (probability: number) => faker.datatype.boolean({ probability })

  if (!reached(0.85)) return
  candidate.stage = CANDIDATE_STAGE.medical
  const medicalDate = nextStep()
  if (!medicalDate) return
  candidate.medicalDate = medicalDate
  if (reached(0.1)) {
    candidate.medicalStatus = CANDIDATE_MEDICAL_STATUS.unfit
    return
  }
  candidate.medicalStatus = CANDIDATE_MEDICAL_STATUS.fit

  if (!reached(0.85)) return
  candidate.stage = CANDIDATE_STAGE.eNumber
  const eNumberDate = nextStep()
  if (!eNumberDate) return
  candidate.eNumberApplicationDate = eNumberDate
  if (!reached(0.9)) return
  candidate.eNumber = `E-${faker.string.numeric(8)}`

  if (!reached(0.85)) return
  candidate.stage = CANDIDATE_STAGE.dropbox
  const dropboxDate = nextStep()
  if (!dropboxDate) return
  candidate.dropboxSubmissionDate = dropboxDate

  if (!reached(0.85)) return
  candidate.stage = CANDIDATE_STAGE.visa
  const visaDate = nextStep(7, 21)
  if (!visaDate) return
  if (reached(0.07)) {
    candidate.visaStatus = CANDIDATE_VISA_STATUS.rejected
    return
  }
  candidate.visaStatus = CANDIDATE_VISA_STATUS.issued
  candidate.visaIssuedDate = visaDate

  if (!reached(0.85)) return
  candidate.stage = CANDIDATE_STAGE.protector
  const protectorDate = nextStep(2, 7)
  if (!protectorDate) return
  candidate.protectorDate = protectorDate
  candidate.protectorRegistrationNumber = `PE-${faker.string.numeric(7)}`
  candidate.insurancePolicyNumber = `SLIC-${faker.string.numeric(8)}`

  if (!reached(0.85)) return
  candidate.stage = CANDIDATE_STAGE.ticketed
  // Flights can be booked in the future
  const flightDate = date.plus({ days: faker.number.int({ min: 3, max: 20 }) })
  candidate.flightDate = flightDate
  candidate.flightNumber = `${faker.helpers.arrayElement(['PK', 'SV', 'EK', 'QR', 'G9'])}${faker.string.numeric(3)}`
  if (flightDate <= now) {
    candidate.fileDeliveredDate = flightDate.minus({ days: 2 })
    candidate.stage = CANDIDATE_STAGE.departed
  }
}

function buildActivities(candidate: Candidate) {
  const activities: { type: CandidateActivityType; description: string; date: DateTime }[] = [
    {
      type: CANDIDATE_ACTIVITY.created,
      description: 'Candidate registered',
      date: candidate.createdAt,
    },
  ]
  const add = (type: CandidateActivityType, description: string, date: DateTime | null) => {
    if (date) activities.push({ type, description, date })
  }

  if (candidate.medicalStatus === CANDIDATE_MEDICAL_STATUS.fit) {
    add(CANDIDATE_ACTIVITY.medicalFit, 'Medical result: fit', candidate.medicalDate)
  }
  if (candidate.medicalStatus === CANDIDATE_MEDICAL_STATUS.unfit) {
    add(CANDIDATE_ACTIVITY.medicalUnfit, 'Medical result: unfit', candidate.medicalDate)
  }
  if (candidate.eNumber) {
    add(
      CANDIDATE_ACTIVITY.eNumberIssued,
      `E-Number ${candidate.eNumber} issued`,
      candidate.eNumberApplicationDate
    )
  }
  add(
    CANDIDATE_ACTIVITY.dropboxSubmitted,
    'Documents submitted to dropbox',
    candidate.dropboxSubmissionDate
  )
  add(CANDIDATE_ACTIVITY.visaIssued, 'Visa issued', candidate.visaIssuedDate)
  add(CANDIDATE_ACTIVITY.protectorStamped, 'Protector stamp done', candidate.protectorDate)
  if (candidate.flightDate) {
    add(
      CANDIDATE_ACTIVITY.flightBooked,
      `Flight ${candidate.flightNumber} booked`,
      candidate.protectorDate ?? candidate.visaIssuedDate ?? candidate.flightDate
    )
  }
  if (candidate.stage === CANDIDATE_STAGE.departed) {
    add(CANDIDATE_ACTIVITY.departed, 'Candidate departed', candidate.flightDate)
  }
  return activities
}

type LedgerEntry = {
  kind: PaymentKind
  amount: number
  date: DateTime
  dueOn?: DateTime
  description?: string
  method?: PaymentMethod
  reference?: string
  candidateUuid?: Candidate['uuid']
  agentUuid?: Agent['uuid']
}

/**
 * An agent's account: their agreed fee and the medical fee for each candidate, then
 * instalments. Some agents keep up, others fall behind, so overdue amounts show up.
 */
function buildAgentAccount(agent: Agent, candidates: Candidate[]) {
  const today = DateTime.now()
  const fee = agent.candidateFee ?? 150_000
  const entries: LedgerEntry[] = []
  // Payments are sized from these, so charges dated in the future are left out up front
  const charge = (candidate: Candidate, amount: number, date: DateTime, description: string) =>
    date <= today &&
    entries.push({
      kind: PAYMENT_KIND.charge,
      amount,
      date,
      dueOn: date.plus({ days: agent.paymentTermsDays }),
      description,
      candidateUuid: candidate.uuid,
      agentUuid: agent.uuid,
    })
  for (const candidate of candidates) {
    charge(candidate, fee, candidate.createdAt, 'Service fee')
    if (candidate.medicalDate) charge(candidate, 18_000, candidate.medicalDate, 'Medical fee')
  }
  const charged = entries.reduce((sum, entry) => sum + entry.amount, 0)
  if (!charged) return entries

  // How much of what they owe this agent has paid so far
  const share = [0.95, 0.8, 0.6, 0.35][Math.floor(Math.random() * 4)]
  let toPay = Math.round((charged * share) / 10_000) * 10_000
  const first = entries.reduce((min, entry) => (entry.date < min ? entry.date : min), today)
  const days = Math.max(1, Math.floor(today.diff(first, 'days').days))
  const methods = [PAYMENT_METHOD.bankTransfer, PAYMENT_METHOD.cash, PAYMENT_METHOD.cheque]
  for (let instalment = 1; toPay > 0; instalment++) {
    const amount = Math.min(toPay, (3 + Math.floor(Math.random() * 6)) * 10_000 * 5)
    const method = methods[Math.floor(Math.random() * methods.length)]
    entries.push({
      kind: PAYMENT_KIND.payment,
      amount,
      date: first.plus({ days: Math.min(days, Math.floor((days * instalment) / 8) + 5) }),
      method,
      reference:
        method === PAYMENT_METHOD.cash
          ? `R-${1000 + Math.floor(Math.random() * 9000)}`
          : `TX-${Math.floor(100000 + Math.random() * 900000)}`,
      agentUuid: agent.uuid,
    })
    toPay -= amount
  }
  // Money back for a candidate who failed their medical
  const unfit = candidates.find(
    (candidate) =>
      candidate.medicalStatus === CANDIDATE_MEDICAL_STATUS.unfit && candidate.medicalDate
  )
  if (unfit && Math.random() < 0.5) {
    entries.push({
      kind: PAYMENT_KIND.refund,
      amount: 50_000,
      date: unfit.medicalDate!.plus({ days: 7 }),
      method: PAYMENT_METHOD.bankTransfer,
      description: `Refund for ${unfit.name}, failed medical`,
      agentUuid: agent.uuid,
    })
  }
  return entries.filter((entry) => entry.date <= today)
}

/**
 * A realistic ledger: a service fee agreed at registration, a medical fee once they've had
 * the medical, then instalments that grow as the candidate gets closer to flying.
 */
function buildPayments(candidate: Candidate) {
  const entries: LedgerEntry[] = []
  const progress =
    CANDIDATE_STAGE_ORDER.indexOf(candidate.stage) / (CANDIDATE_STAGE_ORDER.length - 1)
  const serviceFee = (150 + Math.floor(Math.random() * 20) * 10) * 1000
  entries.push({
    kind: PAYMENT_KIND.charge,
    amount: serviceFee,
    date: candidate.createdAt,
    description: 'Service fee',
  })
  if (candidate.medicalDate) {
    entries.push({
      kind: PAYMENT_KIND.charge,
      amount: 18_000,
      date: candidate.medicalDate,
      description: 'Medical fee',
    })
  }

  const owed = entries.reduce((sum, entry) => sum + entry.amount, 0)
  const paidShare = candidate.stage === CANDIDATE_STAGE.departed ? 1 : Math.min(1, progress + 0.15)
  let toPay = Math.round((owed * paidShare) / 1000) * 1000
  const methods = Object.values(PAYMENT_METHOD)
  for (let instalment = 0; toPay > 0 && instalment < 3; instalment++) {
    const amount = instalment === 2 ? toPay : Math.round((toPay * 0.5) / 1000) * 1000 || toPay
    const method = methods[Math.floor(Math.random() * methods.length)]
    entries.push({
      kind: PAYMENT_KIND.payment,
      amount,
      date: candidate.createdAt.plus({ days: 3 + instalment * 20 }),
      method,
      reference:
        method === PAYMENT_METHOD.cash ? `R-${1000 + Math.floor(Math.random() * 9000)}` : undefined,
    })
    toPay -= amount
  }
  // A few candidates got part of their money back after a failed medical
  if (candidate.medicalStatus === CANDIDATE_MEDICAL_STATUS.unfit && Math.random() < 0.5) {
    entries.push({
      kind: PAYMENT_KIND.refund,
      amount: 50_000,
      date: (candidate.medicalDate ?? candidate.createdAt).plus({ days: 5 }),
      method: PAYMENT_METHOD.bankTransfer,
      description: 'Refund after failed medical',
    })
  }
  const today = DateTime.now()
  return entries.filter((entry) => entry.date <= today)
}
