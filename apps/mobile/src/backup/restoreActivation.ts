import * as FileSystem from "expo-file-system/legacy";
import * as SQLite from "expo-sqlite";
import { DATABASE_VERSION } from "../database/migrations";
import type { BackupManifest } from "./format";

const DB_NAME = "mylife.db";
const RESTORE_NAME = "mylife-restore-verified.db";
const SAFETY_NAME = "mylife-pre-restore-safety.db";

async function assertAttachmentReferences(
  db: SQLite.SQLiteDatabase,
  attachments: BackupManifest["attachments"]
): Promise<void> {
  const rows = await db.getAllAsync<{ cover_path: string }>(
    "SELECT DISTINCT cover_path FROM books WHERE cover_path IS NOT NULL AND trim(cover_path) <> '' ORDER BY cover_path"
  );
  const actual = rows.map(row => row.cover_path);
  const expected = (attachments ?? []).map(item => item.path).sort();
  if (actual.length !== expected.length || actual.some((path, index) => path !== expected[index])) {
    throw new Error("Backup attachment list does not match the database references");
  }
}

/** Activate a verified restore DB into the live database with safety copy + rollback. */
export async function activateVerifiedRestore(
  _plainPath: string,
  manifest: BackupManifest,
  attachmentsStagingDirectory?: string
): Promise<void> {
  if (manifest.schemaVersion > DATABASE_VERSION) {
    throw new Error(`Backup schema ${manifest.schemaVersion} is newer than this app (${DATABASE_VERSION})`);
  }
  const checked = await SQLite.openDatabaseAsync(RESTORE_NAME);
  const live = await SQLite.openDatabaseAsync(DB_NAME);
  const safety = await SQLite.openDatabaseAsync(SAFETY_NAME);
  let movedPreviousAttachments = false;
  let movedStagedAttachments = false;
  let hadPreviousAttachments = false;
  let databaseActivationStarted = false;
  const documentDirectory = FileSystem.documentDirectory;
  if (attachmentsStagingDirectory && !documentDirectory) {
    await safety.closeAsync();
    await live.closeAsync();
    await checked.closeAsync();
    throw new Error("Persistent attachment storage is unavailable");
  }
  const activeAttachments = documentDirectory ? `${documentDirectory}book-covers/` : "";
  const safetyAttachments = documentDirectory ? `${documentDirectory}mylife-pre-restore-book-covers/` : "";
  const stagedAttachments = attachmentsStagingDirectory ? `${attachmentsStagingDirectory}/book-covers/` : "";

  try {
    const integrity = await checked.getFirstAsync<{ integrity_check: string }>("PRAGMA integrity_check");
    if (integrity?.integrity_check !== "ok") throw new Error("Restored database failed integrity_check");
    const foreignKeyViolations = await checked.getAllAsync<{ table: string; rowid: number | null; parent: string; fkid: number }>(
      "PRAGMA foreign_key_check"
    );
    if (foreignKeyViolations.length > 0) {
      throw new Error(`Restored database contains ${foreignKeyViolations.length} foreign-key violation(s)`);
    }
    const restoredVersion = await checked.getFirstAsync<{ user_version: number }>("PRAGMA user_version");
    if (restoredVersion?.user_version !== manifest.schemaVersion) {
      throw new Error("Backup manifest schema version does not match the restored database");
    }

    if (attachmentsStagingDirectory) {
      await assertAttachmentReferences(checked, manifest.attachments);
      const stagedDirectoryInfo = await FileSystem.getInfoAsync(stagedAttachments);
      if (!stagedDirectoryInfo.exists) {
        await FileSystem.makeDirectoryAsync(stagedAttachments, { intermediates: true });
      }
      for (const attachment of manifest.attachments ?? []) {
        const stagedUri = `${attachmentsStagingDirectory}/${attachment.path}`;
        const info = await FileSystem.getInfoAsync(stagedUri);
        if (!info.exists || !("size" in info) || info.size !== attachment.sizeBytes) {
          throw new Error(`Restored attachment is missing or has an invalid size: ${attachment.path}`);
        }
      }
    }

    await SQLite.backupDatabaseAsync({
      sourceDatabase: live,
      sourceDatabaseName: "main",
      destDatabase: safety,
      destDatabaseName: "main"
    });
    const safetyIntegrity = await safety.getFirstAsync<{ integrity_check: string }>("PRAGMA integrity_check");
    if (safetyIntegrity?.integrity_check !== "ok") {
      throw new Error("Could not verify the pre-restore safety database; restore was not applied");
    }

    try {
      if (attachmentsStagingDirectory) {
        const activeInfo = await FileSystem.getInfoAsync(activeAttachments);
        hadPreviousAttachments = activeInfo.exists;
        await FileSystem.deleteAsync(safetyAttachments, { idempotent: true });
        if (hadPreviousAttachments) {
          await FileSystem.moveAsync({ from: activeAttachments, to: safetyAttachments });
          movedPreviousAttachments = true;
        }
        await FileSystem.moveAsync({ from: stagedAttachments, to: activeAttachments });
        movedStagedAttachments = true;
      }

      databaseActivationStarted = true;
      await SQLite.backupDatabaseAsync({
        sourceDatabase: checked,
        sourceDatabaseName: "main",
        destDatabase: live,
        destDatabaseName: "main"
      });
      const activatedIntegrity = await live.getFirstAsync<{ integrity_check: string }>("PRAGMA integrity_check");
      const activatedForeignKeys = await live.getAllAsync<{ table: string; rowid: number | null; parent: string; fkid: number }>(
        "PRAGMA foreign_key_check"
      );
      if (activatedIntegrity?.integrity_check !== "ok" || activatedForeignKeys.length > 0) {
        throw new Error("Activated database failed post-restore validation");
      }
    } catch (activationError) {
      const rollbackFailures: string[] = [];
      if (databaseActivationStarted) {
        try {
          await SQLite.backupDatabaseAsync({
            sourceDatabase: safety,
            sourceDatabaseName: "main",
            destDatabase: live,
            destDatabaseName: "main"
          });
        } catch (rollbackError) {
          rollbackFailures.push(`database rollback: ${rollbackError instanceof Error ? rollbackError.message : String(rollbackError)}`);
        }
      }
      if (movedStagedAttachments) {
        try {
          await FileSystem.deleteAsync(activeAttachments, { idempotent: true });
        } catch (rollbackError) {
          rollbackFailures.push(`staged attachment cleanup: ${rollbackError instanceof Error ? rollbackError.message : String(rollbackError)}`);
        }
      }
      if (movedPreviousAttachments) {
        try {
          await FileSystem.moveAsync({ from: safetyAttachments, to: activeAttachments });
        } catch (rollbackError) {
          rollbackFailures.push(`previous attachment restore: ${rollbackError instanceof Error ? rollbackError.message : String(rollbackError)}`);
        }
      }
      const originalMessage = activationError instanceof Error ? activationError.message : String(activationError);
      const rollbackMessage = rollbackFailures.length > 0 ? ` Rollback issues: ${rollbackFailures.join("; ")}.` : " Previous data rollback completed.";
      throw new Error(`Restore activation failed: ${originalMessage}.${rollbackMessage}`);
    }
  } finally {
    await safety.closeAsync();
    await live.closeAsync();
    await checked.closeAsync();
  }
}
