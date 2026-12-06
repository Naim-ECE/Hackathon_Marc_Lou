"use client";

import { useState } from "react";
import { RoleGuard } from "@/components/RoleGuard";
import { ErrorBox, PageHeader } from "@/components/StateViews";
import { apiFetch, type AppUser } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";

function Inner() {
  const { t } = useI18n();
  const { user, refresh } = useAuth();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!user) return null;

  async function request(role: "AGENT" | "VENDOR" | "DRIVER"): Promise<void> {
    setBusy(true);
    setErr(null);
    try {
      await apiFetch<{ data: AppUser }>("/users/role-request", { method: "POST", auth: true, body: { role } });
      await refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <PageHeader title={t("pending.title")} />
      {err && <ErrorBox message={err} />}
      {user.status === "PENDING" ? (
        <div className="card text-sm">
          <p className="font-medium">{t("pending.waiting", { role: user.requestedRole ?? "" })}</p>
          <p className="mt-1 text-gray-600">{t("pending.waitingText")}</p>
          <button className="btn-secondary mt-3" onClick={() => void refresh()}>{t("pending.check")}</button>
        </div>
      ) : user.role === "BUYER" ? (
        <div className="card space-y-3 text-sm">
          <p>{t("pending.choose")}</p>
          {(["AGENT", "VENDOR", "DRIVER"] as const).map((r) => (
            <button key={r} className="btn w-full" disabled={busy} onClick={() => void request(r)}>{t(`pending.req.${r}`)}</button>
          ))}
        </div>
      ) : (
        <div className="card text-sm">{t("pending.approved", { role: user.role })}</div>
      )}
    </div>
  );
}

export default function PendingApprovalPage() {
  return <RoleGuard><Inner /></RoleGuard>;
}
