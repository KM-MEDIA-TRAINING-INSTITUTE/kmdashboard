"use client";

import { useCallback, useEffect, useState } from "react";
import { BarChart3, Download, FileSpreadsheet, FileText, Filter } from "lucide-react";
import {
  DataTable,
  ErrorState,
  LoadingSkeleton,
  SectionCard,
  type Column,
} from "@/components/dashboard/ui";
import { Button, Input, Select } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { formatMoney } from "@/lib/api/finance";
import { programsApi } from "@/lib/api/courses";
import { academicsApi } from "@/lib/api/students";
import {
  financeWorkspaceApi,
  type ExportFormat,
  type FinanceReport,
  type ReportFilters,
  type ReportType,
} from "@/lib/api/finance-workspace";
import {
  dateInputValue,
  errorMessage,
  FinancePageHeader,
  formatDate,
  formatDateTime,
  useFinanceAccess,
} from "@/components/dashboard/finance-workspace";

const REPORTS: Array<{ id: ReportType; label: string; description: string }> = [
  { id: "accounts", label: "Student accounts", description: "Live balances, status, pending amounts, next due, and restriction state." },
  { id: "invoices", label: "Invoice register", description: "Issued invoices with billed, paid, and outstanding totals." },
  { id: "payments", label: "Payment register", description: "Online payments and bank drafts with verification and reversal state." },
  { id: "installments", label: "Installment register", description: "Current schedule entries, due dates, paid amounts, and balances." },
  { id: "collections", label: "Collections", description: "Verified receipt collections grouped by date and payment channel." },
  { id: "restrictions", label: "Restriction register", description: "Academic restrictions, exceptions, activity scope, and status." },
];

const FORMATS: Array<{ id: ExportFormat; label: string; icon: typeof FileText }> = [
  { id: "csv", label: "CSV", icon: FileText },
  { id: "xlsx", label: "XLSX", icon: FileSpreadsheet },
  { id: "pdf", label: "PDF", icon: FileText },
];

