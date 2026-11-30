"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Download, Landmark, Plus, Receipt as ReceiptIcon, XCircle } from "lucide-react";
import {
  DataTable,
  ErrorState,
  LoadingSkeleton,
  SectionCard,
  type Column,
} from "@/components/dashboard/ui";
import { AnimatedModal } from "@/components/ui/motion";
import { Button, Input, Select, Tabs, Textarea } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { financeApi, formatMoney, type Installment, type Invoice, type ReceiptDocument } from "@/lib/api/finance";
import {
  financeWorkspaceApi,
  type FinancialAccount,
  type PaymentDetail,
  type WorkspacePayment,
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

const FILTERS = ["ALL", "PENDING_VERIFICATION", "SUCCESS", "REJECTED", "REVERSED", "FAILED"] as const;

export default function BankDraftsPage() {
  const toast = useToast();
  const { canRecord, canVerify } = useFinanceAccess();
  const [payments, setPayments] = useState<WorkspacePayment[]>([]);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("PENDING_VERIFICATION");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [detail, setDetail] = useState<PaymentDetail | null>(null);
  const [receipt, setReceipt] = useState<ReceiptDocument | null>(null);
  const [action, setAction] = useState<{ type: "verify" | "reject" | "reverse"; payment: WorkspacePayment } | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setPayments(await financeWorkspaceApi.payments({
        status: filter === "ALL" ? undefined : filter,
        limit: 200,
      }));
    } catch (err) {
      setError(errorMessage(err, "Could not load payment transactions"));
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load]);

  const openPayment = async (payment: WorkspacePayment) => {
    setDetail(null);
    setReceipt(null);
    try {
      const result = await financeWorkspaceApi.payment(payment.id);
      setDetail(result);
      const receiptRow = (await financeApi.receipts().catch(() => [])).find((row) => row.payment_id === payment.id && !row.voided_at);
      if (receiptRow) setReceipt(await financeWorkspaceApi.receiptDocument(receiptRow.id));
    } catch (err) {
      toast.error("Could not load payment", errorMessage(err, "Please try again"));
    }
  };

  const runAction = async () => {
    if (!action) return;
    setBusy(true);
    try {
      if (action.type === "verify") {
        await financeApi.verifyPayment(action.payment.id);
        toast.success("Payment verified", "The central finance ledger, invoice, schedule, and receipt were updated.");
      } else if (action.type === "reject") {
        await financeWorkspaceApi.rejectBankDraft(action.payment.id, reason.trim());
        toast.success("Bank draft rejected", "The pending draft was rejected without posting a payment.");
      } else {
        await financeApi.reversePayment(action.payment.id, reason.trim());
        toast.success("Payment reversed", "Allocations were clawed back and the receipt was voided.");
      }
      setAction(null);
      setReason("");
      setDetail(null);
      await load();
    } catch (err) {
      toast.error("Action failed", errorMessage(err, "The payment could not be updated"));
    } finally {
      setBusy(false);
    }
  };

  const columns: Column<WorkspacePayment>[] = [
    {
      key: "payment",
      header: "Draft / payment",
      render: (row) => (
        <div>
          <button onClick={() => void openPayment(row)} className="font-mono text-xs font-semibold text-brand-700 hover:underline">{row.reference}</button>
          <p className="mt-0.5 text-xs text-slate-500">{row.bank_draft_number || row.channel || "Online payment"}</p>
        </div>
      ),
    },
    {
      key: "student",
      header: "Student",
      render: (row) => (
        <div>
          <p className="font-medium text-ink-900">{row.payer_name || row.payer_email || "—"}</p>
          <p className="text-xs text-slate-400">{row.index_number || row.student_id?.slice(0, 8)}</p>
        </div>
      ),
    },
    { key: "bank", header: "Bank", hideBelow: "md", render: (row) => row.bank_name || "—" },
    { key: "date", header: "Payment date", hideBelow: "sm", render: (row) => formatDate(row.payment_date || row.created_at) },
    { key: "amount", header: "Amount", render: (row) => <span className="font-semibold tabular-nums text-ink-900">{formatMoney(row.amount_minor, row.currency)}</span> },
    { key: "status", header: "Status", render: (row) => <FinanceStatus status={row.status} /> },
    {
      key: "action",
      header: "",
      render: (row) => <Button size="sm" variant="outline" onClick={() => void openPayment(row)}>Review</Button>,
    },
  ];

  return (
    <div className="space-y-6">
      <FinancePageHeader
        title="Bank drafts & payments"
        description="Record a bank draft once, review its private evidence, then verify or reject it. Verification is the only action that posts money to the invoice and installment ledger."
        actions={canRecord ? <Button icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setShowForm(true)}>Record bank draft</Button> : undefined}
      />

      <SectionCard
        title="Payment review queue"
        description="Pending drafts suppress overdue/default only for the invoice or installment they target. They never count as collected funds."
        action={<Tabs tabs={FILTERS.map((value) => ({ id: value, label: value === "ALL" ? "All" : value.replaceAll("_", " ").toLowerCase() }))} active={filter} onChange={setFilter} layoutId="payment-filters" />}
      >
        {error ? (
          <ErrorState title="Could not load payments" detail={error} onRetry={load} />
        ) : loading ? (
          <LoadingSkeleton rows={6} />
        ) : (
          <DataTable columns={columns} rows={payments} caption="Bank drafts and payments" emptyTitle="No payments in this view" />
        )}
      </SectionCard>

      {showForm && canRecord && (
        <BankDraftForm
          onClose={() => setShowForm(false)}
          onCreated={async () => {
            setShowForm(false);
            setFilter("PENDING_VERIFICATION");
            toast.success("Bank draft recorded", "The draft is pending verification and no balance has been posted yet.");
            await load();
          }}
        />
      )}

      <AnimatedModal open={Boolean(detail)} onClose={() => setDetail(null)} maxWidth="max-w-2xl" labelledBy="payment-detail-title">
        {detail && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-600">Payment detail</p>
                <h2 id="payment-detail-title" className="mt-1 font-mono text-lg font-bold text-ink-900">{detail.payment.reference}</h2>
                <div className="mt-2 flex items-center gap-2"><FinanceStatus status={detail.payment.status} /><span className="text-sm font-bold tabular-nums text-ink-900">{formatMoney(detail.payment.amount_minor, detail.payment.currency)}</span></div>
              </div>
              {detail.payment.attachment_name && (
                <Button size="sm" variant="outline" icon={<Download className="h-3.5 w-3.5" />} onClick={() => financeWorkspaceApi.downloadAttachment(detail.payment.id).catch((err) => toast.error("Download failed", errorMessage(err, "Could not download attachment")))}>
                  Evidence
                </Button>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Detail label="Student" value={detail.student_name || "—"} />
              <Detail label="Index number" value={detail.index_number || "—"} />
              <Detail label="Email" value={detail.email || detail.payment.payer_email || "—"} />
              <Detail label="Invoice" value={detail.invoice?.invoice_number || "—"} />
              <Detail label="Bank" value={detail.payment.bank_name || detail.payment.channel || "—"} />
              <Detail label="Draft number" value={detail.payment.bank_draft_number || "—"} />
              <Detail label="Payment date" value={formatDate(detail.payment.payment_date)} />
              <Detail label="Received" value={formatDate(detail.payment.received_date)} />
              <Detail label="Recorded by" value={detail.payment.received_by_user_id || "—"} />
              <Detail label="Verified" value={formatDateTime(detail.payment.verified_at)} />
            </div>

            {detail.payment.notes && <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs font-semibold text-slate-500">Notes</p><p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{detail.payment.notes}</p></div>}
            {detail.payment.rejection_reason && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-800"><span className="font-semibold">Rejection: </span>{detail.payment.rejection_reason}</div>}
            {detail.payment.reversal_reason && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-800"><span className="font-semibold">Reversal: </span>{detail.payment.reversal_reason}</div>}

            {receipt && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                <div className="flex items-start gap-3">
                  <ReceiptIcon className="mt-0.5 h-5 w-5 text-emerald-600" />
                  <div>
                    <p className="text-sm font-semibold text-emerald-900">Receipt {receipt.receipt_number}</p>
                    <p className="mt-1 text-xs text-emerald-800">{formatMoney(receipt.amount_minor, receipt.currency)} · issued {formatDate(receipt.issued_at)}</p>
                    <p className="mt-1 text-xs text-emerald-700">{receipt.payer_name} · {receipt.index_number || "No index number"}</p>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
              <Button variant="ghost" onClick={() => setDetail(null)}>Close</Button>
              {canVerify && detail.payment.status === "PENDING_VERIFICATION" && (
                <>
                  <Button variant="outline" icon={<XCircle className="h-3.5 w-3.5" />} onClick={() => { setAction({ type: "reject", payment: detail.payment }); setReason(""); }}>Reject draft</Button>
                  <Button icon={<CheckCircle2 className="h-3.5 w-3.5" />} onClick={() => { setAction({ type: "verify", payment: detail.payment }); setReason(""); }}>Verify & post</Button>
                </>
              )}
              {canVerify && detail.payment.status === "SUCCESS" && (
                <Button variant="danger" onClick={() => { setAction({ type: "reverse", payment: detail.payment }); setReason(""); }}>Reverse payment</Button>
              )}
            </div>
          </div>
        )}
      </AnimatedModal>

      <AnimatedModal open={Boolean(action)} onClose={() => { setAction(null); setReason(""); }} maxWidth="max-w-md" labelledBy="payment-action-title">
        {action && (
          <div>
            <h2 id="payment-action-title" className="text-base font-semibold text-ink-900">
              {action.type === "verify" ? "Verify and post this bank draft?" : action.type === "reject" ? "Reject this bank draft?" : "Reverse this verified payment?"}
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              {action.type === "verify"
                ? "This atomically updates the payment, invoice, active installment, account, notification, audit log, and unique receipt."
                : "The reason is required and will be stored in the audit history."}
            </p>
            {action.type !== "verify" && (
              <Textarea className="mt-4" label="Reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Required audit reason" rows={3} />
            )}
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => { setAction(null); setReason(""); }}>Cancel</Button>
              <Button variant={action.type === "verify" ? "primary" : "danger"} loading={busy} disabled={action.type !== "verify" && reason.trim().length < 3} onClick={() => void runAction()}>
                {action.type === "verify" ? "Verify & post" : action.type === "reject" ? "Reject draft" : "Reverse payment"}
              </Button>
            </div>
          </div>
        )}
      </AnimatedModal>
    </div>
  );
}

function BankDraftForm({ onClose, onCreated }: { onClose: () => void; onCreated: () => Promise<void> }) {
  const toast = useToast();
  const [studentQuery, setStudentQuery] = useState("");
  const [students, setStudents] = useState<FinancialAccount[]>([]);
  const [studentId, setStudentId] = useState("");
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [planInstallments, setPlanInstallments] = useState<Installment[]>([]);
  const [invoiceId, setInvoiceId] = useState("");
  const [installmentId, setInstallmentId] = useState("");
  const [bankName, setBankName] = useState("");
  const [draftNumber, setDraftNumber] = useState("");
  const [paymentDate, setPaymentDate] = useState(dateInputValue());
  const [receivedDate, setReceivedDate] = useState(dateInputValue());
  const [category, setCategory] = useState("TUITION");
  const [payerEmail, setPayerEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [searching, setSearching] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (studentQuery.trim().length < 2) {
      setStudents([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const result = await financeWorkspaceApi.accounts({ q: studentQuery.trim(), limit: 8 });
        if (!cancelled) setStudents(result.items);
      } catch {
        if (!cancelled) setStudents([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [studentQuery]);

  const selectStudent = async (value: string) => {
    setStudentId(value);
    setInvoiceId("");
    setInstallmentId("");
    if (!value) return;
    try {
      const [nextAccount, nextInvoices] = await Promise.all([
        financeWorkspaceApi.account(value),
        financeApi.invoices({ student_id: value, limit: 100 }),
      ]);
      setInvoices(nextInvoices.filter((invoice) => invoice.status !== "CANCELLED" && invoice.status !== "PAID" && invoice.balance_minor > 0));
      setPayerEmail(nextAccount.email || "");
    } catch (err) {
      setError(errorMessage(err, "Could not load the selected student"));
    }
  };

  const selectedInvoice = invoices.find((invoice) => invoice.id === invoiceId);
  const selectedInstallment = planInstallments.find((installment) => installment.id === installmentId);
  const amountMinor = selectedInstallment?.balance_minor ?? selectedInvoice?.balance_minor ?? 0;

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await financeWorkspaceApi.createBankDraft({
        student_id: studentId,
        invoice_id: invoiceId,
        installment_id: installmentId || undefined,
        bank_draft_number: draftNumber.trim(),
        bank_name: bankName.trim(),
        amount_minor: amountMinor,
        payment_date: paymentDate,
        received_date: receivedDate,
        payment_category: category || undefined,
        payer_email: payerEmail.trim(),
        notes: notes.trim() || undefined,
        file,
      });
      await onCreated();
    } catch (err) {
      setError(errorMessage(err, "Could not record the bank draft"));
      toast.error("Bank draft not recorded", errorMessage(err, "Please review the form"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatedModal open onClose={onClose} maxWidth="max-w-3xl" labelledBy="bank-draft-form-title">
      <form className="space-y-5" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-600">New payment</p>
          <h2 id="bank-draft-form-title" className="mt-1 text-lg font-bold text-ink-900">Record bank draft</h2>
          <p className="mt-1 text-sm text-slate-500">The amount is fixed to the server-side invoice or active-installment balance. Attach a PDF or image as private evidence.</p>
        </div>

        {error && <ErrorState title="Could not record draft" detail={error} />}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="relative">
            <Input label="Find student" value={studentQuery} onChange={(event) => setStudentQuery(event.target.value)} placeholder="Name, email, or index number" />
            {studentQuery && (
              <div className="absolute left-0 right-0 top-full z-10 mt-1 max-h-56 overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                {searching ? <p className="p-3 text-xs text-slate-500">Searching…</p> : students.map((student) => (
                  <button key={student.student_id} type="button" onClick={() => { void selectStudent(student.student_id); setStudentQuery(student.student_name || student.index_number || student.student_id); }} className="block w-full px-3 py-2 text-left hover:bg-slate-50">
                    <p className="text-sm font-medium text-ink-900">{student.student_name}</p><p className="text-xs text-slate-500">{student.index_number} · {student.email}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
          <Input label="Student ID" value={studentId} readOnly placeholder="Selected from search" />
          <Select label="Invoice" value={invoiceId} onChange={async (event) => {
            setInvoiceId(event.target.value);
            setInstallmentId("");
            setPlanInstallments([]);
            if (!event.target.value) return;
            try {
              const plan = await financeApi.planForInvoice(event.target.value);
              setPlanInstallments(plan.status === "ACTIVE" ? plan.installments.filter((installment) => installment.balance_minor > 0) : []);
            } catch {
              setPlanInstallments([]);
            }
          }} required>
            <option value="">Select outstanding invoice</option>
            {invoices.map((invoice) => <option key={invoice.id} value={invoice.id}>{invoice.invoice_number} · {formatMoney(invoice.balance_minor, invoice.currency)}</option>)}
          </Select>
          <Select label="Installment target (optional)" value={installmentId} onChange={(event) => setInstallmentId(event.target.value)}>
            <option value="">Whole invoice balance</option>
            {planInstallments.map((installment) => <option key={installment.id} value={installment.id}>{installment.installment_number === 1 ? "Deposit" : `Installment ${installment.installment_number}`} · {formatMoney(installment.balance_minor)} · due {installment.due_date}</option>)}
          </Select>
          <Input label="Bank name" value={bankName} onChange={(event) => setBankName(event.target.value)} required minLength={2} placeholder="e.g. Ghana Commercial Bank" />
          <Input label="Bank draft number" value={draftNumber} onChange={(event) => setDraftNumber(event.target.value)} required minLength={2} placeholder="Unique draft / slip number" />
          <Input label="Payment date" type="date" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} required />
          <Input label="Received date" type="date" value={receivedDate} onChange={(event) => setReceivedDate(event.target.value)} required />
          <Input label="Payer email" type="email" value={payerEmail} onChange={(event) => setPayerEmail(event.target.value)} required />
          <Select label="Payment category" value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="TUITION">Tuition</option><option value="REGISTRATION">Registration</option><option value="EXAMINATION">Examination</option><option value="OTHER">Other</option>
          </Select>
          <Input label="Amount (GHS)" value={(amountMinor / 100).toFixed(2)} readOnly hint="Calculated from the selected balance; cannot be edited" />
          <Input label="Private evidence (optional)" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
        </div>
        <Textarea label="Notes (optional)" value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} placeholder="Teller, branch, deposit context, or review notes" />

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <span className="inline-flex items-center gap-2"><Landmark className="h-4 w-4" />Recording creates a pending transaction only. Verify after evidence review.</span>
          <span className="font-bold tabular-nums">{formatMoney(amountMinor)}</span>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={submitting} disabled={!studentId || !invoiceId || !bankName.trim() || draftNumber.trim().length < 2 || !payerEmail.trim() || amountMinor <= 0}>Record pending draft</Button>
        </div>
      </form>
    </AnimatedModal>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-3"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 break-words text-sm font-medium text-ink-900">{value}</p></div>;
}
