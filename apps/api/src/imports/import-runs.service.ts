import { Injectable } from "@nestjs/common";
import { and, desc, eq } from "drizzle-orm";
import type { ImportItemList, ImportRun, ImportRunList } from "@guidesk/contracts";
import { importItem, importRun, upload } from "@guidesk/db";
import { csvCodeStatus, type CsvIssue } from "@guidesk/domain";
import { assertUuid } from "../common/ids.js";
import { RequestDb } from "../database/request-db.js";
import { CrossTenantService } from "../tenancy/cross-tenant.js";

type RunRow = typeof importRun.$inferSelect;

export function toImportRun(row: RunRow, rejectReason: string | null): ImportRun {
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    total: row.total,
    processed: row.processed,
    created: row.created,
    needsDetails: row.needsDetails,
    failed: row.failed,
    skipped: row.skipped,
    createdAt: row.createdAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
    // Why a CSV file could not be used, kept on its upload (data model §2).
    errorCode: row.status === "failed" && row.kind === "csv" ? rejectReason : null,
  };
}

/**
 * CSV import runs (feature 002 FR-029, T094): the portal's progress banner and per-item results.
 */
@Injectable()
export class ImportRunsService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly crossTenant: CrossTenantService,
  ) {}

  private runs() {
    return this.requestDb
      .current()
      .select({ run: importRun, rejectReason: upload.rejectReason })
      .from(importRun)
      .leftJoin(upload, eq(upload.id, importRun.uploadId));
  }

  async list(workspaceId: string, status?: ImportRun["status"]): Promise<ImportRunList> {
    const rows = await this.runs()
      .where(
        and(
          eq(importRun.workspaceId, workspaceId),
          ...(status ? [eq(importRun.status, status)] : []),
        ),
      )
      .orderBy(desc(importRun.createdAt))
      .limit(20);
    return {
      items: rows.map(({ run, rejectReason }) => toImportRun(run, rejectReason)),
    };
  }

  async get(workspaceId: string, importRunId: string): Promise<ImportRun> {
    assertUuid(importRunId);
    const [row] = await this.runs()
      .where(and(eq(importRun.id, importRunId), eq(importRun.workspaceId, workspaceId)))
      .limit(1);
    if (!row) {
      // The same 404 for another workspace's run, which is logged there (AC-SEC-009).
      throw await this.crossTenant.notFoundInRequest(
        this.requestDb.current(),
        workspaceId,
        "import_run",
        importRunId,
      );
    }
    return toImportRun(row.run, row.rejectReason);
  }

  async items(
    workspaceId: string,
    importRunId: string,
    outcome?: ImportItemList["items"][number]["outcome"],
  ): Promise<ImportItemList> {
    await this.get(workspaceId, importRunId);
    const rows = await this.requestDb
      .current()
      .select({
        id: importItem.id,
        rowNumber: importItem.rowNumber,
        label: importItem.label,
        selected: importItem.selected,
        outcome: importItem.outcome,
        reasonCode: importItem.reasonCode,
        propertyId: importItem.propertyId,
        errors: importItem.errors,
        warnings: importItem.warnings,
        values: importItem.rowValues,
      })
      .from(importItem)
      .where(
        and(
          eq(importItem.importRunId, importRunId),
          ...(outcome ? [eq(importItem.outcome, outcome)] : []),
        ),
      )
      .orderBy(importItem.rowNumber, importItem.label);
    return {
      items: rows.map(({ values, ...item }) => ({
        ...item,
        code: csvCodeStatus({
          values,
          errors: item.errors as CsvIssue[],
          warnings: item.warnings as CsvIssue[],
        }),
      })),
    };
  }
}
