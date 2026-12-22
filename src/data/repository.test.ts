import { beforeEach, describe, expect, it } from "vitest";
import { LocalRepository, STORAGE_KEY } from "./localRepository.js";
import { ConflictError, ForbiddenError, UserError } from "./repository.js";
import { memoryStore, type KeyValueStore } from "./store.js";

let now = new Date("2026-12-16T09:00:00+05:00");
const clock = () => now;
let store: KeyValueStore;
let repo: LocalRepository;

beforeEach(() => {
  now = new Date("2026-12-16T09:00:00+05:00");
  store = memoryStore();
  repo = new LocalRepository(store, clock);
});

async function freeApt() {
  const list = await repo.listApartments();
  return list.find((a) => a.status === "free" && a.area === 60)!;
}

const sellBase = { clientName: "Sinov Mijoz", phone: "+998 00 000 09 99", downPayment: 0, months: 12, saleDate: "2026-12-16", downPaidMethod: null };

describe("namuna ma'lumoti", () => {
  it("72 xonadon, ~30 sotilgan, 6 band, 5 qarzdor", async () => {
    const list = await repo.listApartments();
    expect(list).toHaveLength(72);
    expect(list.filter((a) => a.status === "sold")).toHaveLength(30);
    expect(list.filter((a) => a.status === "reserved")).toHaveLength(6);
    expect(await repo.listDebtors()).toHaveLength(5);
    const d = await repo.listDebtors();
    for (let i = 1; i < d.length; i++) expect(d[i - 1]!.daysLate).toBeGreaterThanOrEqual(d[i]!.daysLate);
  });
});

describe("band qilish", () => {
  it("muddati o'tsa xonadon o'zi bo'shaydi", async () => {
    const a = await freeApt();
    await repo.reserve("manager", { apartmentId: a.id, clientName: "Ali Valiyev", phone: "+998 00 000 09 01", days: 3 });
    now = new Date(now.getTime() + 2 * 86_400_000);
    expect((await repo.listApartments()).find((x) => x.id === a.id)!.status).toBe("reserved");
    now = new Date(now.getTime() + 1 * 86_400_000 + 1000);
    expect((await repo.listApartments()).find((x) => x.id === a.id)!.status).toBe("free");
    const h = await repo.getApartmentHistory(a.id);
    expect(h[0]!.action).toBe("reserve_expire");
  });

  it("band xonadonni boshqaga band qilib yoki sotib bo'lmaydi", async () => {
    const a = await freeApt();
    await repo.reserve("manager", { apartmentId: a.id, clientName: "Ali Valiyev", phone: "+998 00 000 09 01", days: 3 });
    await expect(repo.reserve("manager", { apartmentId: a.id, clientName: "Boshqa Odam", phone: "+998 00 000 09 02", days: 3 })).rejects.toBeInstanceOf(ConflictError);
    await expect(repo.sell("manager", { ...sellBase, apartmentId: a.id })).rejects.toBeInstanceOf(ConflictError);
    // O'sha odamga sotish mumkin
    const sale = await repo.sell("manager", { ...sellBase, apartmentId: a.id, clientName: "Ali Valiyev", phone: "998000000901" });
    expect(sale.price).toBe(420_000_000);
  });
});

describe("ikki marta sotish", () => {
  it("sotilgan xonadonni qayta sotib ham, band qilib ham bo'lmaydi", async () => {
    const a = await freeApt();
    await repo.sell("director", { ...sellBase, apartmentId: a.id });
    await expect(repo.sell("director", { ...sellBase, apartmentId: a.id, phone: "+998 00 000 09 98" })).rejects.toThrow(/allaqachon sotilgan/);
    await expect(repo.reserve("manager", { apartmentId: a.id, clientName: "Ali Valiyev", phone: "+998 00 000 09 01", days: 3 })).rejects.toBeInstanceOf(ConflictError);
  });

  it("jadval yig'indisi narxga teng va boshlang'ich to'lov yoziladi", async () => {
    const a = await freeApt();
    const sale = await repo.sell("manager", { ...sellBase, apartmentId: a.id, downPayment: 126_000_000, months: 24, downPaidMethod: "cash" });
    expect(sale.schedule.filter((r) => r.no > 0).every((r) => r.amount === 12_250_000)).toBe(true);
    const d = await repo.getClientDetail(sale.clientId);
    expect(d!.sales[0]!.ledger.totalPaid).toBe(126_000_000);
  });
});

