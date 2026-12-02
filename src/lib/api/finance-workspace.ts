import { api, apiDownload, apiForm, downloadBlob } from "./client";
import type { Invoice, PaymentPlan, ReceiptDocument } from "./finance";

export type FinanceRole = "ADMIN" | "SUPERADMIN" | "FINANCIAL_ACCOUNTANT" | "FINANCE_OFFICER";
export type ReportType = "accounts" | "invoices" | "payments" | "installments" | "collections" | "restrictions";
export type ExportFormat = "csv" | "xlsx" | "pdf";
export type PlanFrequency = "MONTHLY" | "BI_MONTHLY";
export type RestrictionActivity = "ASSIGNMENTS" | "ASSIGNMENT_SUBMISSIONS" | "QUIZZES" | "EXAMS";

export const FINANCE_ROLES: FinanceRole[] = [
  "ADMIN",
  "SUPERADMIN",
  "FINANCIAL_ACCOUNTANT",
  "FINANCE_OFFICER",
];

export const FINANCE_MANAGER_ROLES: FinanceRole[] = [
  "ADMIN",
  "SUPERADMIN",
  "FINANCIAL_ACCOUNTANT",
];

export interface PageResult<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface FinancePolicy {
  id: string;
  deposit_percent: number;
  deferral_months: number;
  settlement_months: number;
  grace_period_days: number;
  automatic_restrictions: boolean;
  clearance_percent: number;
  reinstatement_mode: "AUTOMATIC" | "AUTHORIZED";
  updated_by_user_id: string | null;
  updated_at: string | null;
}

export interface InstallmentHealth {
  installment_id: string;
  installment_number: number;
  amount_minor: number;
  amount_paid_minor: number;
  balance_minor: number;
  due_date: string | null;
  grace_end: string | null;
  days_overdue: number;
  pending_payment: boolean;
  derived_status: string;
}

export interface PlanHealth {
  plan_id: string;
  status: string;
  grace_period_days: number;
  overdue: boolean;
  default: boolean;
  installments: InstallmentHealth[];
}

export interface WorkspacePlan extends PaymentPlan {
  plan_type: string | null;
  deposit_minor: number | null;
  outstanding_minor: number | null;
  commencement_date: string | null;
  frequency_months: number | null;
  grace_period_days: number;
  version: number;
  extension_days: number;
  approved_at: string | null;
  health: PlanHealth;
}

export interface FinancialAccount {
  id: string;
  account_number: string;
  student_id: string;
  student_name: string | null;
  email: string | null;
  index_number: string | null;
  program_id: string | null;
  program_title: string | null;
  batch_id: string | null;
  batch_name: string | null;
  currency: string;
  billed_minor: number;
  paid_minor: number;
  balance_minor: number;
  invoice_count: number;
  pending_minor: number;
  financial_status: string;
  next_due_date: string | null;
  restricted: boolean;
  active_restriction_id: string | null;
  plan_count: number;
  plans: PlanHealth[];
}

export interface StatementEvent {
  type: "INVOICE" | "PAYMENT" | "BANK_DRAFT" | "REVERSAL";
  at: string | null;
  reference: string;
  description: string;
  debit_minor: number;
  credit_minor: number;
  status: string;
}

export interface FinancialStatement {
  account: FinancialAccount;
  events: StatementEvent[];
  generated_at: string;
}

export interface WorkspacePayment {
  id: string;
  reference: string;
  purpose: string;
  status: string;
  amount_minor: number;
  currency: string;
  channel: string | null;
  payer_email: string;
  charge_id: string | null;
  installment_id: string | null;
  payment_source: string;
  student_id: string | null;
  bank_draft_number: string | null;
  bank_name: string | null;
  payment_date: string | null;
  received_date: string | null;
  payment_category: string | null;
  received_by_user_id: string | null;
  notes: string | null;
  attachment_name: string | null;
  attachment_mime_type: string | null;
  attachment_size: number | null;
  verified_by_user_id: string | null;
  rejected_at: string | null;
  rejected_by_user_id: string | null;
  rejection_reason: string | null;
  reversed_at: string | null;
  reversed_by_user_id: string | null;
  reversal_reason: string | null;
  prior_balance_minor: number | null;
  remaining_balance_minor: number | null;
  verified_at: string | null;
  created_at: string | null;
  payer_name?: string | null;
  index_number?: string | null;
  invoice_number?: string | null;
}

