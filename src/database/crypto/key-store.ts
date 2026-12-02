import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { Logger } from '@core/logger'
import { generateEncryptionKey } from './cipher'

export interface SafeStorageLike {
  isEncryptionAvailable(): boolean
  encryptString(plainText: string): Buffer
  decryptString(encrypted: Buffer): string
}

export interface KeyProvider {
  getKey(): Buffer
}

interface KeyFile {
  version: 1
  protected: boolean
  data: string
}

export class FileKeyProvider implements KeyProvider {
  private cached: Buffer | null = null

  constructor(
    private readonly filePath: string,
    private readonly safeStorage: SafeStorageLike | null,
    private readonly logger: Logger
  ) {}

  getKey(): Buffer {
    if (this.cached) return this.cached

    if (existsSync(this.filePath)) {
      this.cached = this.readKey()
      return this.cached
    }

    const key = generateEncryptionKey()
    this.writeKey(key)
    this.cached = key
    return key
  }

  private readKey(): Buffer {
    const raw = readFileSync(this.filePath, 'utf8')
    const parsed = JSON.parse(raw) as KeyFile

    if (parsed.protected) {
      if (!this.safeStorage?.isEncryptionAvailable()) {
        throw new Error(
          'La clave de cifrado está protegida por el sistema, pero el almacén seguro no está disponible.'
        )
      }
      const decrypted = this.safeStorage.decryptString(Buffer.from(parsed.data, 'base64'))
      return Buffer.from(decrypted, 'base64')
    }

    this.logger.warn('La clave de cifrado local no está protegida por el sistema operativo.')
    return Buffer.from(parsed.data, 'base64')
  }

  private writeKey(key: Buffer): void {
    mkdirSync(dirname(this.filePath), { recursive: true })

    const canProtect = this.safeStorage?.isEncryptionAvailable() ?? false
    const keyBase64 = key.toString('base64')
    const payload: KeyFile = canProtect
      ? {
          version: 1,
          protected: true,
          data: this.safeStorage!.encryptString(keyBase64).toString('base64')
        }
      : { version: 1, protected: false, data: keyBase64 }

    writeFileSync(this.filePath, JSON.stringify(payload), { mode: 0o600 })

    if (!canProtect) {
      this.logger.warn(
        'El almacén seguro del sistema no está disponible; la clave se guarda en un archivo local restringido.'
      )
    }
  }
}
