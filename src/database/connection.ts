import Database from 'better-sqlite3'
import { migrate } from './schema'

export type AppDatabase = Database.Database

export function createDatabase(filename: string): AppDatabase {
  const db = new Database(filename)
  db.pragma('foreign_keys = ON')
  if (filename !== ':memory:') {
    db.pragma('journal_mode = WAL')
    db.pragma('synchronous = NORMAL')
  }
  migrate(db)
  return db
}
