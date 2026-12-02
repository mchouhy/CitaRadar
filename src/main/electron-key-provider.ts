import { join } from 'node:path'
import { app, safeStorage } from 'electron'
import type { Logger } from '@core/logger'
import { FileKeyProvider, type KeyProvider, type SafeStorageLike } from '@database/crypto/key-store'

export function createElectronKeyProvider(logger: Logger): KeyProvider {
  const safeStorageLike: SafeStorageLike = {
    isEncryptionAvailable: () => {
      try {
        return safeStorage.isEncryptionAvailable()
      } catch {
        return false
      }
    },
    encryptString: (plainText) => safeStorage.encryptString(plainText),
    decryptString: (encrypted) => safeStorage.decryptString(encrypted)
  }

  return new FileKeyProvider(
    join(app.getPath('userData'), 'secrets', 'encryption.key'),
    safeStorageLike,
    logger
  )
}
