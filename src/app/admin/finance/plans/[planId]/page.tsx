"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CalendarPlus, CheckCircle2, Edit3, FileClock, History, Wallet } from "lucide-react";
import {
  DataTable,
  ErrorState,
  LoadingSkeleton,
  SectionCard,
  StatCard,
  type Column,
} from "@/components/dashboard/ui";
import { AnimatedModal } from "@/components/ui/motion";
import { Button, Input, Textarea } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { formatMoney } from "@/lib/api/finance";
import {
  financeWorkspaceApi,
  type InstallmentHealth,
  type PlanRevision,
  type WorkspacePlan,
} from "@/lib/api/finance-workspace";
import {
  dateInputValue,
  errorMessage,
  FinancePageHeader,
  FinanceStatus,
  formatDate,
  formatDateTime,
  useFinanceAccess,
} from "@/components/dashboard/finance-workspace";

export default function FinancePlanDetailPage() {
  const params = useParams<{ planId: string }>();
  const planId = params.planId;
  const toast = useToast();
  const { canManage } = useFinanceAccess();
  const [plan, setPlan] = useState<WorkspacePlan | null>(null);
  const [revisions, setRevisions] = useState<PlanRevision[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modal, setModal] = useState<"modify" | "extend" | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [commencementDate, setCommencementDate] = useState("");
  const [days, setDays] = useState("30");
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextPlan, history] = await Promise.all([
        financeWorkspaceApi.plan(planId),
        financeWorkspaceApi.revisions(planId),
      ]);
      setPlan(nextPlan);
      setRevisions(history);
      setName(nextPlan.plan_name);
      setCommencementDate(nextPlan.commencement_date || dateInputValue());
    } catch (err) {
      setError(errorMessage(err, "Could not load the payment plan"));
    } finally {
      setLoading(false);
    }
  }, [planId]);

  useEffect(() => {
    void load();
  }, [load]);

  const approve = async () => {
    if (!plan) return;
    setBusy(true);
    try {
      await financeWorkspaceApi.approvePlan(plan.id);
      toast.success("Plan approved", "The active schedule now supersedes the invoice due date.");
      await load();
    } catch (err) {
      toast.error("Approval failed", errorMessage(err, "Could not approve this plan"));
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!plan) return;
    setBusy(true);
    try {
      if (modal === "modify") {
        await financeWorkspaceApi.modifyPlan(plan.id, {
          plan_name: name.trim() || undefined,
          commencement_date: commencementDate || undefined,
          reason: reason.trim(),
        });
        toast.success("Plan modified", "A new immutable revision was created.");
      } else {
        await financeWorkspaceApi.extendPlan(plan.id, Number(days), reason.trim());
        toast.success("Plan extended", "Unpaid due dates were extended and revision history was retained.");
      }
      setModal(null);
      setReason("");
      await load();
    } catch (err) {
      toast.error("Plan update failed", errorMessage(err, "Could not update this plan"));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={8} />;
  if (error || !plan) return <ErrorState title="Could not load plan" detail={error ?? "Plan not found"} onRetry={load} />;

  const schedule: Column<InstallmentHealth>[] = [
    { key: "number", header: "Entry", render: (row) => <span className="font-semibold text-ink-900">{row.installment_number === 1 ? "Deposit" : `Installment ${row.installment_number}`}</span> },
    { key: "amount", header: "Amount", render: (row) => formatMoney(row.amount_minor, plan.currency) },
    { key: "paid", header: "Paid", hideBelow: "sm", render: (row) => <span className="text-emerald-700">{formatMoney(row.amount_paid_minor)}</span> },
    { key: "balance", header: "Balance", render: (row) => <span className="font-semibold tabular-nums">{formatMoney(row.balance_minor)}</span> },
    { key: "due", header: "Due date", render: (row) => formatDate(row.due_date) },
    { key: "grace", header: "Grace ends", hideBelow: "md", render: (row) => formatDate(row.grace_end) },
    { key: "overdue", header: "Days overdue", hideBelow: "lg", render: (row) => row.days_overdue || "—" },
    { key: "status", header: "Derived status", render: (row) => <FinanceStatus status={row.derived_status} /> },
  ];

  return (
    <div className="space-y-6">
      <FinancePageHeader
        title={plan.plan_name}
        description={`Version ${plan.version} · ${plan.frequency_months === 2 ? "Bi-monthly" : "Monthly"} · ${plan.installments.length} schedule entries · ${plan.grace_period_days}-day grace`}
        actions={canManage ? (
          <div className="flex flex-wrap gap-2">
            {plan.status === "DRAFT" && <Button icon={<CheckCircle2 className="h-3.5 w-3.5" />} loading={busy} onClick={() => void approve()}>Approve plan</Button>}
            {plan.status !== "CANCELLED" && plan.status !== "COMPLETED" && (
              <>
                <Button variant="outline" icon={<Edit3 className="h-3.5 w-3.5" />} onClick={() => { setModal("modify"); setReason(""); }}>Modify</Button>
                <Button variant="outline" icon={<CalendarPlus className="h-3.5 w-3.5" />} onClick={() => { setModal("extend"); setReason(""); }}>Extend</Button>
              </>
            )}
          </div>
        ) : undefined}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Plan total" value={formatMoney(plan.total_minor, plan.currency)} icon={<Wallet className="h-4 w-4" />} />
        <StatCard label="Outstanding" value={formatMoney(plan.outstanding_minor ?? 0, plan.currency)} icon={<FileClock className="h-4 w-4" />} tone="warn" />
        <StatCard label="Deposit" value={formatMoney(plan.deposit_minor ?? 0, plan.currency)} icon={<Wallet className="h-4 w-4" />} />
        <StatCard label="Extension" value={`${plan.extension_days} days`} icon={<CalendarPlus className="h-4 w-4" />} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200/80 bg-white p-4"><p className="text-xs text-slate-500">Status</p><div className="mt-2"><FinanceStatus status={plan.status} /></div></div>
        <div className="rounded-xl border border-slate-200/80 bg-white p-4"><p className="text-xs text-slate-500">Commencement</p><p className="mt-1 text-sm font-semibold text-ink-900">{formatDate(plan.commencement_date)}</p></div>
        <div className="rounded-xl border border-slate-200/80 bg-white p-4"><p className="text-xs text-slate-500">Approved</p><p className="mt-1 text-sm font-semibold text-ink-900">{formatDateTime(plan.approved_at)}</p></div>
        <div className="rounded-xl border border-slate-200/80 bg-white p-4"><p className="text-xs text-slate-500">Student account</p><Link href={`/admin/finance/accounts/${plan.student_id}`} className="mt-1 inline-block text-sm font-semibold text-brand-700 hover:underline">Open statement</Link></div>
      </div>

      {(plan.health.overdue || plan.health.default) && (
        <div className={`rounded-xl border p-4 text-sm ${plan.health.default ? "border-red-200 bg-red-50 text-red-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
          <span className="font-semibold">{plan.health.default ? "Installment default detected." : "This schedule is overdue."}</span>{" "}
          Pending drafts suppress the relevant default/overdue signal but do not count as paid.
        </div>
      )}

      <SectionCard title="Active schedule" description="Original due dates remain available in the immutable revision history. The current schedule drives student next-due and restriction calculations.">
        <DataTable columns={schedule} rows={plan.health.installments} caption="Payment plan schedule" />
      </SectionCard>

      <SectionCard title="Revision history" description="Snapshots are append-only. The server records the actor and required reason for every change." icon={<History className="h-4 w-4" />}>
        {revisions.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-6 text-center text-sm text-slate-500">No revisions yet. The initial approved schedule is the current plan.</p>
        ) : (
          <ol className="space-y-3">
            {revisions.map((revision) => (
              <li key={revision.id} className="rounded-xl border border-slate-200/80 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div><p className="text-sm font-semibold text-ink-900">Version {revision.version}</p><p className="mt-0.5 text-xs text-slate-500">{formatDateTime(revision.created_at)} · {revision.created_by_user_id || "System"}</p></div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">Immutable snapshot</span>
                </div>
                <p className="mt-3 text-sm text-slate-700">{revision.reason}</p>
                <details className="mt-3 rounded-lg bg-slate-50 p-3">
                  <summary className="cursor-pointer text-xs font-semibold text-slate-600">View snapshot</summary>
                  <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap break-words text-[11px] text-slate-500">{JSON.stringify(revision.snapshot, null, 2)}</pre>
                </details>
              </li>
            ))}
          </ol>
        )}
      </SectionCard>

      <AnimatedModal open={Boolean(modal)} onClose={() => setModal(null)} maxWidth="max-w-lg" labelledBy="plan-action-title">
        {modal && (
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-600">Audited plan change</p>
              <h2 id="plan-action-title" className="mt-1 text-lg font-bold text-ink-900">{modal === "modify" ? "Modify unpaid plan" : "Extend payment schedule"}</h2>
              <p className="mt-1 text-sm text-slate-500">{modal === "modify" ? "Changing the commencement date rebuilds the unpaid schedule and preserves the previous version." : "Extend every unpaid installment by the selected number of calendar days."}</p>
            </div>
            {modal === "modify" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="Plan name" value={name} onChange={(event) => setName(event.target.value)} minLength={2} />
                <Input label="Commencement date" type="date" value={commencementDate} onChange={(event) => setCommencementDate(event.target.value)} />
              </div>
            ) : (
              <Input label="Extension days" type="number" min={1} max={365} value={days} onChange={(event) => setDays(event.target.value)} />
            )}
            <Textarea label="Reason" value={reason} onChange={(event) => setReason(event.target.value)} required minLength={3} rows={3} placeholder="Explain why this change is necessary" />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setModal(null)}>Cancel</Button>
              <Button type="submit" loading={busy} disabled={reason.trim().length < 3 || (modal === "extend" && (!Number.isInteger(Number(days)) || Number(days) < 1))}>{modal === "modify" ? "Save revision" : "Extend schedule"}</Button>
            </div>
          </form>
        )}
      </AnimatedModal>
    </div>
  );
}
