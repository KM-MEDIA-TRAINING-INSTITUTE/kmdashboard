"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarClock, CheckCircle2, Percent, RotateCcw, Settings2, ShieldCheck } from "lucide-react";
import {
  ErrorState,
  LoadingSkeleton,
  SectionCard,
} from "@/components/dashboard/ui";
import { Button, Input, Select } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { formatMoney } from "@/lib/api/finance";
import { financeWorkspaceApi, type FinancePolicy } from "@/lib/api/finance-workspace";
import {
  dateInputValue,
  errorMessage,
  FinancePageHeader,
  formatDateTime,
  useFinanceAccess,
} from "@/components/dashboard/finance-workspace";

export default function FinancePolicyPage() {
  const toast = useToast();
  const { canManage } = useFinanceAccess();
  const [policy, setPolicy] = useState<FinancePolicy | null>(null);
  const [form, setForm] = useState<Omit<FinancePolicy, "id" | "updated_by_user_id" | "updated_at"> | null>(null);
  const [sampleTotal, setSampleTotal] = useState("6000.00");
  const [sampleDate, setSampleDate] = useState(dateInputValue());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await financeWorkspaceApi.policy();
      setPolicy(result);
      setForm({
        deposit_percent: result.deposit_percent,
        deferral_months: result.deferral_months,
        settlement_months: result.settlement_months,
        grace_period_days: result.grace_period_days,
        automatic_restrictions: result.automatic_restrictions,
        clearance_percent: result.clearance_percent,
        reinstatement_mode: result.reinstatement_mode,
      });
    } catch (err) {
      setError(errorMessage(err, "Could not load finance policy"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    if (!form) return;
    setSaving(true);
    try {
      const result = await financeWorkspaceApi.updatePolicy(form);
      setPolicy(result);
      toast.success("Finance policy updated", "The before/after policy values were audit-logged. Existing plans retain their snapshotted settings.");
      await load();
    } catch (err) {
      toast.error("Policy not updated", errorMessage(err, "Review the policy values"));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={8} />;
  if (error || !policy || !form) return <ErrorState title="Could not load policy" detail={error ?? "Policy not found"} onRetry={load} />;

  const totalMinor = Math.round((Number(sampleTotal) || 0) * 100);
  const preview = buildPreview(totalMinor, sampleDate, form);
  const dirty = JSON.stringify(form) !== JSON.stringify({
    deposit_percent: policy.deposit_percent,
    deferral_months: policy.deferral_months,
    settlement_months: policy.settlement_months,
    grace_period_days: policy.grace_period_days,
    automatic_restrictions: policy.automatic_restrictions,
    clearance_percent: policy.clearance_percent,
    reinstatement_mode: policy.reinstatement_mode,
  });

  return (
    <div className="space-y-6">
      <FinancePageHeader
        title="Finance policy"
        description="Configure the institution-wide deposit, settlement, grace, clearance, and academic-restriction defaults used by new payment plans."
        actions={canManage ? <Button icon={<CheckCircle2 className="h-3.5 w-3.5" />} loading={saving} disabled={!dirty} onClick={() => void save()}>Save policy</Button> : <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">Read only</span>}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200/80 bg-white p-4"><Percent className="h-4 w-4 text-brand-600" /><p className="mt-3 text-xs text-slate-500">Deposit / balance</p><p className="mt-1 text-xl font-bold text-ink-900">{form.deposit_percent}% / {100 - form.deposit_percent}%</p></div>
        <div className="rounded-xl border border-slate-200/80 bg-white p-4"><CalendarClock className="h-4 w-4 text-brand-600" /><p className="mt-3 text-xs text-slate-500">Settlement schedule</p><p className="mt-1 text-xl font-bold text-ink-900">{form.settlement_months} {form.settlement_months === 2 ? "bi-monthly" : "monthly"} entries</p></div>
        <div className="rounded-xl border border-slate-200/80 bg-white p-4"><ShieldCheck className="h-4 w-4 text-brand-600" /><p className="mt-3 text-xs text-slate-500">Grace / clearance</p><p className="mt-1 text-xl font-bold text-ink-900">{form.grace_period_days} days / {form.clearance_percent}%</p></div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <SectionCard title="Policy settings" description={`Last updated ${formatDateTime(policy.updated_at)}${policy.updated_by_user_id ? ` by ${policy.updated_by_user_id}` : ""}.`} icon={<Settings2 className="h-4 w-4" />}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Deposit percent" type="number" min={1} max={99} value={form.deposit_percent} disabled={!canManage} onChange={(event) => setForm({ ...form, deposit_percent: Number(event.target.value) })} hint="Remainder is allocated exactly in minor units." />
            <Input label="Deferral months" type="number" min={0} max={24} value={form.deferral_months} disabled={!canManage} onChange={(event) => setForm({ ...form, deferral_months: Number(event.target.value) })} />
            <Select label="Settlement months" value={form.settlement_months} disabled={!canManage} onChange={(event) => setForm({ ...form, settlement_months: Number(event.target.value) })}>
              <option value={2}>2 · bi-monthly</option><option value={4}>4 · monthly</option>
            </Select>
            <Input label="Grace period days" type="number" min={0} max={90} value={form.grace_period_days} disabled={!canManage} onChange={(event) => setForm({ ...form, grace_period_days: Number(event.target.value) })} />
            <Input label="Clearance percent" type="number" min={1} max={100} value={form.clearance_percent} disabled={!canManage} onChange={(event) => setForm({ ...form, clearance_percent: Number(event.target.value) })} hint="Used by authorized reinstatement and clearance workflows." />
            <Select label="Reinstatement mode" value={form.reinstatement_mode} disabled={!canManage} onChange={(event) => setForm({ ...form, reinstatement_mode: event.target.value as "AUTOMATIC" | "AUTHORIZED" })}>
              <option value="AUTOMATIC">Automatic</option><option value="AUTHORIZED">Authorized</option>
            </Select>
          </div>
          <label className="mt-4 flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <input type="checkbox" checked={form.automatic_restrictions} disabled={!canManage} onChange={(event) => setForm({ ...form, automatic_restrictions: event.target.checked })} className="mt-0.5 rounded border-slate-300" />
            <span><span className="text-sm font-semibold text-ink-900">Enable automatic academic restrictions</span><span className="mt-1 block text-xs leading-5 text-slate-500">When enabled, eligible overdue/default conditions can restrict assignments, submissions, quizzes, and exams. The backend remains authoritative.</span></span>
          </label>
          {canManage && <div className="mt-5 flex justify-end gap-2"><Button variant="ghost" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => void load()}>Reset changes</Button><Button loading={saving} disabled={!dirty} onClick={() => void save()}>Save policy</Button></div>}
        </SectionCard>

        <SectionCard title="Schedule preview" description="Preview the exact integer-minor-unit allocation before saving. Existing approved plans retain their own policy snapshots.">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            <Input label="Example invoice total (GHS)" value={sampleTotal} inputMode="decimal" onChange={(event) => setSampleTotal(event.target.value)} />
            <Input label="Commencement date" type="date" value={sampleDate} onChange={(event) => setSampleDate(event.target.value)} />
          </div>
          <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
            <div className="grid grid-cols-[1fr_auto] gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500"><span>Entry</span><span>Amount</span></div>
            {preview.map((row) => <div key={row.label} className="grid grid-cols-[1fr_auto] gap-2 border-b border-slate-100 px-3 py-3 last:border-0"><div><p className="text-sm font-medium text-ink-900">{row.label}</p><p className="text-xs text-slate-400">{row.date}</p></div><p className="text-sm font-semibold tabular-nums text-ink-900">{formatMoney(row.amount_minor)}</p></div>)}
            <div className="grid grid-cols-[1fr_auto] gap-2 bg-brand-50 px-3 py-3"><span className="text-sm font-semibold text-brand-900">Total</span><span className="text-sm font-bold tabular-nums text-brand-900">{formatMoney(totalMinor)}</span></div>
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-500">The first settlement date is the commencement date plus {form.deferral_months} month(s). Bi-monthly entries advance two calendar months at a time. Dates clamp to the final valid day of shorter months.</p>
        </SectionCard>
      </div>
    </div>
  );
}

function buildPreview(totalMinor: number, commencementDate: string, policy: Omit<FinancePolicy, "id" | "updated_by_user_id" | "updated_at">) {
  if (totalMinor <= 1 || !commencementDate) return [];
  const depositMinor = Math.min(Math.max(Math.round(totalMinor * policy.deposit_percent / 100), 1), totalMinor - 1);
  const remaining = totalMinor - depositMinor;
  const base = Math.floor(remaining / policy.settlement_months);
  const rows = [{ label: "Deposit", date: commencementDate, amount_minor: depositMinor }];
  for (let index = 0; index < policy.settlement_months; index += 1) {
    rows.push({
      label: `Settlement ${index + 1}`,
      date: addMonths(commencementDate, policy.deferral_months + index * (policy.settlement_months === 2 ? 2 : 1)),
      amount_minor: index === policy.settlement_months - 1 ? remaining - base * index : base,
    });
  }
  return rows;
}

function addMonths(value: string, months: number): string {
  const [year, month, day] = value.split("-").map(Number);
  const target = new Date(year, month - 1 + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, lastDay));
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}-${String(target.getDate()).padStart(2, "0")}`;
}
