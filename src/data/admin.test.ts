import { beforeEach, describe, expect, it } from "vitest";
import { LocalRepository } from "./localRepository.js";
import { ConflictError, ForbiddenError } from "./repository.js";
import { memoryStore } from "./store.js";

const now = new Date("2026-12-22T09:00:00+05:00");
let repo: LocalRepository;
beforeEach(() => {
  repo = new LocalRepository(memoryStore(), () => now);
});
const sellBase = { clientName: "Sinov Mijoz", phone: "+998 00 000 09 99", downPayment: 0, months: 12, saleDate: "2026-12-22", downPaidMethod: null };

describe("bino tuzilishi", () => {
  it("toza boshlash va tuzilishni o'zgartirish", async () => {
    await repo.startEmpty("director");
    expect((await repo.listClients())).toHaveLength(0);
    await repo.updateStructure("director", { entrances: 3, floors: 12, perFloor: 6 });
    const list = await repo.listApartments();
    expect(list).toHaveLength(3 * 12 * 6);
    expect(new Set(list.map((a) => a.number)).size).toBe(list.length);
    expect(Math.max(...list.map((a) => a.number))).toBe(216);
    const s = await repo.getSettings();
    expect([s.entrances, s.floors, s.perFloor]).toEqual([3, 12, 6]);
  });
  it("sotilgan xonadon bor joyni kamaytirib bo'lmaydi, sotuv saqlanadi", async () => {
    const before = await repo.listApartments();
    const top = before.find((a) => a.floor === 9 && a.status === "sold");
    await expect(repo.updateStructure("director", { entrances: 2, floors: 5, perFloor: 4 })).rejects.toBeInstanceOf(ConflictError);
    await repo.updateStructure("director", { entrances: 2, floors: 10, perFloor: 4 });
    const after = await repo.listApartments();
    expect(after).toHaveLength(80);
    if (top) expect(after.find((a) => a.id === top.id)!.status).toBe("sold");
    expect(after.filter((a) => a.status === "sold")).toHaveLength(30);
  });
  it("menejer tuzilishni o'zgartira olmaydi", async () => {
    await expect(repo.updateStructure("manager", { entrances: 1, floors: 1, perFloor: 1 })).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("qo'lda tahrirlash", () => {
  it("xonadon raqami takrorlanmaydi", async () => {
    const [a, b] = await repo.listApartments();
    await expect(repo.updateApartment("director", a!.id, { number: b!.number, rooms: 2, area: 55 })).rejects.toBeInstanceOf(ConflictError);
    await repo.updateApartment("director", a!.id, { number: 500, rooms: 2, area: 55.5 });
    const x = (await repo.listApartments()).find((y) => y.id === a!.id)!;
    expect([x.number, x.rooms, x.area]).toEqual([500, 2, 55.5]);
  });
  it("mijoz ism va telefoni tahrirlanadi, jurnalga yoziladi", async () => {
    const [c] = await repo.listClients();
    await repo.updateClient("director", c!.client.id, { name: "Yangi Ism Familiya", phone: "998000007777" });
    const d = await repo.getClientDetail(c!.client.id);
    expect(d!.client.name).toBe("Yangi Ism Familiya");
    expect(d!.client.phone).toBe("+998 00 000 77 77");
    expect((await repo.listLog("director"))[0]!.action).toBe("client_edit");
  });
  it("xato sotuvni bekor qilsa, xonadon bo'shaydi va qayta sotiladi", async () => {
    const a = (await repo.listApartments()).find((x) => x.status === "free")!;
    const sale = await repo.sell("director", { ...sellBase, apartmentId: a.id });
    await repo.cancelSale("director", sale.id, "Xato kiritilgan");
    expect((await repo.listApartments()).find((x) => x.id === a.id)!.status).toBe("free");
    await expect(repo.addPayment("director", { saleId: sale.id, amount: 1000, date: "2026-12-22", method: "cash" })).rejects.toBeInstanceOf(ConflictError);
    const again = await repo.sell("director", { ...sellBase, apartmentId: a.id, phone: "+998 00 000 08 88" });
    expect(again.apartmentId).toBe(a.id);
    // Zaxira fayli bekor qilingan sotuv bilan ham to'g'ri tiklanadi
    await repo.importBackup("director", await repo.exportBackup("director"));
  });
  it("o'tgan sana bilan eski sotuvni kiritish mumkin", async () => {
    const a = (await repo.listApartments()).find((x) => x.status === "free")!;
    const sale = await repo.sell("director", { ...sellBase, apartmentId: a.id, saleDate: "2026-03-10" });
    expect(sale.schedule[0]!.dueDate).toBe("2026-04-10");
  });
});

describe("eski zaxira fayl", () => {
  it("yangi maydonlarsiz eski fayl ham tiklanadi", async () => {
    const old = JSON.parse(await repo.exportBackup("director"));
    delete old.settings.entrances; delete old.settings.floors; delete old.settings.perFloor;
    for (const s of old.sales) delete s.cancelled;
    await repo.importBackup("director", JSON.stringify(old));
    expect((await repo.getSettings()).floors).toBe(9);
  });
});

describe("bir nechta dom", () => {
  it("dom qo'shish, tuzilish, nom, o'chirish", async () => {
    await repo.startEmpty("director");
    const b = await repo.addBuilding("director", { name: "2-dom", entrances: 1, floors: 5, perFloor: 3 });
    let bl = await repo.listBuildings();
    expect(bl).toHaveLength(2);
    expect(bl[1]).toMatchObject({ id: b.id, total: 15, free: 15, sold: 0 });
    // Raqamlar har domda 1 dan boshlanadi
    const apts = (await repo.listApartments()).filter((a) => a.buildingId === b.id);
    expect(Math.min(...apts.map((a) => a.number))).toBe(1);
    expect(apts[0]!.buildingName).toBe("2-dom");
    // Bir domning tuzilishi boshqasiga tegmaydi
    const before = bl[0]!.total;
    await repo.updateStructure("director", { buildingId: b.id, entrances: 2, floors: 5, perFloor: 3 });
    bl = await repo.listBuildings();
    expect([bl[0]!.total, bl[1]!.total]).toEqual([before, 30]);
    await repo.renameBuilding("director", b.id, "Yangi dom");
    expect((await repo.listBuildings())[1]!.name).toBe("Yangi dom");
    await expect(repo.addBuilding("director", { name: "yangi DOM", entrances: 1, floors: 1, perFloor: 1 })).rejects.toBeInstanceOf(ConflictError);
    // Sotilgan xonadoni bor domni o'chirib bo'lmaydi
    await repo.sell("director", { ...sellBase, apartmentId: apts[0]!.id });
    await expect(repo.deleteBuilding("director", b.id)).rejects.toBeInstanceOf(ConflictError);
    expect((await repo.listBuildings())[1]!.sold).toBe(1);
    await expect(repo.addBuilding("manager", { name: "X", entrances: 1, floors: 1, perFloor: 1 })).rejects.toBeInstanceOf(ForbiddenError);
  });
  it("bo'sh domni o'chirish, oxirgisini emas", async () => {
    await repo.startEmpty("director");
    const b = await repo.addBuilding("director", { name: "B", entrances: 1, floors: 2, perFloor: 2 });
    await repo.deleteBuilding("director", b.id);
    expect(await repo.listBuildings()).toHaveLength(1);
    await expect(repo.deleteBuilding("director", "b1")).rejects.toBeInstanceOf(ConflictError);
  });
  it("eski (bitta binoli) zaxira o'qiladi", async () => {
    const old = JSON.parse(await repo.exportBackup("director"));
    delete old.buildings;
    for (const a of old.apartments) delete a.buildingId;
    await repo.importBackup("director", JSON.stringify(old));
    const bl = await repo.listBuildings();
    expect(bl).toHaveLength(1);
    expect(bl[0]!.total).toBe(old.apartments.length);
  });
});
