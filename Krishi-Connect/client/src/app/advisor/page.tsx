"use client";

import { useState } from "react";
import { GeoSelect, type GeoPicked, type GeoValue } from "@/components/GeoSelect";
import { ImageUploader } from "@/components/ImageUploader";
import { RoleGuard } from "@/components/RoleGuard";
import { ErrorBox, PageHeader, useAsync } from "@/components/StateViews";
import { apiFetch, type AdvisorResult, type Crop, type DiagnoseResult } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

interface Msg { role: "user" | "assistant"; text: string }

function AdvisorInner() {
  const { t, name } = useI18n();
  const crops = useAsync(() => apiFetch<{ data: Crop[] }>("/crops", { auth: false }), []);
  const [cropSlug, setCropSlug] = useState("");
  const [geo, setGeo] = useState<GeoValue>({});
  const [district, setDistrict] = useState("");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string[]>([]);
  const [diag, setDiag] = useState<DiagnoseResult | null>(null);
  const [diagBusy, setDiagBusy] = useState(false);

  async function ask(): Promise<void> {
    const text = input.trim();
    if (!text) return;
    setBusy(true);
    setErr(null);
    setNotice(null);
    const history = messages.slice(-6);
    setMessages((m) => [...m, { role: "user", text }]);
    setInput("");
    try {
      const res = await apiFetch<{ data: AdvisorResult }>("/ai/advisor", { method: "POST", auth: true, body: { message: text, cropSlug: cropSlug || undefined, district: district || undefined, history } });
      setMessages((m) => [...m, { role: "assistant", text: res.data.answer }]);
      if (res.data.hasDemoData) setNotice(t("advisor.demoNotice"));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  async function diagnose(): Promise<void> {
    setDiagBusy(true);
    setErr(null);
    setDiag(null);
    try {
      const res = await apiFetch<{ data: DiagnoseResult }>("/ai/diagnose", { method: "POST", auth: true, body: { imageUrl: photo[0], cropSlug } });
      setDiag(res.data);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Error");
    } finally {
      setDiagBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader title={t("advisor.title")} subtitle={t("advisor.subtitle")} />
      <div className="card space-y-3">
        <div><label className="label">{t("prices.crop")}</label>
          <select className="input" value={cropSlug} onChange={(e) => { setCropSlug(e.target.value); setDiag(null); }}>
            <option value="">{t("advisor.noCrop")}</option>
            {crops.data?.data.map((c) => <option key={c.id} value={c.slug}>{name(c)}</option>)}
          </select></div>
        <GeoSelect level="district" value={geo} onChange={(v: GeoValue, p: GeoPicked) => { setGeo(v); setDistrict(p.district?.name ?? ""); }} />
      </div>

      <div className="card">
        <div className="mb-3 max-h-96 space-y-2 overflow-y-auto">
          {messages.length === 0 && <p className="text-sm text-gray-500">{t("advisor.hint")}</p>}
          {messages.map((m, i) => (
            <div key={i} className={`whitespace-pre-wrap rounded-lg p-3 text-sm ${m.role === "user" ? "ml-8 bg-brand-50" : "mr-8 bg-gray-100"}`}>{m.text}</div>
          ))}
          {busy && <p className="text-sm text-gray-500">{t("common.loading")}</p>}
        </div>
        {notice && <p className="mb-2 rounded bg-amber-50 p-2 text-xs text-amber-900">{notice}</p>}
        <div className="flex gap-2">
          <input className="input" maxLength={1000} value={input} placeholder={t("advisor.placeholder")} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !busy) void ask(); }} />
          <button className="btn" disabled={busy || !input.trim()} onClick={() => void ask()}>{t("common.send")}</button>
        </div>
        <p className="mt-2 text-xs text-gray-500">{t("advisor.disclaimer")}</p>
      </div>

      <div className="card space-y-3">
        <h2 className="font-semibold">{t("advisor.diagnoseTitle")}</h2>
        <p className="text-sm text-gray-600">{t("advisor.diagnoseHint")}</p>
        <ImageUploader urls={photo} max={1} onChange={(u) => { setPhoto(u); setDiag(null); }} />
        <button className="btn" disabled={diagBusy || photo.length === 0 || !cropSlug} onClick={() => void diagnose()}>{diagBusy ? t("common.loading") : t("advisor.diagnose")}</button>
        {!cropSlug && <p className="text-xs text-gray-500">{t("advisor.pickCrop")}</p>}
        {err && <ErrorBox message={err} />}
        {diag && (
          <div className="space-y-2 rounded-lg bg-gray-50 p-3 text-sm">
            {diag.supportedCrop ? (
              <>
                <p className="font-semibold">{diag.match ? `${diag.match.nameBn} / ${diag.match.nameEn}` : t("advisor.unknown")} · {t("advisor.confidence")}: {t(`confidence.${diag.confidence}`)}</p>
                {diag.symptomsObserved.length > 0 && <ul className="list-disc pl-5">{diag.symptomsObserved.map((s) => <li key={s}>{s}</li>)}</ul>}
                {diag.recommendedSteps.length > 0 && <><p className="font-medium">{t("advisor.steps")}</p><ol className="list-decimal pl-5">{diag.recommendedSteps.map((s) => <li key={s}>{s}</li>)}</ol></>}
                {diag.match?.safetyNote && <p className="rounded bg-amber-50 p-2 text-xs text-amber-900">{diag.match.safetyNote}</p>}
              </>
            ) : (<><p className="font-medium">{t("advisor.unsupported")}</p><p className="whitespace-pre-wrap">{diag.advice}</p></>)}
            {diag.escalateToAgriOfficer && <p className="font-medium text-red-700">{t("advisor.escalate")}</p>}
            <p className="text-xs text-gray-500">{diag.disclaimer}</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AdvisorPage() {
  return <RoleGuard><AdvisorInner /></RoleGuard>;
}