describe("to'lovlar", () => {
  it("qisman, ortiqcha va bekor qilish", async () => {
    const a = await freeApt();
    const sale = await repo.sell("manager", { ...sellBase, apartmentId: a.id, downPayment: 120_000_000, months: 12, saleDate: "2026-10-16" });
    // Oylik: 300 000 000 / 12 = 25 000 000
    const p1 = await repo.addPayment("manager", { saleId: sale.id, amount: 130_000_000, date: "2026-10-16", method: "cash" });
    let l = (await repo.getClientDetail(sale.clientId))!.sales[0]!.ledger;
    expect(l.rows.slice(0, 3).map((r) => r.paid)).toEqual([120_000_000, 10_000_000, 0]);
    expect(l.overdueDebt).toBe(15_000_000); // 16.12 dagi to'lov bugun, hali kechikmagan

    await repo.addPayment("manager", { saleId: sale.id, amount: 50_000_000, date: "2026-12-15", method: "transfer" });
    l = (await repo.getClientDetail(sale.clientId))!.sales[0]!.ledger;
    expect(l.overdueDebt).toBe(0);
    expect(l.rows[3]!.paid).toBe(10_000_000);

    await expect(repo.cancelPayment("manager", p1.id, "")).rejects.toBeInstanceOf(UserError);
    await repo.cancelPayment("manager", p1.id, "Chek topilmadi");
    l = (await repo.getClientDetail(sale.clientId))!.sales[0]!.ledger;
    expect(l.totalPaid).toBe(50_000_000);
    await expect(repo.cancelPayment("manager", p1.id, "Yana bir bor")).rejects.toBeInstanceOf(ConflictError);
    const detail = await repo.getClientDetail(sale.clientId);
    expect(detail!.sales[0]!.payments).toHaveLength(2);
    const log = await repo.listLog("director");
    expect(log[0]!.action).toBe("payment_cancel");
  });

  it("qarzdan ko'p, kasrli va kelajakdagi to'lov rad etiladi", async () => {
    const a = await freeApt();
    const sale = await repo.sell("manager", { ...sellBase, apartmentId: a.id });
    await expect(repo.addPayment("manager", { saleId: sale.id, amount: 420_000_001, date: "2026-12-16", method: "cash" })).rejects.toThrow(/qarzdan/);
    await expect(repo.addPayment("manager", { saleId: sale.id, amount: 100.5, date: "2026-12-16", method: "cash" })).rejects.toThrow();
    await expect(repo.addPayment("manager", { saleId: sale.id, amount: 1000, date: "2026-12-17", method: "cash" })).rejects.toThrow(/kelajak/);
  });
});

describe("tanish chegirmasi", () => {
  it("kod bilan sotuvda direktor belgilagan chegirma yoziladi", async () => {
    const s = await repo.getSettings();
    await repo.updateSettings("director", { ...s, referralDiscount: 7_000_000 });
    const clients = await repo.listClients();
    const referrer = clients[0]!.client;
    const a = await freeApt();
    const sale = await repo.sell("manager", { ...sellBase, apartmentId: a.id, referralCode: referrer.referralCode.toLowerCase() });
    expect(sale.discount).toBe(7_000_000);
    expect(sale.price).toBe(413_000_000);
    expect(sale.referrerClientId).toBe(referrer.id);
  });
  it("noto'g'ri yoki o'z kodi rad etiladi", async () => {
    const a = await freeApt();
    await expect(repo.sell("manager", { ...sellBase, apartmentId: a.id, referralCode: "XXXXXXXX" })).rejects.toThrow(/topilmadi/);
    const c = (await repo.listClients())[0]!.client;
    expect(await repo.checkReferralCode(c.referralCode, c.phone)).toEqual({ ok: false, reason: "O'z kodingiz bilan chegirma olib bo'lmaydi" });
  });
});

describe("ruxsatlar", () => {
  it("menejer narx va sozlamani o'zgartira olmaydi, umumiy tushumni ko'rmaydi", async () => {
    const s = await repo.getSettings();
    await expect(repo.updateSettings("manager", { ...s, pricePerM2: 1 })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(repo.setApartmentPrice("manager", "apt-1", 1_000_000)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(repo.getDashboard("manager")).rejects.toBeInstanceOf(ForbiddenError);
  });
  it("narx o'zgarishi jurnalga yoziladi", async () => {
    const a = await freeApt();
    await repo.setApartmentPrice("director", a.id, 400_000_000);
    const log = await repo.listLog("director");
    expect(log[0]!.action).toBe("price_change");
    expect(log[0]!.actor).toBe("director");
  });
});

describe("zaxira nusxa", () => {
  it("buzuq fayl eski ma'lumotni o'chirmaydi", async () => {
    await repo.listApartments();
    const before = store.get(STORAGE_KEY);
    expect(before).not.toBeNull();
    await expect(repo.importBackup("director", "{ buzuq")).rejects.toThrow(/Eski ma'lumot o'zgarmadi/);
    await expect(repo.importBackup("director", JSON.stringify({ app: "boshqa" }))).rejects.toBeInstanceOf(UserError);
    const good = JSON.parse(await repo.exportBackup("director"));
    good.sales.push({ ...good.sales[0], id: "dup" }); // bitta xonadon ikki marta sotilgan
    await expect(repo.importBackup("director", JSON.stringify(good))).rejects.toBeInstanceOf(UserError);
    expect(store.get(STORAGE_KEY)).toBe(before);
  });
  it("to'g'ri faylni tiklaydi", async () => {
    const json = await repo.exportBackup("director");
    const a = await freeApt();
    await repo.sell("manager", { ...sellBase, apartmentId: a.id });
    await repo.importBackup("director", json);
    expect((await repo.listApartments()).find((x) => x.id === a.id)!.status).toBe("free");
  });
});

describe("xaridor", () => {
  it("faqat uzun tasodifiy kod bilan ochiladi", async () => {
    const code = await repo.getDemoBuyerCode();
    expect(code).toMatch(/^[A-Za-z0-9]{40}$/);
    expect(await repo.getBuyerView(code!)).not.toBeNull();
    expect(await repo.getBuyerView("1")).toBeNull();
  });
});
