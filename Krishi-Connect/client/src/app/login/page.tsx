"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ErrorBox, Loading } from "@/components/StateViews";
import { useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";

export default function LoginPage() {
  const { t } = useI18n();
  const { user, loading, error, signIn } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) router.replace(user.status === "PENDING" ? "/pending-approval" : "/");
  }, [user, router]);

  if (loading) return <Loading />;
  return (
    <div className="mx-auto max-w-sm">
      <div className="card text-center">
        <h1 className="mb-2 text-xl font-bold text-brand-900">{t("login.title")}</h1>
        <p className="mb-4 text-sm text-gray-600">{t("login.text")}</p>
        {error && <ErrorBox message={error} />}
        <button
          className="btn mt-4 w-full"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await signIn();
            setBusy(false);
          }}
        >
          {busy ? t("common.loading") : t("login.google")}
        </button>
      </div>
    </div>
  );
}
