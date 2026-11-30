"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, FileClock, Plus } from "lucide-react";
import {
  DataTable,
  ErrorState,
  LoadingSkeleton,
  SectionCard,
  type Column,
} from "@/components/dashboard/ui";
import { AnimatedModal } from "@/components/ui/motion";
import { Button, Input, Pagination, Select, Tabs } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { financeApi, formatMoney, type Invoice } from "@/lib/api/finance";
import {
  financeWorkspaceApi,
  type FinancePolicy,
  type PageResult,
  type PlanFrequency,
  type WorkspacePlan,
} from "@/lib/api/finance-workspace";
import {
  dateInputValue,
  errorMessage,
  FinancePageHeader,
  FinanceStatus,
  formatDate,
  useFinanceAccess,
} from "@/components/dashboard/finance-workspace";

const FILTERS = ["ALL", "DRAFT", "ACTIVE", "COMPLETED", "CANCELLED"] as const;
const PAGE_SIZE = 25;

export default function FinancePlansPage() {
  const toast = useToast();
  const { canManage } = useFinanceAccess();
  const [plans, setPlans] = useState<PageResult<WorkspacePlan> | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("ALL");
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setPlans(await financeWorkspaceApi.plans({
        status: filter === "ALL" ? undefined : filter,
        limit: PAGE_SIZE,
        offset,
      }));
    } catch (err) {
      setError(errorMessage(err, "Could not load payment plans"));
    } finally {
      setLoading(false);
    }
  }, [filter, offset]);

  useEffect(() => {
    void load();
  }, [load]);

  const columns: Column<WorkspacePlan>[] = [
    {
      key: "plan",
      header: "Plan",
      render: (plan) => (
        <div>
          <Link href={`/admin/finance/plans/${plan.id}`} className="font-semibold text-brand-700 hover:underline">{plan.plan_name}</Link>
          <p className="mt-0.5 font-mono text-xs text-slate-500">{plan.id.slice(0, 12)} · v{plan.version}</p>
        </div>
      ),
    },
    { key: "invoice", header: "Invoice", hideBelow: "md", render: (plan) => <span className="font-mono text-xs text-slate-600">{plan.invoice_id.slice(0, 12)}</span> },
    { key: "total", header: "Total", render: (plan) => formatMoney(plan.total_minor, plan.currency) },
    { key: "outstanding", header: "Outstanding", render: (plan) => <span className="font-semibold tabular-nums">{formatMoney(plan.outstanding_minor ?? plan.total_minor, plan.currency)}</span> },
    { key: "schedule", header: "Schedule", hideBelow: "lg", render: (plan) => <span>{plan.frequency_months === 2 ? "Bi-monthly" : "Monthly"} · {plan.installments.length} entries</span> },
    { key: "commencement", header: "Commencement", hideBelow: "md", render: (plan) => formatDate(plan.commencement_date) },
    { key: "status", header: "Status", render: (plan) => <FinanceStatus status={plan.status} /> },
    {
      key: "health",
      header: "Health",
      hideBelow: "sm",
      render: (plan) => plan.health.default ? <span className="font-semibold text-red-700">Default</span> : plan.health.overdue ? <span className="font-semibold text-amber-700">Overdue</span> : <span className="text-emerald-700">On track</span>,
    },
    { key: "action", header: "", render: (plan) => <Link href={`/admin/finance/plans/${plan.id}`} className="text-xs font-semibold text-brand-700 hover:underline">Open</Link> },
  ];

  return (
    <div className="space-y-6">
      <FinancePageHeader
        title="Payment plans"
        description="Create a policy-backed deposit and settlement schedule, approve it, and retain an immutable revision trail for every modification or extension."
        actions={canManage ? <Button icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setShowCreate(true)}>Create policy plan</Button> : undefined}
      />

      <SectionCard
        title="Plan register"
        description="Only an ACTIVE schedule supersedes the original invoice due date. Draft plans have no effect on due-date derivation."
        action={<Tabs tabs={FILTERS.map((value) => ({ id: value, label: value === "ALL" ? "All" : value.charAt(0) + value.slice(1).toLowerCase() }))} active={filter} onChange={setFilter} layoutId="plan-filters" />}
      >
        {error ? (
          <ErrorState title="Could not load plans" detail={error} onRetry={load} />
        ) : loading ? (
          <LoadingSkeleton rows={6} />
        ) : (
          <>
            <DataTable columns={columns} rows={plans?.items ?? []} caption="Payment plans" emptyTitle="No payment plans in this view" />
            <Pagination page={offset / PAGE_SIZE} pageSize={PAGE_SIZE} total={plans?.total ?? 0} onPageChange={(page) => setOffset(page * PAGE_SIZE)} />
          </>
        )}
      </SectionCard>

      <div className="grid gap-3 sm:grid-cols-3">
        <Info icon={<FileClock className="h-4 w-4" />} title="Immutable revisions" detail="Name/date changes and extensions snapshot the prior schedule with an actor and reason." />
        <Info icon={<CalendarClock className="h-4 w-4" />} title="Calendar-aware dates" detail="Monthly and bi-monthly schedules use calendar months with end-of-month clamping." />
        <Info icon={<Plus className="h-4 w-4" />} title="Exact allocation" detail="Deposit rounding is resolved in integer minor units so every schedule sums to the invoice total." />
      </div>

      {showCreate && canManage && (
        <CreatePlanModal
          onClose={() => setShowCreate(false)}
          onCreated={async (plan) => {
            setShowCreate(false);
            toast.success("Payment plan created", `${plan.plan_name} is ${plan.status.toLowerCase()}.`);
            await load();
          }}
        />
      )}
    </div>
  );
}

