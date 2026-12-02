import { prisma } from "../lib/prisma";
import { logger } from "../lib/logger";
import { findDistrictByName, getDistricts } from "./geo.service";

export interface SmsProvider {
  send(to: string, body: string): Promise<void>;
}

/** Logs to the console and the SmsLog table. Swap for a real gateway later. */
export class MockSmsProvider implements SmsProvider {
  async send(to: string, body: string): Promise<void> {
    logger.info(`[MockSMS] to=${to} body=${body}`);
    await prisma.smsLog.create({ data: { to, body, direction: "OUT" } });
  }
}

export const smsProvider: SmsProvider = new MockSmsProvider();

const HELP = "Commands: PRICE <crop> <district> (e.g. PRICE potato rajshahi). HELP";

export async function handleInbound(from: string, text: string): Promise<string> {
  await prisma.smsLog.create({ data: { to: "KRISHI", body: `${from}: ${text}`.slice(0, 500), direction: "IN" } });

  const tokens = text.trim().split(/\s+/).filter(Boolean);
  const command = (tokens[0] ?? "").toUpperCase();
  let reply = HELP;

  if (command === "PRICE") {
    const cropTerm = (tokens[1] ?? "").toLowerCase();
    const districtTerm = tokens.slice(2).join(" ").toLowerCase();
    const crops = await prisma.crop.findMany();
    const crop = crops.find(
      (c) => c.slug.toLowerCase() === cropTerm || c.nameEn.toLowerCase() === cropTerm || c.nameBn === tokens[1],
    );
    const district = getDistricts().find((d) => d.name.toLowerCase() === districtTerm || d.bnName === districtTerm);

    if (!crop) reply = `Crop "${tokens[1] ?? ""}" not found. ${HELP}`;
    else if (!district) reply = `District "${districtTerm}" not found. ${HELP}`;
    else {
      const latest = await prisma.marketPrice.findFirst({
        where: { cropId: crop.id, district: findDistrictByName(district.name)?.name ?? district.name },
        orderBy: { recordedAt: "desc" },
      });
      reply = latest
        ? `${crop.nameEn} in ${district.name}: ${Number(latest.pricePerKg).toFixed(2)} BDT/kg on ${latest.recordedAt
            .toISOString()
            .slice(0, 10)}${latest.isDemo ? " (DEMO DATA)" : ""}`
        : `No price found for ${crop.nameEn} in ${district.name}.`;
    }
  }

  await smsProvider.send(from, reply);
  return reply;
}
