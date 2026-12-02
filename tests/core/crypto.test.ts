import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createCipher, generateEncryptionKey } from '@database/crypto/cipher'
import {
  FileKeyProvider,
  type SafeStorageLike
} from '@database/crypto/key-store'
import { createNoopLogger } from '@core/logger'

describe('cifrado de datos sensibles', () => {
  it('cifra y descifra extremo a extremo', () => {
    const cipher = createCipher(generateEncryptionKey())
    const encrypted = cipher.encrypt('Ana Pérez · 12345678Z')
    expect(encrypted.startsWith('v1:')).toBe(true)
    expect(encrypted).not.toContain('Ana')
    expect(cipher.decrypt(encrypted)).toBe('Ana Pérez · 12345678Z')
  })

  it('detecta manipulaciones del contenido cifrado', () => {
    const cipher = createCipher(generateEncryptionKey())
    const encrypted = cipher.encrypt('dato sensible')
    const raw = Buffer.from(encrypted.slice(3), 'base64')
    raw[raw.length - 1] = raw[raw.length - 1] ^ 0xff
    const tampered = `v1:${raw.toString('base64')}`
    expect(() => cipher.decrypt(tampered)).toThrow()
  })

  it('genera una clave local reutilizable sin almacén seguro', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'citaradar-key-'))
    try {
      const file = join(dir, 'encryption.key')
      const provider = new FileKeyProvider(file, null, createNoopLogger())
      const first = provider.getKey()
      const second = new FileKeyProvider(file, null, createNoopLogger()).getKey()
      expect(first.equals(second)).toBe(true)
      expect(first.length).toBe(32)

      const stored = JSON.parse(await readFile(file, 'utf8')) as {
        protected: boolean
      }
      expect(stored.protected).toBe(false)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('protege la clave cuando hay almacén seguro disponible', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'citaradar-key-'))
    try {
      const safeStorage: SafeStorageLike = {
        isEncryptionAvailable: () => true,
        encryptString: (value) => Buffer.from(`mock:${value}`, 'utf8'),
        decryptString: (value) =>
          value.toString('utf8').replace(/^mock:/, '')
      }
      const file = join(dir, 'encryption.key')
      const key = new FileKeyProvider(file, safeStorage, createNoopLogger()).getKey()

      const stored = JSON.parse(await readFile(file, 'utf8')) as {
        protected: boolean
        data: string
      }
      expect(stored.protected).toBe(true)
      expect(Buffer.from(stored.data, 'base64').toString('utf8').startsWith('mock:')).toBe(true)

      const reloaded = new FileKeyProvider(file, safeStorage, createNoopLogger()).getKey()
      expect(reloaded.equals(key)).toBe(true)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
