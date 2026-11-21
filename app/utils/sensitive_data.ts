import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto'
import encryption from '@adonisjs/core/services/encryption'
import env from '#start/env'

/**
 * Protection for personal data at rest (passport and CNIC numbers, phone numbers, uploaded
 * scans). If the database or the storage folder is ever copied (a leaked backup, a stolen
 * disk, SQL injection), this data is unreadable without APP_KEY.
 *
 * APP_KEY is the only secret. Losing it makes this data unrecoverable, so it must be backed up
 * separately from the database. Purpose-specific keys are derived from it, so a hash can never
 * be used to decrypt and a file key can never decrypt a field.
 */
const deriveKey = (purpose: string) =>
  Buffer.from(hkdfSync('sha256', env.get('APP_KEY'), '', `ets:${purpose}:v1`, 32))

const lookupKey = deriveKey('lookup')
const fileKey = deriveKey('file')

/**
 * Encrypts a field for storage (AES-256-GCM, a different result every time)
 */
export const encryptField = (value: string | null) =>
  value === null || value === undefined ? value : encryption.encrypt(value)

/**
 * Decrypts a stored field. Returns null when it can't be read (wrong key or tampered value).
 */
export const decryptField = (value: string | null) =>
  value === null || value === undefined ? value : encryption.decrypt<string>(value)

/**
 * Lucid column options for an encrypted field
 * @example `@column(encrypted) declare passportNumber: string`
 */
export const encrypted = { prepare: encryptField, consume: decryptField }

/**
 * Keyed hash of a value, the same every time, stored next to the encrypted field. It lets the
 * database find an exact match ("is this passport already registered?") and enforce uniqueness
 * without being able to read the value. Spaces, dashes and letter case are ignored, so
 * "35202-1234567-1" and "3520212345671" match.
 */
export const lookupHash = (value: string) =>
  createHmac('sha256', lookupKey)
    .update(value.replace(/[^\p{L}\p{N}]/gu, '').toUpperCase())
    .digest('base64url')

const IV_LENGTH = 12
const TAG_LENGTH = 16

/**
 * Encrypts a file's contents (AES-256-GCM). The result is IV + auth tag + ciphertext, so the
 * file on disk or in a bucket is useless on its own, whichever storage it lives on.
 */
export function encryptFile(contents: Buffer) {
  const iv = randomBytes(IV_LENGTH)
  const cipher = createCipheriv('aes-256-gcm', fileKey, iv)
  const ciphertext = Buffer.concat([cipher.update(contents), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext])
}

/**
 * Decrypts a file written by `encryptFile`. Throws when the file was altered or the key is wrong.
 */
export function decryptFile(stored: Buffer) {
  const iv = stored.subarray(0, IV_LENGTH)
  const tag = stored.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH)
  const decipher = createDecipheriv('aes-256-gcm', fileKey, iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(stored.subarray(IV_LENGTH + TAG_LENGTH)), decipher.final()])
}
