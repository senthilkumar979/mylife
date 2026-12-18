import type { SQLiteDatabase } from "expo-sqlite";

export const DATABASE_VERSION = 15;

export async function migrateDbIfNeeded(db: SQLiteDatabase): Promise<void> {
  const result = await db.getFirstAsync<{ user_version: number }>(
    "PRAGMA user_version"
  );
  const currentVersion = result?.user_version ?? 0;

  if (currentVersion >= DATABASE_VERSION) {
    return;
  }

  await db.execAsync("PRAGMA foreign_keys = ON;");

  await db.withTransactionAsync(async () => {
    if (currentVersion < 1) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS app_meta (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS quick_captures (
          id TEXT PRIMARY KEY NOT NULL,
          content TEXT NOT NULL,
          type TEXT NOT NULL DEFAULT 'thought'
            CHECK (type IN ('idea', 'thought', 'quote', 'task', 'bookNote')),
          captured_at TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'inbox'
            CHECK (status IN ('inbox', 'processed', 'archived'))
        );

        INSERT OR REPLACE INTO app_meta (key, value)
        VALUES ('database_version', '1');
      `);
    }

    if (currentVersion < 2) {
      await db.execAsync(`
        CREATE INDEX IF NOT EXISTS idx_quick_captures_status_captured_at
          ON quick_captures(status, captured_at DESC);

        CREATE INDEX IF NOT EXISTS idx_quick_captures_type_captured_at
          ON quick_captures(type, captured_at DESC);

        INSERT OR REPLACE INTO app_meta (key, value)
        VALUES ('database_version', '2');
      `);
    }

    if (currentVersion < 3) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS routines (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          description TEXT,
          category TEXT,
          daily_target INTEGER NOT NULL DEFAULT 1
            CHECK (daily_target >= 1 AND daily_target <= 100),
          is_active INTEGER NOT NULL DEFAULT 1
            CHECK (is_active IN (0, 1)),
          start_date TEXT,
          end_date TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
        );

        CREATE TABLE IF NOT EXISTS routine_schedules (
          id TEXT PRIMARY KEY NOT NULL,
          routine_id TEXT NOT NULL
            REFERENCES routines(id) ON DELETE CASCADE,
          local_time TEXT NOT NULL
            CHECK (
              length(local_time) = 5
              AND local_time GLOB '[0-2][0-9]:[0-5][0-9]'
              AND substr(local_time, 1, 2) BETWEEN '00' AND '23'
            ),
          weekdays_mask INTEGER NOT NULL DEFAULT 127
            CHECK (weekdays_mask >= 1 AND weekdays_mask <= 127),
          created_at TEXT NOT NULL,
          UNIQUE (routine_id, local_time, weekdays_mask)
        );

        CREATE TABLE IF NOT EXISTS routine_completions (
          id TEXT PRIMARY KEY NOT NULL,
          routine_id TEXT NOT NULL
            REFERENCES routines(id) ON DELETE CASCADE,
          local_date TEXT NOT NULL,
          completed_at TEXT NOT NULL,
          note TEXT,
          created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_routines_active_name
          ON routines(is_active, name);

        CREATE INDEX IF NOT EXISTS idx_routine_schedules_routine
          ON routine_schedules(routine_id, local_time);

        CREATE INDEX IF NOT EXISTS idx_routine_completions_routine_date
          ON routine_completions(routine_id, local_date);

        CREATE INDEX IF NOT EXISTS idx_routine_completions_date
          ON routine_completions(local_date);

        INSERT OR REPLACE INTO app_meta (key, value)
        VALUES ('database_version', '3');
      `);
    }

    if (currentVersion < 4) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS books (
          id TEXT PRIMARY KEY NOT NULL,
          title TEXT NOT NULL,
          author TEXT,
          total_pages INTEGER CHECK (total_pages IS NULL OR total_pages > 0),
          current_page INTEGER NOT NULL DEFAULT 0 CHECK (current_page >= 0),
          genre TEXT,
          language TEXT,
          isbn TEXT,
          status TEXT NOT NULL DEFAULT 'to_read'
            CHECK (status IN ('to_read', 'reading', 'completed', 'paused')),
          rating INTEGER CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
          started_on TEXT,
          completed_on TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          CHECK (total_pages IS NULL OR current_page <= total_pages)
        );

        CREATE TABLE IF NOT EXISTS reading_sessions (
          id TEXT PRIMARY KEY NOT NULL,
          book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
          session_date TEXT NOT NULL,
          start_page INTEGER,
          end_page INTEGER,
          pages_read INTEGER NOT NULL CHECK (pages_read >= 0),
          duration_minutes INTEGER CHECK (duration_minutes IS NULL OR duration_minutes >= 0),
          note TEXT,
          created_at TEXT NOT NULL,
          CHECK (start_page IS NULL OR start_page >= 0),
          CHECK (end_page IS NULL OR end_page >= 0),
          CHECK (end_page IS NULL OR start_page IS NULL OR end_page >= start_page)
        );

        CREATE TABLE IF NOT EXISTS book_journal_entries (
          id TEXT PRIMARY KEY NOT NULL,
          book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
          type TEXT NOT NULL CHECK (type IN ('note', 'quote', 'character', 'lesson', 'observation', 'summary')),
          content TEXT NOT NULL,
          page_reference TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_books_status_updated
          ON books(status, updated_at DESC);
        CREATE INDEX IF NOT EXISTS idx_reading_sessions_book_date
          ON reading_sessions(book_id, session_date DESC);
        CREATE INDEX IF NOT EXISTS idx_book_journal_book_type
          ON book_journal_entries(book_id, type, created_at DESC);

        INSERT OR REPLACE INTO app_meta (key, value)
        VALUES ('database_version', '4');
      `);
    }

    if (currentVersion < 5) {
      await db.execAsync(`ALTER TABLE books ADD COLUMN cover_path TEXT; INSERT OR REPLACE INTO app_meta (key, value) VALUES ('database_version', '5');`);
    }

    if (currentVersion < 6) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS expense_categories (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
          is_builtin INTEGER NOT NULL DEFAULT 0 CHECK (is_builtin IN (0, 1)),
          is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE (name COLLATE NOCASE, type)
        );

        CREATE TABLE IF NOT EXISTS expense_transactions (
          id TEXT PRIMARY KEY NOT NULL,
          type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
          amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
          currency TEXT NOT NULL CHECK (currency IN ('EUR', 'INR')),
          category_id TEXT REFERENCES expense_categories(id) ON DELETE SET NULL,
          description TEXT,
          occurred_on TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_expense_transactions_date
          ON expense_transactions(occurred_on DESC, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_expense_transactions_type_date
          ON expense_transactions(type, occurred_on DESC);
        CREATE INDEX IF NOT EXISTS idx_expense_transactions_category_date
          ON expense_transactions(category_id, occurred_on DESC);

        INSERT OR IGNORE INTO expense_categories
          (id, name, type, is_builtin, is_archived, created_at, updated_at)
        VALUES
          ('builtin-expense-food', 'Food', 'expense', 1, 0, datetime('now'), datetime('now')),
          ('builtin-expense-transport', 'Transport', 'expense', 1, 0, datetime('now'), datetime('now')),
          ('builtin-expense-home', 'Home', 'expense', 1, 0, datetime('now'), datetime('now')),
          ('builtin-expense-health', 'Health', 'expense', 1, 0, datetime('now'), datetime('now')),
          ('builtin-expense-shopping', 'Shopping', 'expense', 1, 0, datetime('now'), datetime('now')),
          ('builtin-expense-other', 'Other', 'expense', 1, 0, datetime('now'), datetime('now')),
          ('builtin-income-salary', 'Salary', 'income', 1, 0, datetime('now'), datetime('now')),
          ('builtin-income-gift', 'Gift', 'income', 1, 0, datetime('now'), datetime('now')),
          ('builtin-income-other', 'Other', 'income', 1, 0, datetime('now'), datetime('now'));

        INSERT OR REPLACE INTO app_meta (key, value)
        VALUES ('database_version', '6');
      `);
    }

    if (currentVersion < 7) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS expense_budgets (
          id TEXT PRIMARY KEY NOT NULL,
          category_id TEXT NOT NULL REFERENCES expense_categories(id) ON DELETE CASCADE,
          currency TEXT NOT NULL CHECK (currency IN ('EUR', 'INR')),
          month TEXT NOT NULL CHECK (length(month) = 7 AND month GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'),
          amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE (category_id, currency, month)
        );
        CREATE INDEX IF NOT EXISTS idx_expense_budgets_month_currency
          ON expense_budgets(month, currency);
        INSERT OR REPLACE INTO app_meta (key, value)
        VALUES ('database_version', '7');
      `);
    }

    if (currentVersion < 8) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS quick_tasks (
          id TEXT PRIMARY KEY NOT NULL,
          title TEXT NOT NULL CHECK (length(trim(title)) > 0),
          due_date TEXT,
          priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high')),
          is_completed INTEGER NOT NULL DEFAULT 0 CHECK (is_completed IN (0, 1)),
          completed_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_quick_tasks_status_due
          ON quick_tasks(is_completed, due_date, created_at DESC);
        INSERT OR REPLACE INTO app_meta (key, value) VALUES ('database_version', '8');
      `);
    }

    if (currentVersion < 9) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS wisdom_items (
          id TEXT PRIMARY KEY NOT NULL,
          kind TEXT NOT NULL CHECK (kind IN ('quote', 'lesson', 'thirukkural')),
          content TEXT NOT NULL CHECK (length(trim(content)) > 0),
          source_title TEXT,
          source_author TEXT,
          language TEXT NOT NULL DEFAULT 'en',
          translation TEXT,
          explanation TEXT,
          book_id TEXT REFERENCES books(id) ON DELETE SET NULL,
          is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_wisdom_items_favorite_updated
          ON wisdom_items(is_favorite, updated_at DESC);
        CREATE INDEX IF NOT EXISTS idx_wisdom_items_kind_updated
          ON wisdom_items(kind, updated_at DESC);
        CREATE INDEX IF NOT EXISTS idx_wisdom_items_book
          ON wisdom_items(book_id);
        INSERT OR REPLACE INTO app_meta (key, value)
        VALUES ('database_version', '9');
      `);
    }

    if (currentVersion < 10) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS personal_milestones (
          id TEXT PRIMARY KEY NOT NULL,
          title TEXT NOT NULL CHECK (length(trim(title)) > 0),
          description TEXT,
          category TEXT NOT NULL DEFAULT 'personal'
            CHECK (category IN ('personal', 'family', 'learning', 'career', 'health', 'finance', 'other')),
          target_date TEXT,
          progress INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
          status TEXT NOT NULL DEFAULT 'active'
            CHECK (status IN ('active', 'completed', 'paused', 'cancelled')),
          completed_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_milestones_status_target
          ON personal_milestones(status, target_date);
        CREATE INDEX IF NOT EXISTS idx_milestones_updated
          ON personal_milestones(updated_at DESC);
        INSERT OR REPLACE INTO app_meta (key, value)
        VALUES ('database_version', '10');
      `);
    }

    if (currentVersion < 11) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS daily_reflections (
          local_date TEXT PRIMARY KEY NOT NULL
            CHECK (length(local_date) = 10 AND local_date GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
          went_well TEXT NOT NULL DEFAULT '',
          improve TEXT NOT NULL DEFAULT '',
          learned TEXT NOT NULL DEFAULT '',
          notes TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS today_priorities (
          task_id TEXT PRIMARY KEY NOT NULL
            REFERENCES quick_tasks(id) ON DELETE CASCADE,
          local_date TEXT NOT NULL
            CHECK (length(local_date) = 10 AND local_date GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_today_priorities_date
          ON today_priorities(local_date, sort_order);

        INSERT OR REPLACE INTO app_meta (key, value)
        VALUES ('database_version', '11');
      `);
    }

    if (currentVersion < 12) {
      await db.execAsync(`
        ALTER TABLE quick_tasks ADD COLUMN description TEXT;
        ALTER TABLE quick_captures ADD COLUMN converted_task_id TEXT
          REFERENCES quick_tasks(id) ON DELETE SET NULL;
        ALTER TABLE quick_captures ADD COLUMN converted_kind TEXT
          CHECK (converted_kind IS NULL OR converted_kind IN ('task', 'note', 'readingIdea'));

        CREATE TABLE IF NOT EXISTS routine_day_marks (
          routine_id TEXT NOT NULL
            REFERENCES routines(id) ON DELETE CASCADE,
          local_date TEXT NOT NULL
            CHECK (length(local_date) = 10 AND local_date GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
          mark TEXT NOT NULL CHECK (mark IN ('rest', 'skipped')),
          note TEXT,
          created_at TEXT NOT NULL,
          PRIMARY KEY (routine_id, local_date)
        );

        INSERT OR REPLACE INTO app_meta (key, value)
        VALUES ('database_version', '12');
      `);
    }

    if (currentVersion < 13) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS backup_history (
          id TEXT PRIMARY KEY NOT NULL,
          created_at TEXT NOT NULL,
          local_date TEXT NOT NULL,
          file_name TEXT NOT NULL UNIQUE,
          size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
          kind TEXT NOT NULL CHECK (kind IN ('daily'))
        );
        CREATE INDEX IF NOT EXISTS idx_backup_history_created
          ON backup_history(kind, created_at DESC);
        CREATE TABLE IF NOT EXISTS backup_state (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );
        INSERT OR REPLACE INTO app_meta (key, value)
        VALUES ('database_version', '13');
      `);
    }

    if (currentVersion < 14) {
      // Repair feature schema even when an older build or imported database has
      // an incorrect user_version. Version numbers alone are not proof that the
      // expected columns and tables actually exist.
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS quick_captures (
          id TEXT PRIMARY KEY NOT NULL,
          content TEXT NOT NULL,
          type TEXT NOT NULL DEFAULT 'thought'
            CHECK (type IN ('idea', 'thought', 'quote', 'task', 'bookNote')),
          captured_at TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'inbox'
            CHECK (status IN ('inbox', 'processed', 'archived'))
        );

        CREATE TABLE IF NOT EXISTS routine_day_marks (
          routine_id TEXT NOT NULL
            REFERENCES routines(id) ON DELETE CASCADE,
          local_date TEXT NOT NULL
            CHECK (length(local_date) = 10 AND local_date GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
          mark TEXT NOT NULL CHECK (mark IN ('rest', 'skipped')),
          note TEXT,
          created_at TEXT NOT NULL,
          PRIMARY KEY (routine_id, local_date)
        );
      `);

      const captureColumns = await db.getAllAsync<{ name: string }>(
        "PRAGMA table_info(quick_captures)"
      );
      const captureColumnNames = new Set(captureColumns.map(column => column.name));
      if (!captureColumnNames.has("converted_task_id")) {
        await db.execAsync(`
          ALTER TABLE quick_captures ADD COLUMN converted_task_id TEXT
            REFERENCES quick_tasks(id) ON DELETE SET NULL;
        `);
      }
      if (!captureColumnNames.has("converted_kind")) {
        await db.execAsync(`
          ALTER TABLE quick_captures ADD COLUMN converted_kind TEXT
            CHECK (converted_kind IS NULL OR converted_kind IN ('task', 'note', 'readingIdea'));
        `);
      }

      const taskColumns = await db.getAllAsync<{ name: string }>(
        "PRAGMA table_info(quick_tasks)"
      );
      if (!taskColumns.some(column => column.name === "description")) {
        await db.execAsync("ALTER TABLE quick_tasks ADD COLUMN description TEXT;");
      }

      await db.execAsync(`
        INSERT OR REPLACE INTO app_meta (key, value)
        VALUES ('database_version', '14');
      `);
    }

    if (currentVersion < 15) {
      // Full idempotent schema reconciliation. Older builds may have advanced
      // user_version even though one or more feature tables were never created.
      // CREATE TABLE IF NOT EXISTS repairs missing tables without touching rows
      // in tables that already exist.
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS quick_captures (
          id TEXT PRIMARY KEY NOT NULL,
          content TEXT NOT NULL,
          type TEXT NOT NULL DEFAULT 'thought'
            CHECK (type IN ('idea', 'thought', 'quote', 'task', 'bookNote')),
          captured_at TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'inbox'
            CHECK (status IN ('inbox', 'processed', 'archived'))
        );

        CREATE TABLE IF NOT EXISTS routines (
          id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, description TEXT,
          category TEXT, daily_target INTEGER NOT NULL DEFAULT 1
            CHECK (daily_target >= 1 AND daily_target <= 100),
          is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
          start_date TEXT, end_date TEXT, created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
        );
        CREATE TABLE IF NOT EXISTS routine_schedules (
          id TEXT PRIMARY KEY NOT NULL,
          routine_id TEXT NOT NULL REFERENCES routines(id) ON DELETE CASCADE,
          local_time TEXT NOT NULL,
          weekdays_mask INTEGER NOT NULL DEFAULT 127
            CHECK (weekdays_mask >= 1 AND weekdays_mask <= 127),
          created_at TEXT NOT NULL, UNIQUE (routine_id, local_time, weekdays_mask)
        );
        CREATE TABLE IF NOT EXISTS routine_completions (
          id TEXT PRIMARY KEY NOT NULL,
          routine_id TEXT NOT NULL REFERENCES routines(id) ON DELETE CASCADE,
          local_date TEXT NOT NULL, completed_at TEXT NOT NULL,
          note TEXT, created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS routine_day_marks (
          routine_id TEXT NOT NULL REFERENCES routines(id) ON DELETE CASCADE,
          local_date TEXT NOT NULL,
          mark TEXT NOT NULL CHECK (mark IN ('rest', 'skipped')),
          note TEXT, created_at TEXT NOT NULL,
          PRIMARY KEY (routine_id, local_date)
        );

        CREATE TABLE IF NOT EXISTS books (
          id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, author TEXT,
          total_pages INTEGER CHECK (total_pages IS NULL OR total_pages > 0),
          current_page INTEGER NOT NULL DEFAULT 0 CHECK (current_page >= 0),
          genre TEXT, language TEXT, isbn TEXT,
          status TEXT NOT NULL DEFAULT 'to_read'
            CHECK (status IN ('to_read', 'reading', 'completed', 'paused')),
          rating INTEGER CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
          started_on TEXT, completed_on TEXT, created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          CHECK (total_pages IS NULL OR current_page <= total_pages)
        );
        CREATE TABLE IF NOT EXISTS reading_sessions (
          id TEXT PRIMARY KEY NOT NULL,
          book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
          session_date TEXT NOT NULL, start_page INTEGER, end_page INTEGER,
          pages_read INTEGER NOT NULL CHECK (pages_read >= 0),
          duration_minutes INTEGER CHECK (duration_minutes IS NULL OR duration_minutes >= 0),
          note TEXT, created_at TEXT NOT NULL,
          CHECK (start_page IS NULL OR start_page >= 0),
          CHECK (end_page IS NULL OR end_page >= 0),
          CHECK (end_page IS NULL OR start_page IS NULL OR end_page >= start_page)
        );
        CREATE TABLE IF NOT EXISTS book_journal_entries (
          id TEXT PRIMARY KEY NOT NULL,
          book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
          type TEXT NOT NULL CHECK (type IN ('note', 'quote', 'character', 'lesson', 'observation', 'summary')),
          content TEXT NOT NULL, page_reference TEXT, created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS expense_categories (
          id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL,
          type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
          is_builtin INTEGER NOT NULL DEFAULT 0 CHECK (is_builtin IN (0, 1)),
          is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
          created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
          UNIQUE (name COLLATE NOCASE, type)
        );
        CREATE TABLE IF NOT EXISTS expense_transactions (
          id TEXT PRIMARY KEY NOT NULL,
          type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
          amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
          currency TEXT NOT NULL CHECK (currency IN ('EUR', 'INR')),
          category_id TEXT REFERENCES expense_categories(id) ON DELETE SET NULL,
          description TEXT, occurred_on TEXT NOT NULL,
          created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS expense_budgets (
          id TEXT PRIMARY KEY NOT NULL,
          category_id TEXT NOT NULL REFERENCES expense_categories(id) ON DELETE CASCADE,
          currency TEXT NOT NULL CHECK (currency IN ('EUR', 'INR')),
          month TEXT NOT NULL, amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
          created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
          UNIQUE (category_id, currency, month)
        );

        CREATE TABLE IF NOT EXISTS quick_tasks (
          id TEXT PRIMARY KEY NOT NULL,
          title TEXT NOT NULL CHECK (length(trim(title)) > 0),
          due_date TEXT,
          priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high')),
          is_completed INTEGER NOT NULL DEFAULT 0 CHECK (is_completed IN (0, 1)),
          completed_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS wisdom_items (
          id TEXT PRIMARY KEY NOT NULL,
          kind TEXT NOT NULL CHECK (kind IN ('quote', 'lesson', 'thirukkural')),
          content TEXT NOT NULL CHECK (length(trim(content)) > 0),
          source_title TEXT, source_author TEXT, language TEXT NOT NULL DEFAULT 'en',
          translation TEXT, explanation TEXT,
          book_id TEXT REFERENCES books(id) ON DELETE SET NULL,
          is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
          created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS personal_milestones (
          id TEXT PRIMARY KEY NOT NULL,
          title TEXT NOT NULL CHECK (length(trim(title)) > 0),
          description TEXT,
          category TEXT NOT NULL DEFAULT 'personal'
            CHECK (category IN ('personal', 'family', 'learning', 'career', 'health', 'finance', 'other')),
          target_date TEXT, progress INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
          status TEXT NOT NULL DEFAULT 'active'
            CHECK (status IN ('active', 'completed', 'paused', 'cancelled')),
          completed_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS daily_reflections (
          local_date TEXT PRIMARY KEY NOT NULL,
          went_well TEXT NOT NULL DEFAULT '', improve TEXT NOT NULL DEFAULT '',
          learned TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS today_priorities (
          task_id TEXT PRIMARY KEY NOT NULL REFERENCES quick_tasks(id) ON DELETE CASCADE,
          local_date TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_today_priorities_date
          ON today_priorities(local_date, sort_order);

        CREATE TABLE IF NOT EXISTS backup_history (
          id TEXT PRIMARY KEY NOT NULL, created_at TEXT NOT NULL,
          local_date TEXT NOT NULL, file_name TEXT NOT NULL UNIQUE,
          size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
          kind TEXT NOT NULL CHECK (kind IN ('daily'))
        );
        CREATE TABLE IF NOT EXISTS backup_state (
          key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS app_meta (
          key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL
        );
      `);

      // Repair additive columns independently; never assume a version marker
      // proves a prior ALTER TABLE completed.
      const columnSpecs: Array<{ table: string; column: string; sql: string }> = [
        { table: "books", column: "cover_path", sql: "ALTER TABLE books ADD COLUMN cover_path TEXT" },
        { table: "quick_tasks", column: "description", sql: "ALTER TABLE quick_tasks ADD COLUMN description TEXT" },
        { table: "quick_captures", column: "converted_task_id", sql: "ALTER TABLE quick_captures ADD COLUMN converted_task_id TEXT REFERENCES quick_tasks(id) ON DELETE SET NULL" },
        { table: "quick_captures", column: "converted_kind", sql: "ALTER TABLE quick_captures ADD COLUMN converted_kind TEXT CHECK (converted_kind IS NULL OR converted_kind IN ('task', 'note', 'readingIdea'))" },
      ];
      for (const spec of columnSpecs) {
        const columns = await db.getAllAsync<{ name: string }>(
          `PRAGMA table_info(${spec.table})`
        );
        if (!columns.some(column => column.name === spec.column)) {
          await db.execAsync(`${spec.sql};`);
        }
      }

      await db.execAsync(`
        CREATE INDEX IF NOT EXISTS idx_quick_captures_status_captured_at
          ON quick_captures(status, captured_at DESC);
        CREATE INDEX IF NOT EXISTS idx_quick_captures_type_captured_at
          ON quick_captures(type, captured_at DESC);
        CREATE INDEX IF NOT EXISTS idx_routines_active_name
          ON routines(is_active, name);
        CREATE INDEX IF NOT EXISTS idx_routine_schedules_routine
          ON routine_schedules(routine_id, local_time);
        CREATE INDEX IF NOT EXISTS idx_routine_completions_routine_date
          ON routine_completions(routine_id, local_date);
        CREATE INDEX IF NOT EXISTS idx_routine_completions_date
          ON routine_completions(local_date);
        CREATE INDEX IF NOT EXISTS idx_books_status_updated
          ON books(status, updated_at DESC);
        CREATE INDEX IF NOT EXISTS idx_reading_sessions_book_date
          ON reading_sessions(book_id, session_date DESC);
        CREATE INDEX IF NOT EXISTS idx_book_journal_book_type
          ON book_journal_entries(book_id, type, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_expense_transactions_date
          ON expense_transactions(occurred_on DESC, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_expense_transactions_type_date
          ON expense_transactions(type, occurred_on DESC);
        CREATE INDEX IF NOT EXISTS idx_expense_transactions_category_date
          ON expense_transactions(category_id, occurred_on DESC);
        CREATE INDEX IF NOT EXISTS idx_expense_budgets_month_currency
          ON expense_budgets(month, currency);
        CREATE INDEX IF NOT EXISTS idx_quick_tasks_status_due
          ON quick_tasks(is_completed, due_date, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_wisdom_items_favorite_updated
          ON wisdom_items(is_favorite, updated_at DESC);
        CREATE INDEX IF NOT EXISTS idx_wisdom_items_kind_updated
          ON wisdom_items(kind, updated_at DESC);
        CREATE INDEX IF NOT EXISTS idx_wisdom_items_book
          ON wisdom_items(book_id);
        CREATE INDEX IF NOT EXISTS idx_milestones_status_target
          ON personal_milestones(status, target_date);
        CREATE INDEX IF NOT EXISTS idx_milestones_updated
          ON personal_milestones(updated_at DESC);
        CREATE INDEX IF NOT EXISTS idx_backup_history_created
          ON backup_history(kind, created_at DESC);
      `);

      await db.execAsync(`
        INSERT OR REPLACE INTO app_meta (key, value)
        VALUES ('database_version', '15');
      `);
    }

    await db.execAsync(`PRAGMA user_version = ${DATABASE_VERSION};`);
  });
}
