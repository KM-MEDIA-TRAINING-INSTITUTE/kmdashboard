"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  BarChart3,
  BookOpenCheck,
  CircleDollarSign,
  FileClock,
  Landmark,
  Settings2,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { StatusBadge } from "@/components/dashboard/ui";
import { PageHeader } from "@/components/ui/primitives";
import { ApiError } from "@/lib/api/client";
import { FINANCE_MANAGER_ROLES, type FinanceRole } from "@/lib/api/finance-workspace";

export const FINANCE_NAVIGATION: Array<{ href: string; label: string; icon: LucideIcon; managerOnly?: boolean }> = [
  { href: "/admin/finance", label: "Overview", icon: CircleDollarSign },
  { href: "/admin/finance/accounts", label: "Accounts", icon: Users },
  { href: "/admin/finance/bank-drafts", label: "Bank drafts", icon: Landmark },
  { href: "/admin/finance/plans", label: "Payment plans", icon: FileClock },
  { href: "/admin/finance/restrictions", label: "Restrictions", icon: BookOpenCheck },
  { href: "/admin/finance/reports", label: "Reports & exports", icon: BarChart3 },
  { href: "/admin/finance/policy", label: "Policy", icon: Settings2, managerOnly: true },
];

export function FinanceSubnav() {
  const pathname = usePathname();
  const { canManage } = useFinanceAccess();
  return (
    <nav
      aria-label="Finance workspace"
      className="mb-6 flex gap-1 overflow-x-auto rounded-xl border border-slate-200/80 bg-white p-1.5 shadow-[var(--shadow-card)]"
    >
      {FINANCE_NAVIGATION.filter((item) => !item.managerOnly || canManage).map((item) => {
        const active =
          item.href === "/admin/finance"
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              active
                ? "bg-brand-50 text-brand-800"
                : "text-slate-600 hover:bg-slate-50 hover:text-ink-900"
            }`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function useFinanceAccess() {
  const { user } = useAuth();
  const roles = (user?.roles ?? []) as FinanceRole[];
  const canManage = roles.some((role) => FINANCE_MANAGER_ROLES.includes(role));
  return {
    canManage,
    canRecord: canManage || roles.includes("FINANCE_OFFICER"),
    canVerify: canManage,
    canExport: canManage,
  };
}

export function FinancePageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <PageHeader
      eyebrow="Finance office"
      title={title}
      description={description}
      breadcrumbs={[
        { label: "Dashboard", href: useAuthHome() },
        { label: "Finance", href: "/admin/finance" },
        { label: title },
      ]}
      actions={actions}
    />
  );
}

function useAuthHome(): string {
  const { user } = useAuth();
  if (!user) return "/admin/finance";
  if (user.roles.includes("ADMIN")) return "/dashboard/admin";
  if (user.roles.includes("SUPERADMIN")) return "/dashboard/superadmin";
  return "/admin/finance";
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "2-digit" });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatStatus(value: string): string {
  return value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (char) => char.toUpperCase());
}

export function FinanceStatus({ status }: { status: string }) {
  return <StatusBadge status={status} label={formatStatus(status)} />;
}

export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

export function dateInputValue(value: Date = new Date()): string {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function datetimeLocalValue(offsetHours = 24): string {
  const value = new Date(Date.now() + offsetHours * 60 * 60 * 1000);
  value.setMinutes(value.getMinutes() - value.getTimezoneOffset());
  return value.toISOString().slice(0, 16);
}