function CreatePlanModal({ onClose, onCreated }: { onClose: () => void; onCreated: (plan: WorkspacePlan) => Promise<void> }) {
  const toast = useToast();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [policy, setPolicy] = useState<FinancePolicy | null>(null);
  const [invoiceId, setInvoiceId] = useState("");
  const [frequency, setFrequency] = useState<PlanFrequency>("MONTHLY");
  const [commencementDate, setCommencementDate] = useState(dateInputValue());
  const [approve, setApprove] = useState(true);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const invoice = invoices.find((row) => row.id === invoiceId);
  const depositMinor = invoice && policy ? Math.min(Math.max(Math.round(invoice.balance_minor * policy.deposit_percent / 100), 1), invoice.balance_minor - 1) : 0;

  useEffect(() => {
    Promise.all([
      financeApi.invoices({ limit: 200 }),
      financeWorkspaceApi.policy(),
    ]).then(([rows, nextPolicy]) => {
      setInvoices(rows.filter((row) => row.status !== "CANCELLED" && row.status !== "PAID" && row.balance_minor > 0));
      setPolicy(nextPolicy);
    }).catch((err) => setError(errorMessage(err, "Could not load plan prerequisites"))).finally(() => setLoading(false));
  }, []);

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const plan = await financeWorkspaceApi.createPlan(invoiceId, { frequency, commencement_date: commencementDate, approve });
      await onCreated(plan);
    } catch (err) {
      const message = errorMessage(err, "Could not create the payment plan");
      setError(message);
      toast.error("Plan not created", message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatedModal open onClose={onClose} maxWidth="max-w-xl" labelledBy="create-plan-title">
      <form className="space-y-5" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-600">Policy schedule</p>
          <h2 id="create-plan-title" className="mt-1 text-lg font-bold text-ink-900">Create payment plan</h2>
          <p className="mt-1 text-sm text-slate-500">The deposit is due on the commencement date. The balance settles after the policy deferral.</p>
        </div>
        {error && <ErrorState title="Plan prerequisite error" detail={error} />}
        {loading ? <LoadingSkeleton rows={3} /> : (
          <>
            <Select label="Outstanding invoice" value={invoiceId} onChange={(event) => setInvoiceId(event.target.value)} required>
              <option value="">Select invoice</option>
              {invoices.map((row) => <option key={row.id} value={row.id}>{row.invoice_number} · {formatMoney(row.balance_minor, row.currency)}</option>)}
            </Select>
            <div className="grid gap-3 sm:grid-cols-2">
              <Select label="Settlement frequency" value={frequency} onChange={(event) => setFrequency(event.target.value as PlanFrequency)}>
                <option value="MONTHLY">Monthly · {policy?.settlement_months ?? 4} installments</option>
                <option value="BI_MONTHLY">Bi-monthly · {policy?.settlement_months === 2 ? 2 : 4} installments</option>
              </Select>
              <Input label="Commencement / deposit date" type="date" value={commencementDate} onChange={(event) => setCommencementDate(event.target.value)} required />
            </div>
            {invoice && policy && (
              <div className="grid gap-3 rounded-xl border border-brand-100 bg-brand-50/60 p-4 sm:grid-cols-3">
                <div><p className="text-xs text-brand-700">Deposit · {policy.deposit_percent}%</p><p className="mt-1 font-bold text-ink-900">{formatMoney(depositMinor, invoice.currency)}</p></div>
                <div><p className="text-xs text-brand-700">Balance</p><p className="mt-1 font-bold text-ink-900">{formatMoney(invoice.balance_minor - depositMinor, invoice.currency)}</p></div>
                <div><p className="text-xs text-brand-700">Deferral</p><p className="mt-1 font-bold text-ink-900">{policy.deferral_months} months</p></div>
              </div>
            )}
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={approve} onChange={(event) => setApprove(event.target.checked)} className="mt-0.5 rounded border-slate-300" />
              <span><span className="font-semibold text-ink-900">Approve immediately</span><span className="block text-xs text-slate-500">Unchecked creates a DRAFT plan with no effect on the invoice due date.</span></span>
            </label>
          </>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={submitting} disabled={!invoiceId || loading}>Create plan</Button>
        </div>
      </form>
    </AnimatedModal>
  );
}

function Info({ icon, title, detail }: { icon: React.ReactNode; title: string; detail: string }) {
  return <div className="rounded-xl border border-slate-200/80 bg-white p-4"><div className="flex items-center gap-2 text-brand-700">{icon}<p className="text-sm font-semibold text-ink-900">{title}</p></div><p className="mt-2 text-xs leading-5 text-slate-500">{detail}</p></div>;
}
