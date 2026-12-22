import { formatDate } from "./dates.js";
import { formatSom } from "./money.js";

export function reminderText(p: {
  name: string;
  firmName: string;
  apartmentNumber: number;
  buildingName?: string;
  debt: number;
  since: string;
}): string {
  return [
    `Assalomu alaykum, ${p.name}!`,
    `${p.firmName}dan yozyapmiz. ${p.buildingName ? `${p.buildingName}, ` : ""}${p.apartmentNumber}-xonadon bo'yicha ${formatDate(p.since)} dan beri ${formatSom(p.debt)} to'lov kutilmoqda.`,
    `Imkon topib to'lab qo'ysangiz, xursand bo'lamiz. Biror savol yoki qiyinchilik bo'lsa, bemalol qo'ng'iroq qiling — birga yo'lini topamiz.`,
    `Hurmat bilan, sotuv bo'limi.`,
  ].join("\n\n");
}

export interface EveningData {
  date: string;
  buildingName: string;
  sales: { apartmentNumber: number; buildingName?: string; clientName: string; price: number }[];
  received: number;
  paymentsCount: number;
  late: { name: string; apartmentNumber: number; buildingName?: string; days: number; debt: number }[];
  counts: { sold: number; reserved: number; free: number };
}

export function eveningText(d: EveningData): string {
  const lines: string[] = [`${d.buildingName} — kechki xabar, ${formatDate(d.date)}`, ""];
  if (d.sales.length === 0) lines.push("Bugun sotuv bo'lmadi.");
  else {
    lines.push(`Bugun sotildi: ${d.sales.length} ta`);
    for (const s of d.sales) lines.push(`• ${s.buildingName ? `${s.buildingName}, ` : ""}${s.apartmentNumber}-xonadon — ${s.clientName}, ${formatSom(s.price)}`);
  }
  lines.push("", `Bugun tushdi: ${formatSom(d.received)} (${d.paymentsCount} ta to'lov)`, "");
  if (d.late.length === 0) lines.push("Kechikkan mijoz yo'q.");
  else {
    lines.push(`Kechikkanlar: ${d.late.length} ta`);
    for (const l of d.late.slice(0, 10))
      lines.push(`• ${l.name}, ${l.buildingName ? `${l.buildingName}, ` : ""}${l.apartmentNumber}-xonadon — ${l.days} kun, ${formatSom(l.debt)}`);
  }
  lines.push("", `Holat: sotilgan ${d.counts.sold}, band ${d.counts.reserved}, bo'sh ${d.counts.free}.`);
  return lines.join("\n");
}
