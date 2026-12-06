"use client";

import { useCallback, useEffect, useState, type DependencyList, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n";

export function Loading({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div className="space-y-3 py-6 animate-fade-in" role="status" aria-live="polite">
      <div className="flex items-center justify-center gap-2 text-sm text-gray-500">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
        {label ?? t("common.loading")}
      </div>
      <div className="skeleton h-16 w-full" />
      <div className="skeleton h-16 w-full" />
      <div className="skeleton h-16 w-3/4" />
    </div>
  );
}

export function Empty({ message }: { message?: string }) {
  const { t } = useI18n();
  return <div className="animate-fade-in rounded-xl border border-dashed border-gray-300 py-10 text-center text-sm text-gray-500">{message ?? t("common.empty")}</div>;
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div className="animate-fade-up rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
      <p>{message}</p>
      {onRetry && (
        <button className="btn-secondary mt-3" onClick={onRetry}>
          {t("common.retry")}
        </button>
      )}
    </div>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-brand-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-gray-600">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function DemoBadge() {
  const { t } = useI18n();
  return <span className="badge bg-amber-100 text-amber-800">{t("common.demoData")}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  const { t } = useI18n();
  const color =
    status === "DELIVERED" || status === "PAID" || status === "ACTIVE" || status === "ACCEPTED" || status === "OPEN"
      ? "bg-green-100 text-green-800"
      : status === "CANCELLED" || status === "SUSPENDED" || status === "REJECTED"
        ? "bg-red-100 text-red-800"
        : "bg-blue-100 text-blue-800";
  return <span className={`badge ${color}`}>{t(`status.${status}`)}</span>;
}

interface AsyncState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

/** Tiny data-loading hook: runs `fn` on mount and whenever `deps` change. */
export function useAsync<T>(fn: () => Promise<T>, deps: DependencyList): AsyncState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    run()
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Something went wrong");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [run, tick]);

  return { data, loading, error, reload: () => setTick((n) => n + 1) };
}
