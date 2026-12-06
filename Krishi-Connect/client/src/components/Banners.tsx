"use client";

import { useEffect, useState } from "react";
import { onServerWaking } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useSocketStatus } from "@/lib/socket";

export function Banners() {
  const { t } = useI18n();
  const [waking, setWaking] = useState(false);
  const socketStatus = useSocketStatus();

  useEffect(() => onServerWaking(setWaking), []);

  return (
    <>
      {waking && (
        <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900" role="status">
          {t("banner.waking")}
        </div>
      )}
      {socketStatus === "reconnecting" && (
        <div className="bg-blue-100 px-4 py-2 text-center text-sm text-blue-900" role="status">
          {t("banner.reconnecting")}
        </div>
      )}
    </>
  );
}