export interface PaymentDetail {
  payment: WorkspacePayment;
  invoice: Invoice | null;
  student_id: string | null;
  student_name: string | null;
  email: string | null;
  index_number: string | null;
}

export interface PlanRevision {
  id: string;
  payment_plan_id: string;
  version: number;
  snapshot: Record<string, unknown>;
  reason: string;
  created_by_user_id: string | null;
  created_at: string;
}

export interface RestrictionEvent {
  id: string;
  event_type: string;
  from_status: string | null;
  to_status: string | null;
  reason: string | null;
  snapshot: Record<string, unknown> | null;
  actor_user_id: string | null;
  created_at: string;
}

export interface AcademicRestriction {
  id: string;
  student_id: string;
  student_name: string | null;
  email: string | null;
  index_number: string | null;
  status: string;
  reason: string;
  activities: RestrictionActivity[];
  balance_snapshot_minor: number;
  financial_snapshot: Record<string, unknown> | null;
  is_exception: boolean;
  exception_until: string | null;
  starts_at: string;
  expires_at: string | null;
  lifted_at: string | null;
  lifted_by_user_id: string | null;
  lift_reason: string | null;
  created_by_user_id: string | null;
  created_at: string;
  events?: RestrictionEvent[];
}

export interface FinanceAnalytics {
  total_accounts: number;
  active_plans: number;
  defaults: number;
  restricted_students: number;
  fully_paid_students: number;
  pending_bank_drafts: number;
  pending_bank_draft_minor: number;
  collection_trends: Array<{ month: string; amount_minor: number; count: number }>;
  programme_performance: Array<{
    program_id: string;
    program_title: string;
    billed_minor: number;
    paid_minor: number;
    balance_minor: number;
  }>;
  batch_performance: Array<{
    batch_id: string;
    batch_name: string | null;
    billed_minor: number;
    paid_minor: number;
    balance_minor: number;
  }>;
}

export interface FinanceReport {
  title: string;
  columns: Array<{ key: string; label: string }>;
  rows: Array<Record<string, string | number | boolean | null>>;
  summary: Record<string, string | number | boolean | null>;
  generated_at: string;
}

export interface BankDraftInput {
  student_id: string;
  invoice_id: string;
  installment_id?: string;
  bank_draft_number: string;
  bank_name: string;
  amount_minor?: number;
  payment_date: string;
  received_date: string;
  payment_category?: string;
  payer_email: string;
  notes?: string;
  file?: File | null;
}

export interface AccountFilters {
  q?: string;
  program_id?: string;
  batch_id?: string;
  status?: string;
  limit?: number;
  offset?: number;
}

export interface ReportFilters {
  report_type: ReportType;
  date_from?: string;
  date_to?: string;
  program_id?: string;
  batch_id?: string;
  status?: string;
  student_id?: string;
}

function query(values: Record<string, string | number | boolean | undefined>): string {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined && value !== "") params.set(key, String(value));
  });
  const encoded = params.toString();
  return encoded ? `?${encoded}` : "";
}

function download(blob: Blob, filename: string): void {
  downloadBlob(blob, filename);
}

