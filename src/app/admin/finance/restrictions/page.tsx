"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BookOpenCheck, CalendarClock, Plus, ShieldAlert, ShieldCheck } from "lucide-react";
import {
  DataTable,
  ErrorState,
  LoadingSkeleton,
  SectionCard,
  type Column,
} from "@/components/dashboard/ui";
import { AnimatedModal } from "@/components/ui/motion";
import { Button, Input, Pagination, Tabs, Textarea } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { formatMoney } from "@/lib/api/finance";
import {
  financeWorkspaceApi,
  type AcademicRestriction,
  type FinancialAccount,
  type PageResult,
  type RestrictionActivity,
} from "@/lib/api/finance-workspace";
import {
  datetimeLocalValue,
  errorMessage,
  FinancePageHeader,
  FinanceStatus,
  formatDateTime,
  useFinanceAccess,
} from "@/components/dashboard/finance-workspace";

const FILTERS = ["ALL", "ACTIVE", "LIFTED", "EXPIRED"] as const;
const PAGE_SIZE = 25;
const ACTIVITY_OPTIONS: Array<{ value: RestrictionActivity; label: string }> = [
  { value: "ASSIGNMENTS", label: "Assignments" },
  { value: "ASSIGNMENT_SUBMISSIONS", label: "Submissions" },
  { value: "QUIZZES", label: "Quizzes" },
  { value: "EXAMS", label: "Exams" },
];

function activityLabel(activity: RestrictionActivity) {
  return ACTIVITY_OPTIONS.find((option) => option.value === activity)?.label ?? activity.toLowerCase();
}

