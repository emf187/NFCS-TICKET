export type AppRole = "attendee" | "staff" | "admin";
export type EventStatus = "draft" | "published" | "archived";
export type PlanType = "full" | "installment";
export type OrderStatus =
  | "pending"
  | "partially_paid"
  | "paid"
  | "cancelled"
  | "expired"
  | "refunded";
export type PaymentStatus =
  | "pending"
  | "success"
  | "failed"
  | "abandoned"
  | "refunded";
export type InstallmentStatus =
  | "pending"
  | "paid"
  | "overdue"
  | "cancelled"
  | "waived";
export type TicketStatus =
  | "pending"
  | "partially_paid"
  | "paid"
  | "issued"
  | "checked_in"
  | "cancelled"
  | "refunded";
export type SeatStatus = "available" | "reserved" | "sold" | "blocked";

export interface SocialLink {
  label: string;
  url: string;
}

/** An external Paystack Shop payment window linked from Admissions. */
export interface PaymentWindow {
  id: string;
  label: string;
  description: string;
  url: string;
}

export type ShopClaimStatus = "pending" | "verified" | "rejected";
export type ShopPassStatus = "issued" | "checked_in" | "cancelled" | "refunded";

export interface ShopClaimRecord {
  id: string;
  reference: string;
  provider_transaction_id: string | null;
  window_id: string;
  window_label: string;
  full_name: string;
  email: string;
  phone: string;
  amount_kobo: number | null;
  currency: string;
  channel: string | null;
  status: ShopClaimStatus;
  verification_source: string | null;
  verified_at: string | null;
  verified_by: string | null;
  rejection_reason: string | null;
  provider_payload: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface ShopPassRecord {
  id: string;
  claim_id: string;
  event_id: string;
  ticket_code: string;
  qr_token: string;
  attendee_name: string;
  email: string;
  phone: string;
  category_label: string;
  status: ShopPassStatus;
  issued_at: string;
  checked_in_at: string | null;
  checked_in_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ShopPassView {
  pass: ShopPassRecord;
  claim: ShopClaimRecord;
  event: EventRecord;
}

export interface ShopClaimWithPass extends ShopClaimRecord {
  pass: Pick<
    ShopPassRecord,
    "id" | "ticket_code" | "qr_token" | "status" | "issued_at" | "checked_in_at"
  > | null;
}

export interface ExperienceItem {
  id: string;
  act: string;
  title: string;
  description: string;
  imageUrl: string;
  imageAlt: string;
}

export interface ScheduleItem {
  id: string;
  /** Optional start time, e.g. "1:00 pm". Blank renders as "Time to be announced". */
  time: string;
  title: string;
  /** Short label such as "Dance", "Theatre" or "The Main Play". */
  tag: string;
  description: string;
  posterUrl: string;
  posterAlt: string;
}

export interface ArchiveItem {
  id: string;
  imageUrl: string;
  year: string;
  title: string;
  caption: string;
  /** Gallery group shown in the filter bar. Falls back to the year when blank. */
  collection?: string;
  /** Intrinsic media dimensions so the masonry keeps natural aspect ratios. */
  width?: number;
  height?: number;
  /** When set, the item is a film clip and imageUrl is its poster. */
  videoUrl?: string;
  videoDuration?: string;
}

export interface FeatureDetail {
  label: string;
  value: string;
}

export interface HeroSlide {
  id: string;
  imageUrl: string;
  label: string;
  alt: string;
}

export interface SiteContent {
  feature: {
    eyebrow: string;
    label: string;
    name: string;
    presentedBy: string;
    logline: string;
    body: string[];
    posterUrl: string;
    posterAlt: string;
    backdropUrl: string;
    details: FeatureDetail[];
    ctaLabel: string;
    ctaHref: string;
  };
  hero: {
    eyebrow: string;
    headline: string;
    accent: string;
    support: string;
    posterUrl: string;
    videoUrl: string;
    slides: HeroSlide[];
  };
  about: {
    eyebrow: string;
    title: string;
    accent: string;
    body: string[];
    imageUrl: string;
    imageAlt: string;
    quote: string;
  };
  experience: {
    eyebrow: string;
    title: string;
    accent: string;
    intro: string;
    items: ExperienceItem[];
  };
  schedule: {
    eyebrow: string;
    title: string;
    accent: string;
    intro: string;
    note: string;
    items: ScheduleItem[];
  };
  archive: {
    eyebrow: string;
    title: string;
    accent: string;
    intro: string;
    items: ArchiveItem[];
  };
  trailer: {
    eyebrow: string;
    title: string;
    description: string;
    videoUrl: string;
    posterUrl: string;
    duration: string;
  };
  tickets: {
    eyebrow: string;
    title: string;
    accent: string;
    note: string;
    soldOut: string;
    paymentWindows: PaymentWindow[];
  };
  contact: {
    email: string;
    phone: string;
    location: string;
    socials: SocialLink[];
  };
  legal: {
    terms: string;
    privacy: string;
    refunds: string;
    updated: string;
  };
}

export interface EventRecord {
  id: string;
  slug: string;
  name: string;
  event_date: string;
  timezone: string;
  venue: string | null;
  address: string | null;
  city: string;
  description: string | null;
  capacity: number;
  status: EventStatus;
  installments_enabled: boolean;
  installment_initial_percent: number;
  installment_count: number;
  installment_interval_days: number;
  installment_final_due_days_before: number;
  installment_grace_days: number;
  reservation_minutes: number;
  late_policy: string | null;
  content: Partial<SiteContent> | null;
  created_at: string;
  updated_at: string;
}

export interface TicketTypeRecord {
  id: string;
  event_id: string;
  name: string;
  slug: string;
  /** Full-payment price per seat, in kobo. */
  price_kobo: number;
  /** Total price per seat when paying by installments, in kobo. Null = installments unavailable. */
  installment_total_kobo: number | null;
  /** Number of installment payments per seat. Null = installments unavailable. */
  installment_count: number | null;
  capacity: number;
  description: string | null;
  benefits: string[];
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface TicketTypeAvailability extends TicketTypeRecord {
  sold: number;
  remaining: number;
}

export interface PublicEventData {
  event: EventRecord;
  content: SiteContent;
  ticketTypes: TicketTypeAvailability[];
  seatsRemaining: number;
  configured: boolean;
}

export interface ProfileRecord {
  id: string;
  attendee_id: string;
  full_name: string;
  email: string;
  phone: string;
  role: AppRole;
  created_at: string;
  updated_at: string;
}

export interface OrderRecord {
  id: string;
  reference: string;
  user_id: string;
  event_id: string;
  ticket_type_id: string;
  quantity: number;
  total_amount_kobo: number;
  amount_paid_kobo: number;
  outstanding_balance_kobo: number;
  status: OrderStatus;
  payment_plan: PlanType;
  reservation_expires_at: string | null;
  refund_due_kobo: number;
  amount_refunded_kobo: number;
  refund_reference: string | null;
  refunded_at: string | null;
  cancel_reason: string | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AttendeeRecord {
  id: string;
  order_id: string;
  event_id: string;
  ticket_type_id: string;
  full_name: string;
  email: string;
  phone: string;
  seat_id: string | null;
  unit_price_kobo: number;
  created_at: string;
}

export interface InstallmentRecord {
  id: string;
  order_id: string;
  sequence: number;
  amount_due_kobo: number;
  amount_paid_kobo: number;
  due_date: string;
  status: InstallmentStatus;
  paid_at: string | null;
  created_at: string;
}

export interface PaymentRecord {
  id: string;
  order_id: string;
  user_id: string;
  installment_id: string | null;
  reference: string;
  provider: string;
  provider_transaction_id: string | null;
  amount_kobo: number;
  currency: string;
  channel: string | null;
  payment_method: string | null;
  purpose: "full" | "initial" | "installment" | "balance";
  status: PaymentStatus;
  authorization_url: string | null;
  access_code: string | null;
  refund_status: string | null;
  refund_reference: string | null;
  refunded_amount_kobo: number;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TicketRecord {
  id: string;
  attendee_id: string;
  order_id: string;
  event_id: string;
  ticket_type_id: string;
  seat_id: string;
  ticket_code: string;
  qr_token: string;
  status: TicketStatus;
  issued_at: string;
  checked_in_at: string | null;
  checked_in_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderWithDetails extends OrderRecord {
  ticket_type: Pick<TicketTypeRecord, "id" | "name" | "slug"> | null;
  event: EventRecord | null;
  attendees: (AttendeeRecord & {
    seat_number: string | null;
    ticket_code: string | null;
    ticket_status: TicketStatus | null;
    qr_token: string | null;
  })[];
  installments: InstallmentRecord[];
  payments: PaymentRecord[];
}

export interface TicketPass {
  ticket: TicketRecord;
  attendee: AttendeeRecord;
  order: OrderRecord;
  event: EventRecord;
  ticketType: TicketTypeRecord;
  seatNumber: string;
}

export interface DoorStats {
  eventId: string | null;
  eventName?: string | null;
  capacity: number;
  admitted: number;
  ticketsAdmitted: number;
  passesAdmitted?: number;
  ticketsIssued: number;
  seatsLeft: number;
  seatsAvailable: number;
  seatsSold: number;
  seatsReserved: number;
}

export interface CheckInTicket {
  result:
    | "valid"
    | "checked_in"
    | "already_checked_in"
    | "invalid"
    | "rejected";
  reason?: string;
  attendeeName?: string;
  seatNumber?: string;
  ticketCategory?: string;
  ticketCode?: string;
  ticketStatus?: string;
  checkedInAt?: string;
  checkedInBy?: string;
  eventName?: string;
  eventDate?: string;
  stats?: DoorStats | null;
}