export const financeWorkspaceApi = {
  policy(): Promise<FinancePolicy> {
    return api<FinancePolicy>("/finance-workspace/policy");
  },

  updatePolicy(payload: Omit<FinancePolicy, "id" | "updated_by_user_id" | "updated_at">): Promise<FinancePolicy> {
    return api<FinancePolicy>("/finance-workspace/policy", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  accounts(filters: AccountFilters = {}): Promise<PageResult<FinancialAccount>> {
    return api<PageResult<FinancialAccount>>(`/finance-workspace/accounts${query({ ...filters })}`);
  },

  account(studentId: string): Promise<FinancialAccount> {
    return api<FinancialAccount>(`/finance-workspace/accounts/${studentId}`);
  },

  statement(studentId: string): Promise<FinancialStatement> {
    return api<FinancialStatement>(`/finance-workspace/accounts/${studentId}/statement`);
  },

  plans(filters: { student_id?: string; invoice_id?: string; status?: string; limit?: number; offset?: number } = {}): Promise<PageResult<WorkspacePlan>> {
    return api<PageResult<WorkspacePlan>>(`/finance-workspace/plans${query({ ...filters })}`);
  },

  plan(planId: string): Promise<WorkspacePlan> {
    return api<WorkspacePlan>(`/finance-workspace/plans/${planId}`);
  },

  createPlan(invoiceId: string, payload: { frequency: PlanFrequency; commencement_date: string; approve: boolean }): Promise<WorkspacePlan> {
    return api<WorkspacePlan>(`/finance-workspace/invoices/${invoiceId}/policy-plans`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  approvePlan(planId: string): Promise<WorkspacePlan> {
    return api<WorkspacePlan>(`/finance-workspace/plans/${planId}/approve`, { method: "POST" });
  },

  modifyPlan(planId: string, payload: { plan_name?: string; commencement_date?: string; reason: string }): Promise<WorkspacePlan> {
    return api<WorkspacePlan>(`/finance-workspace/plans/${planId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  extendPlan(planId: string, days: number, reason: string): Promise<WorkspacePlan> {
    return api<WorkspacePlan>(`/finance-workspace/plans/${planId}/extend`, {
      method: "POST",
      body: JSON.stringify({ days, reason }),
    });
  },

  revisions(planId: string): Promise<PlanRevision[]> {
    return api<PlanRevision[]>(`/finance-workspace/plans/${planId}/revisions`);
  },

  createBankDraft(input: BankDraftInput): Promise<WorkspacePayment> {
    const form = new FormData();
    Object.entries(input).forEach(([key, value]) => {
      if (key === "file" || value === undefined || value === null || value === "") return;
      form.append(key, String(value));
    });
    if (input.file) form.append("file", input.file);
    return apiForm<WorkspacePayment>("/finance-workspace/bank-drafts", form);
  },

  payments(params: { status?: string; limit?: number } = {}): Promise<WorkspacePayment[]> {
    return api<WorkspacePayment[]>(`/payments${query({ ...params })}`);
  },

  payment(paymentId: string): Promise<PaymentDetail> {
    return api<PaymentDetail>(`/finance-workspace/payments/${paymentId}`);
  },

  rejectBankDraft(paymentId: string, reason: string): Promise<WorkspacePayment> {
    return api<WorkspacePayment>(`/finance-workspace/payments/${paymentId}/reject`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    });
  },

  async downloadAttachment(paymentId: string): Promise<void> {
    const result = await apiDownload(`/finance-workspace/payments/${paymentId}/attachment`);
    download(result.blob, result.filename || "bank-draft-attachment");
  },

  receiptDocument(receiptId: string): Promise<ReceiptDocument> {
    return api<ReceiptDocument>(`/finance-workspace/receipts/${receiptId}/document`);
  },

  restrictions(filters: { student_id?: string; status?: string; limit?: number; offset?: number } = {}): Promise<PageResult<AcademicRestriction>> {
    return api<PageResult<AcademicRestriction>>(`/finance-workspace/restrictions${query({ ...filters })}`);
  },

  restriction(restrictionId: string): Promise<AcademicRestriction> {
    return api<AcademicRestriction>(`/finance-workspace/restrictions/${restrictionId}`);
  },

  createRestriction(payload: { student_id: string; reason: string; activities: RestrictionActivity[]; expires_at?: string }): Promise<AcademicRestriction> {
    return api<AcademicRestriction>("/finance-workspace/restrictions", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  createException(payload: { student_id: string; reason: string; activities: RestrictionActivity[]; exception_until: string }): Promise<AcademicRestriction> {
    return api<AcademicRestriction>("/finance-workspace/restrictions/exceptions", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  liftRestriction(restrictionId: string, reason: string): Promise<AcademicRestriction> {
    return api<AcademicRestriction>(`/finance-workspace/restrictions/${restrictionId}/lift`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    });
  },

  analytics(): Promise<FinanceAnalytics> {
    return api<FinanceAnalytics>("/finance-workspace/analytics");
  },

  report(filters: ReportFilters): Promise<FinanceReport> {
    return api<FinanceReport>(`/finance-workspace/reports${query({ ...filters })}`);
  },

  async exportReport(filters: ReportFilters, format: ExportFormat): Promise<void> {
    const result = await apiDownload(`/finance-workspace/reports/${filters.report_type}/export${query({ ...filters, format })}`);
    download(result.blob, result.filename || `${filters.report_type}-report.${format}`);
  },

  studentAccount(): Promise<FinancialAccount> {
    return api<FinancialAccount>("/finance-workspace/student/account");
  },

  studentStatement(): Promise<FinancialStatement> {
    return api<FinancialStatement>("/finance-workspace/student/statement");
  },

  async exportStudentStatement(format: ExportFormat): Promise<void> {
    const result = await apiDownload(`/finance-workspace/student/statement/export${query({ format })}`);
    download(result.blob, result.filename || `financial-statement.${format}`);
  },
};
