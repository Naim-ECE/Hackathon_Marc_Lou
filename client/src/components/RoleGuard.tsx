"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useAuth } from "@/lib/auth-context";
import type { Role } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { Loading } from "./StateViews";

/** UI guard only. The server is the authority on every role and ownership check. */
export function RoleGuard({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (loading || !user) return <Loading />;
  if (roles && !roles.includes(user.role)) {
    return (
      <div className="card text-center">
        <p className="mb-3 text-sm text-gray-700">{t("guard.forbidden")}</p>
        <Link href="/pending-approval" className="btn">
          {t("guard.requestAccess")}
        </Link>
      </div>
    );
  }
  return <>{children}</>;
}
