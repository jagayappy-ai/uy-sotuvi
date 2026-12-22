import type { Ledger } from "../lib/ledger.js";
import type {
  Actor, Apartment, ApartmentEditInput, Building, BuildingInput, Client, ClientEditInput, StructureInput, LogEntry, News, NewsInput, Payment, PaymentInput,
  ReserveInput, Reservation, Sale, SellInput, Settings,
} from "./schema.js";

/** Foydalanuvchiga ko'rsatsa bo'ladigan xato (masalan, "xonadon band"). */
export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserError";
  }
}
export class ConflictError extends UserError {
  constructor(message: string) {
    super(message);
    this.name = "ConflictError";
  }
}
export class ForbiddenError extends UserError {
  constructor(message: string) {
    super(message);
    this.name = "ForbiddenError";
  }
}

export interface ApartmentView extends Apartment {
  buildingName: string;
  price: number;
  reservation: Reservation | null;
  sale: Sale | null;
  clientName: string | null;
  clientId: string | null;
}

/** Dom va undagi xonadonlar soni. */
export interface BuildingSummary extends Building {
  total: number;
  free: number;
  reserved: number;
  sold: number;
}

export interface ClientSummary {
  client: Client;
  apartmentNumbers: number[];
  /** "Dom · №5" ko'rinishida */
  apartmentLabels: string[];
  totalPaid: number;
  remaining: number;
  overdueDebt: number;
  daysLate: number;
}

export interface SaleDetail {
  sale: Sale;
  apartment: Apartment & { buildingName: string };
  ledger: Ledger;
  payments: Payment[];
  referrerName: string | null;
}

export interface ClientDetail {
  client: Client;
  sales: SaleDetail[];
}

export interface Debtor {
  clientId: string;
  name: string;
  phone: string;
  apartmentNumber: number;
  buildingName: string;
  daysLate: number;
  debt: number;
  since: string;
}

export interface Dashboard {
  today: string;
  counts: { sold: number; reserved: number; free: number; total: number };
  monthReceived: number;
  monthPlanned: number;
  monthExpected: number;
  totalDebt: number;
  totalContract: number;
  totalReceived: number;
  todaySales: { apartmentNumber: number; buildingName: string; clientName: string; price: number }[];
  todayReceived: number;
  todayPaymentsCount: number;
  debtors: Debtor[];
}

export interface BuyerView {
  firmName: string;
  buildingName: string;
  clientName: string;
  referralCode: string;
  referralDiscount: number;
  apartment: Pick<Apartment, "buildingId" | "number" | "entrance" | "floor" | "rooms" | "area"> | null;
  price: number;
  ledger: Ledger | null;
  payments: Pick<Payment, "id" | "amount" | "date" | "method">[];
  news: News[];
}

export type ReferralCheck =
  | { ok: true; referrerName: string; discount: number }
  | { ok: false; reason: string };

/**
 * Sahifalar faqat shu interfeys orqali ishlaydi.
 * Supabase'ga o'tganda shu interfeysning yangi amalga oshirilishi yoziladi.
 */
export interface Repository {
  getSettings(): Promise<Settings>;
  updateSettings(actor: Actor, input: Settings): Promise<Settings>;

  listApartments(): Promise<ApartmentView[]>;
  getApartmentHistory(apartmentId: string): Promise<LogEntry[]>;
  setApartmentPrice(actor: Actor, apartmentId: string, price: number | null): Promise<void>;

  reserve(actor: Actor, input: ReserveInput): Promise<Reservation>;
  cancelReservation(actor: Actor, apartmentId: string): Promise<void>;

  checkReferralCode(code: string, buyerPhone?: string): Promise<ReferralCheck>;
  sell(actor: Actor, input: SellInput): Promise<Sale>;

  listClients(): Promise<ClientSummary[]>;
  getClientDetail(clientId: string): Promise<ClientDetail | null>;
  addPayment(actor: Actor, input: PaymentInput): Promise<Payment>;
  cancelPayment(actor: Actor, paymentId: string, reason: string): Promise<void>;
  listDebtors(): Promise<Debtor[]>;
  getDashboard(actor: Actor): Promise<Dashboard>;

  listNews(): Promise<News[]>;
  addNews(actor: Actor, input: NewsInput): Promise<News>;

  listLog(actor: Actor): Promise<LogEntry[]>;
  getBuyerView(accessCode: string): Promise<BuyerView | null>;
  getDemoBuyerCode(): Promise<string | null>;

  // ——— admin ———
  listBuildings(): Promise<BuildingSummary[]>;
  addBuilding(actor: Actor, input: BuildingInput): Promise<Building>;
  renameBuilding(actor: Actor, buildingId: string, name: string): Promise<void>;
  deleteBuilding(actor: Actor, buildingId: string): Promise<void>;
  updateStructure(actor: Actor, input: StructureInput): Promise<void>;
  updateApartment(actor: Actor, apartmentId: string, input: ApartmentEditInput): Promise<void>;
  updateClient(actor: Actor, clientId: string, input: ClientEditInput): Promise<void>;
  cancelSale(actor: Actor, saleId: string, reason: string): Promise<void>;
  startEmpty(actor: Actor): Promise<void>;

  exportBackup(actor: Actor): Promise<string>;
  importBackup(actor: Actor, json: string): Promise<void>;
  resetDemo(actor: Actor): Promise<void>;
}
