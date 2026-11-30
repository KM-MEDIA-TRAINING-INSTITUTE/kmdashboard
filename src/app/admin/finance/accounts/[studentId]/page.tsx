"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertTriangle, Banknote, CalendarClock, Printer, ShieldAlert, Wallet } from "lucide-react";
import {
  DataTable,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  SectionCard,
  StatCard,
  type Column,
} from "@/components/dashboard/ui";
import { Button } from "@/components/ui/primitives";
import { formatMoney } from "@/lib/api/finance";
import {
  financeWorkspaceApi,
  type FinancialStatement,
  type InstallmentHealth,
  type StatementEvent,
} from "@/lib/api/finance-workspace";
import {
  errorMessage,
  FinancePageHeader,
  FinanceStatus,
  formatDate,
  formatDateTime,
} from "@/components/dashboard/finance-workspace";

export default function FinanceAccountDetailPage() {
  const params = useParams<{ studentId: string }>();
  const studentId = params.studentId;
  const [statement, setStatement] = useState<FinancialStatement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setStatement(await financeWorkspaceApi.statement(studentId));
    } catch (err) {
      setError(errorMessage(err, "Could not load this financial statement"));
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    void load();
  }, [load]);

  const eventColumns: Column<StatementEvent>[] = [
    { key: "date", header: "Date", render: (row) => formatDateTime(row.at) },
    { key: "type", header: "Entry", render: (row) => <FinanceStatus status={row.type} /> },
    { key: "reference", header: "Reference", render: (row) => <span className="font-mono text-xs text-slate-600">{row.reference}</span> },
    { key: "description", header: "Description", hideBelow: "sm", render: (row) => row.description },
    { key: "debit", header: "Debit", render: (row) => row.debit_minor ? formatMoney(row.debit_minor) : "—" },
    { key: "credit", header: "Credit", render: (row) => row.credit_minor ? <span className="font-semibold text-emerald-700">{formatMoney(row.credit_minor)}</span> : "—" },
    { key: "status", header: "Status", hideBelow: "md", render: (row) => <FinanceStatus status={row.status} /> },
  ];

  if (loading) return <LoadingSkeleton rows={8} />;
  if (error || !statement) {
    return <ErrorState title="Could not load account" detail={error ?? "Account not found"} onRetry={load} />;
  }

  const account = statement.account;
  return (
    <div className="space-y-6 print:space-y-4">
      <FinancePageHeader
        title={account.student_name || "Student account"}
        description={`${account.account_number} · ${account.index_number || "No index number"} · ${account.program_title || "No programme"}`}
        actions={<Button variant="outline" icon={<Printer className="h-3.5 w-3.5" />} onClick={() => window.print()}>Print statement</Button>}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Billed" value={formatMoney(account.billed_minor, account.currency)} icon={<Wallet className="h-4 w-4" />} />
        <StatCard label="Verified paid" value={formatMoney(account.paid_minor, account.currency)} icon={<Banknote className="h-4 w-4" />} tone="good" />
        <StatCard label="Outstanding" value={formatMoney(account.balance_minor, account.currency)} icon={<CalendarClock className="h-4 w-4" />} tone={account.balance_minor > 0 ? "warn" : "good"} />
        <StatCard label="Pending verification" value={formatMoney(account.pending_minor, account.currency)} icon={<CalendarClock className="h-4 w-4" />} tone={account.pending_minor > 0 ? "warn" : "default"} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200/80 bg-white p-4">
          <p className="text-xs text-slate-500">Financial status</p>
          <div className="mt-2"><FinanceStatus status={account.financial_status} /></div>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white p-4">
          <p className="text-xs text-slate-500">Next actionable due</p>
          <p className="mt-1 text-sm font-semibold text-ink-900">{formatDate(account.next_due_date)}</p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white p-4">
          <p className="text-xs text-slate-500">Academic access</p>
          <p className={`mt-1 text-sm font-semibold ${account.restricted ? "text-red-700" : "text-emerald-700"}`}>{account.restricted ? "Restricted" : "No active restriction"}</p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white p-4">
          <p className="text-xs text-slate-500">Contact</p>
          <p className="mt-1 truncate text-sm font-semibold text-ink-900">{account.email || "—"}</p>
          <p className="text-xs text-slate-400">{account.batch_name || "No batch"}</p>
        </div>
      </div>

      {account.restricted && account.active_restriction_id && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div>
              <p className="text-sm font-semibold text-red-900">Academic restriction active</p>
              <p className="mt-1 text-xs text-red-700">Assignments, submissions, quizzes, or exams may be blocked according to the recorded activity scope.</p>
            </div>
          </div>
          <Link href={`/admin/finance/restrictions?student_id=${account.student_id}`} className="text-xs font-semibold text-red-800 hover:underline">Review restriction</Link>
        </div>
      )}

      <SectionCard title="Statement ledger" description={`Generated ${formatDateTime(statement.generated_at)}. Debits are charges or reversals; credits are verified collections.`}>
        <DataTable columns={eventColumns} rows={statement.events} caption="Financial statement entries" emptyTitle="No statement entries yet" emptyDetail="Invoices, verified payments, reversals, and pending bank drafts will appear here." />
      </SectionCard>

      {account.plans.length > 0 && (
        <SectionCard title="Payment plan health" description="Derived status uses each installment's own due date, grace period, pending draft, and default window.">
          <div className="space-y-5">
            {account.plans.map((plan) => (
              <div key={plan.plan_id} className="rounded-xl border border-slate-200/80 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Link href={`/admin/finance/plans/${plan.plan_id}`} className="text-sm font-semibold text-brand-700 hover:underline">Plan {plan.plan_id.slice(0, 8)}</Link>
                    <FinanceStatus status={plan.status} />
                    {plan.overdue && <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700"><AlertTriangle className="h-3.5 w-3.5" />Overdue</span>}
                    {plan.default && <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">Default</span>}
                  </div>
                  <span className="text-xs text-slate-500">{plan.grace_period_days}-day grace</span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                  {plan.installments.map((installment) => <InstallmentCell key={installment.installment_id} installment={installment} />)}
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {account.plan_count === 0 && (
        <EmptyState title="No payment plans" detail="This account is currently governed by invoice due dates. A policy plan can be created from an outstanding invoice." />
      )}
    </div>
  );
}

function InstallmentCell({ installment }: { installment: InstallmentHealth }) {
  return (
    <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-ink-800">{installment.installment_number === 1 ? "Deposit" : `Installment ${installment.installment_number}`}</p>
        <FinanceStatus status={installment.derived_status} />
      </div>
      <p className="mt-2 text-sm font-bold tabular-nums text-ink-900">{formatMoney(installment.balance_minor)}</p>
      <p className="mt-0.5 text-xs text-slate-500">Due {formatDate(installment.due_date)}</p>
      {installment.pending_payment && <p className="mt-1 text-xs font-semibold text-amber-700">Draft pending</p>}
    </div>
  );
}