export default function RestrictionsPage() {
  const toast = useToast();
  const { canManage } = useFinanceAccess();
  const [rows, setRows] = useState<PageResult<AcademicRestriction> | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("ACTIVE");
  const [studentId, setStudentId] = useState("");
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createKind, setCreateKind] = useState<"restriction" | "exception" | null>(null);
  const [detail, setDetail] = useState<AcademicRestriction | null>(null);
  const [liftReason, setLiftReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await financeWorkspaceApi.restrictions({
        student_id: studentId || undefined,
        status: filter === "ALL" ? undefined : filter,
        limit: PAGE_SIZE,
        offset,
      }));
    } catch (err) {
      setError(errorMessage(err, "Could not load academic restrictions"));
    } finally {
      setLoading(false);
    }
  }, [filter, studentId, offset]);

  useEffect(() => {
    setStudentId(new URLSearchParams(window.location.search).get("student_id") || "");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openDetail = async (restriction: AcademicRestriction) => {
    try {
      setDetail(await financeWorkspaceApi.restriction(restriction.id));
      setLiftReason("");
    } catch (err) {
      toast.error("Could not load restriction", errorMessage(err, "Please try again"));
    }
  };

  const lift = async () => {
    if (!detail) return;
    setBusy(true);
    try {
      const lifted = await financeWorkspaceApi.liftRestriction(detail.id, liftReason.trim());
      setDetail({ ...lifted, events: detail.events });
      toast.success("Restriction lifted", "The activity restriction was lifted and the audit event was recorded.");
      setLiftReason("");
      await load();
      await financeWorkspaceApi.restriction(lifted.id).then(setDetail).catch(() => undefined);
    } catch (err) {
      toast.error("Could not lift restriction", errorMessage(err, "Please review the reason and status"));
    } finally {
      setBusy(false);
    }
  };

  const columns: Column<AcademicRestriction>[] = [
    {
      key: "student",
      header: "Student",
      render: (row) => (
        <div>
          <button onClick={() => void openDetail(row)} className="font-semibold text-brand-700 hover:underline">{row.student_name || "Unnamed student"}</button>
          <p className="mt-0.5 text-xs text-slate-500">{row.index_number || row.student_id.slice(0, 8)}</p>
        </div>
      ),
    },
    { key: "type", header: "Record", render: (row) => <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${row.is_exception ? "bg-brand-50 text-brand-700" : "bg-red-50 text-red-700"}`}>{row.is_exception ? "Exception" : "Restriction"}</span> },
    { key: "activities", header: "Activities", render: (row) => <span className="text-xs text-slate-600">{row.activities.map(activityLabel).join(", ")}</span> },
    { key: "balance", header: "Balance snapshot", hideBelow: "sm", render: (row) => formatMoney(row.balance_snapshot_minor) },
    { key: "end", header: "Ends / expired", hideBelow: "lg", render: (row) => formatDateTime(row.is_exception ? row.exception_until : row.expires_at || row.lifted_at) },
    { key: "created", header: "Created", hideBelow: "md", render: (row) => formatDateTime(row.created_at) },
    { key: "status", header: "Status", render: (row) => <FinanceStatus status={row.status} /> },
    { key: "action", header: "", render: (row) => <Button size="sm" variant="outline" onClick={() => void openDetail(row)}>View</Button> },
  ];

  return (
    <div className="space-y-6">
      <FinancePageHeader
        title="Academic restrictions"
        description="Restrictions and temporary exceptions are activity-specific, server-enforced at assignments, submissions, quizzes, and exams, and preserved with their financial snapshot and event history."
        actions={canManage ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" icon={<ShieldCheck className="h-3.5 w-3.5" />} onClick={() => setCreateKind("exception")}>Grant exception</Button>
            <Button icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setCreateKind("restriction")}>Create restriction</Button>
          </div>
        ) : undefined}
      />

      <SectionCard
        title="Restriction register"
        description="An exception permits only its listed activities until it expires. It does not lift the broader restriction."
        action={<Tabs tabs={FILTERS.map((value) => ({ id: value, label: value === "ALL" ? "All" : value.charAt(0) + value.slice(1).toLowerCase() }))} active={filter} onChange={setFilter} layoutId="restriction-filters" />}
      >
        <div className="mb-4 flex flex-wrap items-end gap-2">
          <Input label="Student ID filter" value={studentId} onChange={(event) => { setStudentId(event.target.value.trim()); setOffset(0); }} placeholder="Optional exact student ID" className="max-w-xs" />
          {studentId && <Button variant="ghost" size="sm" onClick={() => { setStudentId(""); setOffset(0); }}>Clear</Button>}
        </div>
        {error ? (
          <ErrorState title="Could not load restrictions" detail={error} onRetry={load} />
        ) : loading ? (
          <LoadingSkeleton rows={6} />
        ) : (
          <>
            <DataTable columns={columns} rows={rows?.items ?? []} caption="Academic restrictions and exceptions" emptyTitle="No restriction records in this view" />
            <Pagination page={offset / PAGE_SIZE} pageSize={PAGE_SIZE} total={rows?.total ?? 0} onPageChange={(page) => setOffset(page * PAGE_SIZE)} />
          </>
        )}
      </SectionCard>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-red-100 bg-red-50/70 p-4"><div className="flex items-center gap-2 text-red-800"><ShieldAlert className="h-4 w-4" /><p className="text-sm font-semibold">Restriction</p></div><p className="mt-2 text-xs leading-5 text-red-700">Blocks the selected activities immediately. Lifting requires an authorized reason and records the previous financial snapshot.</p></div>
        <div className="rounded-xl border border-brand-100 bg-brand-50/70 p-4"><div className="flex items-center gap-2 text-brand-800"><BookOpenCheck className="h-4 w-4" /><p className="text-sm font-semibold">Temporary exception</p></div><p className="mt-2 text-xs leading-5 text-brand-700">Permits only the selected activities until the UTC end time. Expiry is automatic and restores the underlying restriction.</p></div>
      </div>

      {createKind && canManage && (
        <CreateRestrictionModal
          kind={createKind}
          onClose={() => setCreateKind(null)}
          onCreated={async (message) => {
            setCreateKind(null);
            toast.success(message);
            await load();
          }}
        />
      )}

      <AnimatedModal open={Boolean(detail)} onClose={() => setDetail(null)} maxWidth="max-w-2xl" labelledBy="restriction-detail-title">
        {detail && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><p className="text-[11px] font-semibold uppercase tracking-wider text-brand-600">{detail.is_exception ? "Temporary exception" : "Academic restriction"}</p><h2 id="restriction-detail-title" className="mt-1 text-lg font-bold text-ink-900">{detail.student_name}</h2><p className="mt-1 text-xs text-slate-500">{detail.index_number} · {detail.email}</p></div>
              <FinanceStatus status={detail.status} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Balance snapshot</p><p className="mt-1 font-semibold text-ink-900">{formatMoney(detail.balance_snapshot_minor)}</p></div>
              <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">{detail.is_exception ? "Exception until" : "Expires"}</p><p className="mt-1 font-semibold text-ink-900">{formatDateTime(detail.is_exception ? detail.exception_until : detail.expires_at)}</p></div>
            </div>
            <div><p className="text-xs font-semibold text-slate-500">Activities</p><div className="mt-2 flex flex-wrap gap-2">{detail.activities.map((activity) => <span key={activity} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">{activityLabel(activity)}</span>)}</div></div>
            <div className="rounded-lg border border-slate-200 p-3"><p className="text-xs font-semibold text-slate-500">Reason</p><p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{detail.reason}</p></div>
            {detail.lift_reason && <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800"><span className="font-semibold">Lift reason: </span>{detail.lift_reason}</div>}
            <div>
              <p className="text-xs font-semibold text-slate-500">Event history</p>
              <ol className="mt-2 space-y-2">
                {(detail.events ?? []).map((event) => <li key={event.id} className="flex flex-wrap items-start justify-between gap-2 rounded-lg bg-slate-50 p-3 text-xs"><div><p className="font-semibold text-ink-900">{event.event_type.replaceAll("_", " ")}</p>{event.reason && <p className="mt-1 text-slate-600">{event.reason}</p>}</div><span className="text-slate-400">{formatDateTime(event.created_at)}</span></li>)}
              </ol>
            </div>
            {canManage && !detail.is_exception && detail.status === "ACTIVE" && (
              <div className="border-t border-slate-100 pt-4"><Textarea label="Lift reason" value={liftReason} onChange={(event) => setLiftReason(event.target.value)} rows={2} placeholder="Required authorization reason" /><div className="mt-3 flex justify-end"><Button loading={busy} disabled={liftReason.trim().length < 3} onClick={() => void lift()}>Lift restriction</Button></div></div>
            )}
          </div>
        )}
      </AnimatedModal>
    </div>
  );
}

function CreateRestrictionModal({ kind, onClose, onCreated }: { kind: "restriction" | "exception"; onClose: () => void; onCreated: (message: string) => Promise<void> }) {
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [students, setStudents] = useState<FinancialAccount[]>([]);
  const [studentId, setStudentId] = useState("");
  const [studentLabel, setStudentLabel] = useState("");
  const [activities, setActivities] = useState<RestrictionActivity[]>(ACTIVITY_OPTIONS.map((activity) => activity.value));
  const [reason, setReason] = useState("");
  const [endAt, setEndAt] = useState(kind === "exception" ? datetimeLocalValue(48) : "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (query.trim().length < 2) { setStudents([]); return; }
    let cancelled = false;
    const timer = setTimeout(() => {
      financeWorkspaceApi.accounts({ q: query.trim(), limit: 8 }).then((result) => { if (!cancelled) setStudents(result.items); }).catch(() => { if (!cancelled) setStudents([]); });
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [query]);

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      if (kind === "restriction") {
        await financeWorkspaceApi.createRestriction({ student_id: studentId, reason: reason.trim(), activities, expires_at: endAt ? new Date(endAt).toISOString() : undefined });
      } else {
        await financeWorkspaceApi.createException({ student_id: studentId, reason: reason.trim(), activities, exception_until: new Date(endAt).toISOString() });
      }
      await onCreated(kind === "restriction" ? "Academic restriction created" : "Temporary exception created");
    } catch (err) {
      const message = errorMessage(err, "Could not create this record");
      setError(message);
      toast.error("Record not created", message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatedModal open onClose={onClose} maxWidth="max-w-xl" labelledBy="create-restriction-title">
      <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <div><p className="text-[11px] font-semibold uppercase tracking-wider text-brand-600">Activity access control</p><h2 id="create-restriction-title" className="mt-1 text-lg font-bold text-ink-900">{kind === "restriction" ? "Create academic restriction" : "Grant temporary exception"}</h2><p className="mt-1 text-sm text-slate-500">The current financial position is snapshotted. All actions are enforced by the backend at the activity endpoint.</p></div>
        {error && <ErrorState title="Could not create record" detail={error} />}
        <div className="relative">
          <Input label="Find student" value={studentLabel || query} onChange={(event) => { setStudentLabel(""); setQuery(event.target.value); setStudentId(""); }} placeholder="Name, email, or index number" />
          {query && !studentLabel && <div className="absolute left-0 right-0 top-full z-10 mt-1 max-h-52 overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg">{students.map((student) => <button type="button" key={student.student_id} onClick={() => { setStudentId(student.student_id); setStudentLabel(student.student_name || student.index_number || student.student_id); setQuery(""); }} className="block w-full px-3 py-2 text-left hover:bg-slate-50"><p className="text-sm font-medium text-ink-900">{student.student_name}</p><p className="text-xs text-slate-500">{student.index_number} · {student.email}</p></button>)}</div>}
        </div>
        <Input label="Student ID" value={studentId} readOnly placeholder="Selected from search" />
        <fieldset><legend className="text-xs font-medium text-ink-800">Activities</legend><div className="mt-2 grid gap-2 sm:grid-cols-4">{ACTIVITY_OPTIONS.map((activity) => <label key={activity.value} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700"><input type="checkbox" checked={activities.includes(activity.value)} onChange={(event) => setActivities((current) => event.target.checked ? [...current, activity.value] : current.filter((value) => value !== activity.value))} />{activity.label}</label>)}</div></fieldset>
        <Textarea label="Reason" value={reason} onChange={(event) => setReason(event.target.value)} required minLength={3} rows={3} placeholder="Document the authorization or exception rationale" />
        <Input label={kind === "restriction" ? "Expires at (optional)" : "Exception ends at"} type="datetime-local" value={endAt} onChange={(event) => setEndAt(event.target.value)} required={kind === "exception"} />
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" loading={submitting} disabled={!studentId || activities.length === 0 || reason.trim().length < 3 || (kind === "exception" && !endAt)}>{kind === "restriction" ? "Create restriction" : "Grant exception"}</Button></div>
      </form>
    </AnimatedModal>
  );
}
