"use client";

import { useState } from "react";
import { RoleGuard } from "@/components/RoleGuard";
import { Empty, ErrorBox, Loading, PageHeader, StatusBadge, useAsync } from "@/components/StateViews";
import { apiFetch, type AdminStats, type AppUser, type Order, type Paged, type Product } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

type Tab = "users" | "orders" | "products" | "stats";

function AdminInner() {
  const { t, fmtMoney, fmtDate } = useI18n();
  const [tab, setTab] = useState<Tab>("users");
  const [err, setErr] = useState<string | null>(null);
  const [pendingOnly, setPendingOnly] = useState(true);

  const users = useAsync(() => apiFetch<Paged<AppUser>>(`/admin/users?limit=50${pendingOnly ? "&status=PENDING" : ""}`, { auth: true }), [pendingOnly]);
  const drivers = useAsync(() => apiFetch<Paged<AppUser>>("/admin/users?limit=50&role=DRIVER&status=ACTIVE", { auth: true }), []);
  const orders = useAsync(() => apiFetch<Paged<Order>>("/admin/orders?limit=50", { auth: true }), []);
  const products = useAsync(() => apiFetch<Paged<Product>>("/products?limit=50&verified=false", { auth: false }), []);
  const stats = useAsync(() => apiFetch<{ data: AdminStats }>("/admin/stats", { auth: true }), []);

  async function act<T>(fn: () => Promise<T>, reload: () => void): Promise<void> {
    setErr(null);
    try { await fn(); reload(); } catch (e) { setErr(e instanceof Error ? e.message : "Error"); }
  }

  return (
    <div className="space-y-4">
      <PageHeader title={t("admin.title")} />
      <div className="flex flex-wrap gap-2">
        {(["users", "orders", "products", "stats"] as Tab[]).map((x) => <button key={x} className={tab === x ? "btn" : "btn-secondary"} onClick={() => setTab(x)}>{t(`admin.tab.${x}`)}</button>)}
      </div>
      {err && <ErrorBox message={err} />}

      {tab === "users" && (
        <div className="space-y-3">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={pendingOnly} onChange={(e) => setPendingOnly(e.target.checked)} />{t("admin.pendingOnly")}</label>
          {users.loading ? <Loading /> : (users.data?.data.length ?? 0) === 0 ? <Empty /> : users.data?.data.map((u) => (
            <div key={u.id} className="card flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>{u.name} · {u.email} · {u.role}{u.requestedRole ? ` → ${u.requestedRole}` : ""} <StatusBadge status={u.status} /></span>
              {u.role !== "ADMIN" && (
                <span className="flex flex-wrap gap-2">
                  {u.requestedRole && <><button className="btn" onClick={() => void act(() => apiFetch(`/admin/users/${u.id}`, { method: "PATCH", auth: true, body: { action: "approve" } }), users.reload)}>{t("common.accept")}</button><button className="btn-secondary" onClick={() => void act(() => apiFetch(`/admin/users/${u.id}`, { method: "PATCH", auth: true, body: { action: "reject" } }), users.reload)}>{t("common.reject")}</button></>}
                  {u.status === "SUSPENDED" ? <button className="btn-secondary" onClick={() => void act(() => apiFetch(`/admin/users/${u.id}`, { method: "PATCH", auth: true, body: { action: "activate" } }), users.reload)}>{t("admin.activate")}</button> : <button className="btn-danger" onClick={() => void act(() => apiFetch(`/admin/users/${u.id}`, { method: "PATCH", auth: true, body: { action: "suspend" } }), users.reload)}>{t("admin.suspend")}</button>}
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === "orders" && (orders.loading ? <Loading /> : (orders.data?.data.length ?? 0) === 0 ? <Empty /> : (
        <div className="stagger space-y-3">
          {orders.data?.data.map((o) => (
            <div key={o.id} className="card space-y-2 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2"><span>#{o.id.slice(-6)} · {o.buyer.name} → {o.seller.name} · {fmtMoney(o.totalAmount)} · {fmtDate(o.createdAt)}</span><StatusBadge status={o.status} /></div>
              {(o.status === "PAID" || (o.status === "CREATED" && o.paymentMethod === "COD")) && (
                <select className="input max-w-xs" value={o.driverId ?? ""} onChange={(e) => { if (e.target.value) void act(() => apiFetch(`/admin/orders/${o.id}/driver`, { method: "PATCH", auth: true, body: { driverId: e.target.value } }), orders.reload); }}>
                  <option value="">{t("admin.assignDriver")}</option>
                  {drivers.data?.data.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              )}
            </div>
          ))}
        </div>
      ))}

      {tab === "products" && (products.loading ? <Loading /> : (products.data?.data.length ?? 0) === 0 ? <Empty /> : products.data?.data.filter((p) => !p.isDemo).map((p) => (
        <div key={p.id} className="card flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>{p.name} · {fmtMoney(p.price)}/{p.unit} · {p.vendor?.name}</span>
          <button className="btn" onClick={() => void act(() => apiFetch(`/products/${p.id}/verify`, { method: "PATCH", auth: true, body: { verified: true } }), products.reload)}>{t("admin.verify")}</button>
        </div>
      )))}

      {tab === "stats" && (stats.loading ? <Loading /> : stats.error || !stats.data ? <ErrorBox message={stats.error ?? "Error"} onRetry={stats.reload} /> : (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="card text-sm"><h2 className="mb-1 font-semibold">{t("admin.users")}</h2>{Object.entries(stats.data.data.usersByRole).map(([k, v]) => <p key={k}>{k}: {v}</p>)}<p>{t("admin.pending")}: {stats.data.data.pendingRequests}</p></div>
          <div className="card text-sm"><h2 className="mb-1 font-semibold">{t("orders.title")}</h2>{Object.entries(stats.data.data.ordersByStatus).map(([k, v]) => <p key={k}>{t(`status.${k}`)}: {v}</p>)}</div>
          <div className="card text-sm"><p>GMV: <b>{fmtMoney(Number(stats.data.data.gmv))}</b></p><p>{t("admin.commission")}: <b>{fmtMoney(Number(stats.data.data.commission))}</b></p><p>{t("nav.products")}: {stats.data.data.products}</p><p>{t("nav.listings")}: {stats.data.data.openListings}</p></div>
        </div>
      ))}
    </div>
  );
}

export default function AdminPage() {
  return <RoleGuard roles={["ADMIN"]}><AdminInner /></RoleGuard>;
}
