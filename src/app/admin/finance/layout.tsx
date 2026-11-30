"use client";

import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { FinanceSubnav } from "@/components/dashboard/finance-workspace";
import { RouteGuard } from "@/components/route-guard";
import { FINANCE_ROLES } from "@/lib/api/finance-workspace";

export default function FinanceLayout({ children }: { children: ReactNode }) {
  return (
    <RouteGuard allowedRoles={FINANCE_ROLES}>
      <AppShell>
        <FinanceSubnav />
        {children}
      </AppShell>
    </RouteGuard>
  );
}