export default function FinanceReportsPage() {
  const toast = useToast();
  const { canExport } = useFinanceAccess();
  const [reportType, setReportType] = useState<ReportType>("accounts");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [programId, setProgramId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [status, setStatus] = useState("");
  const [studentId, setStudentId] = useState("");
  const [applied, setApplied] = useState<ReportFilters>({ report_type: "accounts" });
  const [report, setReport] = useState<FinanceReport | null>(null);
  const [programs, setPrograms] = useState<Array<{ id: string; title: string }>>([]);
  const [batches, setBatches] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (filters: ReportFilters) => {
    setLoading(true);
    setError(null);
    try {
      setReport(await financeWorkspaceApi.report(filters));
    } catch (err) {
      setError(errorMessage(err, "Could not build this report"));
      setReport(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load({ report_type: reportType });
    setApplied({ report_type: reportType });
    setStatus("");
  }, [reportType, load]);

  useEffect(() => {
    programsApi.list().then(setPrograms).catch(() => setPrograms([]));
    academicsApi.intakes().then(setBatches).catch(() => setBatches([]));
  }, []);

  const apply = () => {
    const filters: ReportFilters = {
      report_type: reportType,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      program_id: programId || undefined,
      batch_id: batchId || undefined,
      status: status || undefined,
      student_id: studentId.trim() || undefined,
    };
    setApplied(filters);
    void load(filters);
  };

  const reset = () => {
    setDateFrom("");
    setDateTo("");
    setProgramId("");
    setBatchId("");
    setStatus("");
    setStudentId("");
    const filters = { report_type: reportType };
    setApplied(filters);
    void load(filters);
  };

  const exportReport = async (format: ExportFormat) => {
    setExporting(format);
    try {
      await financeWorkspaceApi.exportReport(applied, format);
      toast.success("Report exported", `${FORMATS.find((item) => item.id === format)?.label} download started. The export was audit-logged.`);
    } catch (err) {
      toast.error("Export failed", errorMessage(err, "Could not export this report"));
    } finally {
      setExporting(null);
    }
  };

  const columns: Column<Record<string, string | number | boolean | null>>[] = (report?.columns ?? []).map((column) => ({
    key: column.key,
    header: column.label,
    hideBelow: column.key === "email" || column.key === "description" ? "lg" : undefined,
    render: (row) => <ReportCell column={column.key} value={row[column.key]} />,
  }));

  return (
    <div className="space-y-6">
      <FinancePageHeader
        title="Reports & exports"
        description="Build permission-gated registers from the live database. CSV, XLSX, and PDF exports use the same filters and are recorded in the audit log."
        actions={canExport ? (
          <div className="flex flex-wrap gap-2">
            {FORMATS.map((format) => {
              const Icon = format.icon;
              return <Button key={format.id} size="sm" variant="outline" icon={<Icon className="h-3.5 w-3.5" />} loading={exporting === format.id} disabled={Boolean(exporting) || !report} onClick={() => void exportReport(format.id)}>{format.label}</Button>;
            })}
          </div>
        ) : undefined}
      />

      <SectionCard title="Report builder" description="Choose a register, apply institution/date/status filters, then preview or export the exact result." icon={<Filter className="h-4 w-4" />}>
        <div className="grid gap-3 lg:grid-cols-[1.2fr_1fr_1fr]">
          <Select label="Report" value={reportType} onChange={(event) => setReportType(event.target.value as ReportType)}>
            {REPORTS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </Select>
          <Input label="From date" type="date" value={dateFrom} max={dateTo || undefined} onChange={(event) => setDateFrom(event.target.value)} />
          <Input label="To date" type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => setDateTo(event.target.value)} />
          <Select label="Programme" value={programId} onChange={(event) => setProgramId(event.target.value)}>
            <option value="">All programmes</option>
            {programs.map((program) => <option key={program.id} value={program.id}>{program.title}</option>)}
          </Select>
          <Select label="Batch" value={batchId} onChange={(event) => setBatchId(event.target.value)}>
            <option value="">All batches</option>
            {batches.map((batch) => <option key={batch.id} value={batch.id}>{batch.name}</option>)}
          </Select>
          <Input label="Status" value={status} onChange={(event) => setStatus(event.target.value.toUpperCase())} placeholder="e.g. ACTIVE, PAID, OVERDUE" />
          <Input label="Student ID (optional)" value={studentId} onChange={(event) => setStudentId(event.target.value)} placeholder="Exact student UUID" className="lg:col-span-2" />
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">{REPORTS.find((item) => item.id === reportType)?.description}</p>
          <div className="flex gap-2"><Button variant="ghost" onClick={reset}>Reset</Button><Button icon={<BarChart3 className="h-3.5 w-3.5" />} onClick={apply}>Build report</Button></div>
        </div>
      </SectionCard>

      <SectionCard
        title={report?.title || "Report preview"}
        description={report ? `${report.rows.length} rows · generated ${formatDateTime(report.generated_at)}` : "Build a report to preview its rows"}
        action={canExport ? <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">Exports audit-logged</span> : <span className="text-xs text-slate-500">Read-only preview</span>}
      >
        {error ? (
          <ErrorState title="Report error" detail={error} onRetry={() => void load(applied)} />
        ) : loading ? (
          <LoadingSkeleton rows={7} />
        ) : report ? (
          <>
            {Object.keys(report.summary).length > 0 && (
              <div className="mb-4 flex flex-wrap gap-2">
                {Object.entries(report.summary).map(([key, value]) => <div key={key} className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"><p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{key.replaceAll("_", " ")}</p><p className="mt-0.5 text-sm font-semibold text-ink-900"><SummaryValue name={key} value={value} /></p></div>)}
              </div>
            )}
            <DataTable columns={columns} rows={report.rows} caption={report.title} emptyTitle="No rows match these filters" />
          </>
        ) : null}
      </SectionCard>
    </div>
  );
}

function ReportCell({ column, value }: { column: string; value: string | number | boolean | null }) {
  if (value === null || value === "") return <span className="text-slate-400">—</span>;
  if (column.endsWith("_minor") && typeof value === "number") return <span className="tabular-nums">{formatMoney(value)}</span>;
  if (typeof value === "boolean") return <span className={value ? "font-semibold text-red-700" : "text-slate-500"}>{value ? "Yes" : "No"}</span>;
  if ((column === "issued_at" || column === "verified_at" || column === "created_at" || column === "reversed_at") && typeof value === "string") return formatDateTime(value);
  if ((column === "due_date" || column === "next_due_date" || column === "payment_date" || column === "received_date" || column === "month") && typeof value === "string") return formatDate(value);
  return String(value);
}

function SummaryValue({ name, value }: { name: string; value: string | number | boolean | null }) {
  if (name.endsWith("_minor") && typeof value === "number") return <>{formatMoney(value)}</>;
  return <>{value === null ? "—" : String(value)}</>;
}
