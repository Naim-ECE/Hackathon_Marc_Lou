"use client";

import type { OrderStatus } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

const STEPS: OrderStatus[] = ["CREATED", "PAYMENT_PENDING", "PAID", "PICKED_UP", "IN_TRANSIT", "DELIVERED"];

export function OrderTimeline({ status, cod }: { status: OrderStatus; cod: boolean }) {
  const { t } = useI18n();
  if (status === "CANCELLED") return <p className="text-sm font-medium text-red-700">{t("status.CANCELLED")}</p>;
  const steps = cod ? STEPS.filter((s) => s !== "PAYMENT_PENDING" && s !== "PAID") : STEPS;
  const current = steps.indexOf(status);
  return (
    <ol className="flex flex-wrap gap-2">
      {steps.map((s, i) => (
        <li
          key={s}
          className={`rounded-full px-3 py-1 text-xs font-medium ${
            i < current ? "bg-green-100 text-green-800" : i === current ? "bg-brand-600 text-white" : "bg-gray-100 text-gray-500"
          }`}
        >
          {t(`status.${s}`)}
        </li>
      ))}
    </ol>
  );
}
