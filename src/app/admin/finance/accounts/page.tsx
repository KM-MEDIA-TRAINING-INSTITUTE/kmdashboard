"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Search, Users } from "lucide-react";
import {
  DataTable,
  ErrorState,
  LoadingSkeleton,
  SectionCard,
  type Column,
} from "@/components/dashboard/ui";
import { Button, Pagination, SearchInput, Select } from "@/components/ui/primitives";
import { programsApi } from "@/lib/api/courses";
import { academicsApi } from "@/lib/api/students";
import { formatMoney } from "@/lib/api/finance";
import {
  financeWorkspaceApi,
  type FinancialAccount,
  type PageResult,
} from "@/lib/api/finance-workspace";
import {
  errorMessage,
  FinancePageHeader,
  FinanceStatus,
  formatDate,
} from "@/components/dashboard/finance-workspace";

const PAGE_SIZE = 25;
const STATUSES = [
  "CURRENT",
  "PAYMENT_DUE",
  "PARTIALLY_PAID",
  "PAYMENT_PENDING",
  "OVERDUE",
  "INSTALMENT_DEFAULT",
  "RESTRICTED",
  "FULLY_PAID",
  "PLAN_COMPLETED",
];

export default function FinanceAccountsPage() {
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [status, setStatus] = useState("");
  const [programId, setProgramId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<PageResult<FinancialAccount> | null>(null);
  const [programs, setPrograms] = useState<Array<{ id: string; title: string }>>([]);
  const [batches, setBatches] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await financeWorkspaceApi.accounts({
        q: appliedQuery || undefined,
        status: status || undefined,
        program_id: programId || undefined,
        batch_id: batchId || undefined,
        limit: PAGE_SIZE,
        offset,
      });
      setData(result);
    } catch (err) {
      setError(errorMessage(err, "Could not load student accounts"));
    } finally {
      setLoading(false);
    }
  }, [appliedQuery, status, programId, batchId, offset]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    programsApi.list().then(setPrograms).catch(() => setPrograms([]));
    academicsApi.intakes().then(setBatches).catch(() => setBatches([]));
  }, []);

  const columns: Column<FinancialAccount>[] = [
    {
      key: "student",
      header: "Student",
      render: (row) => (
        <div>
          <Link href={`/admin/finance/accounts/${row.student_id}`} className="font-semibold text-brand-700 hover:underline">
            {row.student_name || "Unnamed student"}
          </Link>
          <p className="mt-0.5 font-mono text-xs text-slate-500">{row.index_number || row.account_number}</p>
        </div>
      ),
    },
    {
      key: "programme",
      header: "Programme / batch",
      hideBelow: "md",
      render: (row) => (
        <div>
          <p className="text-slate-700">{row.program_title || "—"}</p>
          <p className="text-xs text-slate-400">{row.batch_name || "No batch"}</p>
        </div>
      ),
    },
    {
      key: "billed",
      header: "Billed",
      hideBelow: "sm",
      render: (row) => <span className="tabular-nums">{formatMoney(row.billed_minor, row.currency)}</span>,
    },
    {
      key: "paid",
      header: "Paid",
      hideBelow: "lg",
      render: (row) => <span className="tabular-nums text-emerald-700">{formatMoney(row.paid_minor, row.currency)}</span>,
    },
    {
      key: "balance",
      header: "Balance",
      render: (row) => (
        <div>
          <p className="font-semibold tabular-nums text-ink-900">{formatMoney(row.balance_minor, row.currency)}</p>
          {row.pending_minor > 0 && <p className="text-xs text-amber-700">{formatMoney(row.pending_minor)} pending</p>}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => <FinanceStatus status={row.financial_status} />,
    },
    {
      key: "due",
      header: "Next due",
      hideBelow: "lg",
      render: (row) => formatDate(row.next_due_date),
    },
    {
      key: "action",
      header: "",
      render: (row) => (
        <Link href={`/admin/finance/accounts/${row.student_id}`} className="text-xs font-semibold text-brand-700 hover:underline">
          Open
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <FinancePageHeader
        title="Student accounts"
        description="Search the live financial ledger by student, index number, programme, or batch. Account status is derived from invoices, active schedules, pending drafts, and academic restrictions."
      />

      <SectionCard title="Account register" description={`${data?.total ?? 0} matching accounts`}>
        <form
          className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            setOffset(0);
            setAppliedQuery(query.trim());
          }}
        >
          <SearchInput value={query} onChange={setQuery} placeholder="Name, email, or index number" />
          <Select label="Status" value={status} onChange={(event) => { setStatus(event.target.value); setOffset(0); }}>
            <option value="">All statuses</option>
            {STATUSES.map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
          </Select>
          <Select label="Programme" value={programId} onChange={(event) => { setProgramId(event.target.value); setOffset(0); }}>
            <option value="">All programmes</option>
            {programs.map((program) => <option key={program.id} value={program.id}>{program.title}</option>)}
          </Select>
          <div className="flex items-end gap-2">
            <Button type="submit" icon={<Search className="h-3.5 w-3.5" />}>Search</Button>
            <Select aria-label="Batch" value={batchId} onChange={(event) => { setBatchId(event.target.value); setOffset(0); }}>
              <option value="">All batches</option>
              {batches.map((batch) => <option key={batch.id} value={batch.id}>{batch.name}</option>)}
            </Select>
          </div>
        </form>

        {error ? (
          <ErrorState title="Could not load accounts" detail={error} onRetry={load} />
        ) : loading ? (
          <LoadingSkeleton rows={7} />
        ) : (
          <>
            <DataTable columns={columns} rows={data?.items ?? []} caption="Student financial accounts" emptyTitle="No accounts match these filters" />
            <Pagination page={offset / PAGE_SIZE} pageSize={PAGE_SIZE} total={data?.total ?? 0} onPageChange={(page) => setOffset(page * PAGE_SIZE)} />
          </>
        )}
      </SectionCard>

      <div className="flex items-start gap-3 rounded-xl border border-brand-100 bg-brand-50/60 p-4 text-xs text-brand-950">
        <Users className="mt-0.5 h-4 w-4 shrink-0" />
        <p>Opening an account shows its complete statement, payment-plan health, next actionable due date, pending drafts, and any active academic restriction. Bank-draft entries do not reduce the balance until verified.</p>
      </div>
    </div>
  );
}
