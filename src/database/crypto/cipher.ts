import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 12
const AUTH_TAG_LENGTH = 16
const KEY_LENGTH = 32
const PREFIX = 'v1:'

export interface SecretCipher {
  encrypt(plainText: string): string
  decrypt(payload: string): string
}

export function generateEncryptionKey(): Buffer {
  return randomBytes(KEY_LENGTH)
}

export function createCipher(key: Buffer): SecretCipher {
  if (key.length !== KEY_LENGTH) {
    throw new Error('La clave de cifrado debe tener 32 bytes.')
  }

  return {
    encrypt(plainText: string): string {
      const iv = randomBytes(IV_LENGTH)
      const cipher = createCipheriv(ALGORITHM, key, iv)
      const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()])
      const authTag = cipher.getAuthTag()
      return PREFIX + Buffer.concat([iv, authTag, encrypted]).toString('base64')
    },
    decrypt(payload: string): string {
      if (!payload.startsWith(PREFIX)) {
        throw new Error('Formato de dato cifrado no reconocido.')
      }
      const raw = Buffer.from(payload.slice(PREFIX.length), 'base64')
      const iv = raw.subarray(0, IV_LENGTH)
      const authTag = raw.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH)
      const encrypted = raw.subarray(IV_LENGTH + AUTH_TAG_LENGTH)
      const decipher = createDecipheriv(ALGORITHM, key, iv)
      decipher.setAuthTag(authTag)
      return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8')
    }
  }
}
