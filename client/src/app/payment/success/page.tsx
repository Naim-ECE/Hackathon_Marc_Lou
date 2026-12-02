"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Loading } from "@/components/StateViews";
import { apiFetch, type Order } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";

const KIND = "success" as "success" | "fail" | "cancel";

export default function PaymentResult() {
  const { t } = useI18n();
  const { user, loading } = useAuth();
  const [orderId, setOrderId] = useState<string | null>(null);
  const [paid, setPaid] = useState<boolean | null>(null);

  useEffect(() => {
    setOrderId(new URLSearchParams(window.location.search).get("orderId"));
  }, []);

  // The redirect itself proves nothing: confirm with the server, which only trusts the verified IPN.
  useEffect(() => {
    if (KIND !== "success" || !orderId || !user) return;
    let tries = 0;
    const timer = setInterval(async () => {
      tries++;
      try {
        const res = await apiFetch<{ data: Order }>(`/orders/${orderId}`, { auth: true });
        const ok = ["PAID", "PICKED_UP", "IN_TRANSIT", "DELIVERED"].includes(res.data.status);
        if (ok) setPaid(true);
        if (ok || tries >= 10) clearInterval(timer);
      } catch {
        if (tries >= 10) clearInterval(timer);
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [orderId, user]);

  if (loading) return <Loading />;
  const tone = KIND === "success" ? "text-green-700" : KIND === "fail" ? "text-red-700" : "text-amber-700";
  return (
    <div className="mx-auto max-w-md">
      <div className="card text-center">
        <h1 className={`mb-2 text-xl font-bold ${tone}`}>{t(`payment.${KIND}.title`)}</h1>
        <p className="mb-4 text-sm text-gray-600">{KIND === "success" && paid === null ? t("payment.confirming") : t(`payment.${KIND}.text`)}</p>
        <Link href={orderId ? `/orders/${orderId}` : "/orders"} className="btn">{t("payment.viewOrder")}</Link>
      </div>
    </div>
  );
}
