import type { AppDatabase } from './connection'

export function migrate(db: AppDatabase): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS applicants (
      id TEXT PRIMARY KEY,
      full_name_enc TEXT NOT NULL,
      document_type TEXT NOT NULL,
      document_number_enc TEXT NOT NULL,
      birth_year INTEGER NOT NULL,
      nationality_code TEXT NOT NULL,
      nationality_label_enc TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS monitorings (
      id TEXT PRIMARY KEY,
      applicant_id TEXT NOT NULL,
      procedure_id TEXT NOT NULL,
      office_value TEXT NOT NULL,
      interval_seconds INTEGER NOT NULL,
      status TEXT NOT NULL,
      last_check_at TEXT,
      last_outcome TEXT,
      last_error TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (applicant_id) REFERENCES applicants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS checks (
      id TEXT PRIMARY KEY,
      monitoring_id TEXT NOT NULL,
      outcome TEXT NOT NULL,
      started_at TEXT NOT NULL,
      finished_at TEXT NOT NULL,
      message TEXT NOT NULL,
      url TEXT,
      stage TEXT,
      screenshot_path TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (monitoring_id) REFERENCES monitorings(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS procedures (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      province TEXT NOT NULL,
      organism TEXT NOT NULL,
      procedure_name TEXT NOT NULL,
      procedure_code TEXT NOT NULL,
      default_office_value TEXT NOT NULL,
      default_office_label TEXT NOT NULL,
      required_fields_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_monitorings_applicant ON monitorings(applicant_id);
    CREATE INDEX IF NOT EXISTS idx_checks_monitoring ON checks(monitoring_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_checks_created ON checks(created_at DESC);
  `)
}
