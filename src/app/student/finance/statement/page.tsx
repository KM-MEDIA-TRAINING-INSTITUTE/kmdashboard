"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Download, FileSpreadsheet, FileText, Printer, ShieldAlert } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import {
  DataTable,
  ErrorState,
  LoadingSkeleton,
  SectionCard,
  StatCard,
  type Column,
} from "@/components/dashboard/ui";
import { Button, PageHeader } from "@/components/ui/primitives";
import { RouteGuard } from "@/components/route-guard";
import { useToast } from "@/components/ui/toast";
import { formatMoney } from "@/lib/api/finance";
import {
  financeWorkspaceApi,
  type ExportFormat,
  type FinancialStatement,
  type StatementEvent,
} from "@/lib/api/finance-workspace";
import {
  errorMessage,
  FinanceStatus,
  formatDate,
  formatDateTime,
} from "@/components/dashboard/finance-workspace";

export default function StudentStatementPage() {
  const toast = useToast();
  const [statement, setStatement] = useState<FinancialStatement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setStatement(await financeWorkspaceApi.studentStatement());
    } catch (err) {
      setError(errorMessage(err, "Could not load your financial statement"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const exportStatement = async (format: ExportFormat) => {
    setExporting(format);
    try {
      await financeWorkspaceApi.exportStudentStatement(format);
      toast.success("Statement exported", `${format.toUpperCase()} download started.`);
    } catch (err) {
      toast.error("Export failed", errorMessage(err, "Could not export your statement"));
    } finally {
      setExporting(null);
    }
  };

  if (loading) return <RouteGuard allowedRoles={["STUDENT", "TRAINER", "ADMIN", "SUPERADMIN"]}><AppShell><LoadingSkeleton rows={8} /></AppShell></RouteGuard>;
  if (error || !statement) return <RouteGuard allowedRoles={["STUDENT", "TRAINER", "ADMIN", "SUPERADMIN"]}><AppShell><ErrorState title="Could not load statement" detail={error ?? "Statement not found"} onRetry={load} /></AppShell></RouteGuard>;

  const account = statement.account;
  const columns: Column<StatementEvent>[] = [
    { key: "date", header: "Date", render: (row) => formatDateTime(row.at) },
    { key: "type", header: "Entry", render: (row) => <FinanceStatus status={row.type} /> },
    { key: "reference", header: "Reference", render: (row) => <span className="font-mono text-xs text-slate-600">{row.reference}</span> },
    { key: "description", header: "Description", hideBelow: "sm", render: (row) => row.description },
    { key: "debit", header: "Debit", render: (row) => row.debit_minor ? formatMoney(row.debit_minor) : "—" },
    { key: "credit", header: "Credit", render: (row) => row.credit_minor ? <span className="font-semibold text-emerald-700">{formatMoney(row.credit_minor)}</span> : "—" },
    { key: "status", header: "Status", hideBelow: "md", render: (row) => <FinanceStatus status={row.status} /> },
  ];

  return (
    <RouteGuard allowedRoles={["STUDENT", "TRAINER", "ADMIN", "SUPERADMIN"]}>
      <AppShell>
        <div className="space-y-6 print:space-y-4">
          <PageHeader
            eyebrow="Student Portal"
            title="Financial statement"
            description={`${account.account_number} · ${account.index_number || "No index number"} · ${account.program_title || "No programme"}`}
            breadcrumbs={[{ label: "Dashboard", href: "/dashboard/student" }, { label: "My finance", href: "/student/finance" }, { label: "Statement" }]}
            actions={
              <div className="flex flex-wrap gap-2 print:hidden">
                <Button variant="outline" size="sm" icon={<Printer className="h-3.5 w-3.5" />} onClick={() => window.print()}>Print</Button>
                <Button variant="outline" size="sm" icon={<Download className="h-3.5 w-3.5" />} loading={exporting === "csv"} disabled={Boolean(exporting)} onClick={() => void exportStatement("csv")}>CSV</Button>
                <Button variant="outline" size="sm" icon={<FileSpreadsheet className="h-3.5 w-3.5" />} loading={exporting === "xlsx"} disabled={Boolean(exporting)} onClick={() => void exportStatement("xlsx")}>XLSX</Button>
                <Button size="sm" icon={<FileText className="h-3.5 w-3.5" />} loading={exporting === "pdf"} disabled={Boolean(exporting)} onClick={() => void exportStatement("pdf")}>PDF</Button>
              </div>
            }
          />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Billed" value={formatMoney(account.billed_minor, account.currency)} />
            <StatCard label="Verified paid" value={formatMoney(account.paid_minor, account.currency)} tone="good" />
            <StatCard label="Outstanding" value={formatMoney(account.balance_minor, account.currency)} tone={account.balance_minor > 0 ? "warn" : "good"} />
            <StatCard label="Next due" value={formatDate(account.next_due_date)} hint={account.financial_status.replaceAll("_", " ")} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white p-4">
            <div><p className="text-xs text-slate-500">Account status</p><div className="mt-1"><FinanceStatus status={account.financial_status} /></div></div>
            {account.pending_minor > 0 && <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">{formatMoney(account.pending_minor)} pending verification</span>}
            {account.restricted ? <span className="inline-flex items-center gap-2 text-sm font-semibold text-red-700"><ShieldAlert className="h-4 w-4" />Academic access restricted</span> : <span className="text-sm font-semibold text-emerald-700">No active academic restriction</span>}
          </div>

          <SectionCard title="Statement entries" description={`Generated ${formatDateTime(statement.generated_at)}. Pending bank drafts are shown for transparency but do not reduce your balance until verified.`}>
            <DataTable columns={columns} rows={statement.events} caption="Your financial statement" emptyTitle="No statement entries yet" />
          </SectionCard>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 print:hidden">
            <p>Official invoices and receipts remain available in <Link href="/student/finance" className="font-semibold text-brand-700 hover:underline">My finance</Link>.</p>
            <button onClick={() => window.print()} className="font-semibold text-brand-700 hover:underline">Print this statement</button>
          </div>
        </div>
      </AppShell>
    </RouteGuard>
  );
}
