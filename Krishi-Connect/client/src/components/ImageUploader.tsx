"use client";

import { useState } from "react";
import { imgUrl, uploadImage } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

export function ImageUploader({ urls, onChange, max = 3 }: { urls: string[]; onChange: (urls: string[]) => void; max?: number }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onFile(file: File | undefined): Promise<void> {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      onChange([...urls, await uploadImage(file)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("upload.failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {urls.map((u) => (
          <div key={u} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imgUrl(u, 160)} alt="" className="h-20 w-20 rounded-lg object-cover" />
            <button
              type="button"
              className="absolute -right-2 -top-2 h-6 w-6 rounded-full bg-red-600 text-xs text-white"
              onClick={() => onChange(urls.filter((x) => x !== u))}
              aria-label={t("common.remove")}
            >
              ×
            </button>
          </div>
        ))}
        {urls.length < max && (
          <label className="flex h-20 w-20 cursor-pointer items-center justify-center rounded-lg border-2 border-dashed border-gray-300 text-center text-xs text-gray-500 hover:bg-gray-100">
            {busy ? t("upload.uploading") : t("upload.add")}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              disabled={busy}
              onChange={(e) => {
                void onFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        )}
      </div>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
