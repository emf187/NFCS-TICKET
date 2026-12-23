import { z } from "zod";

export const attendeeSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Enter the attendee's full name.")
    .max(120, "Name is too long."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid email address.")
    .max(254),
  phone: z
    .string()
    .trim()
    .min(7, "Enter a valid phone number.")
    .max(30, "Phone number is too long."),
});

export type AttendeeInput = z.infer<typeof attendeeSchema>;

export const checkoutSchema = z.object({
  ticketTypeId: z.string().uuid("Choose a ticket category."),
  quantity: z.coerce.number().int().min(1).max(8),
  plan: z.enum(["full", "installment"]),
  attendees: z.array(attendeeSchema).min(1).max(8),
  acceptTerms: z
    .boolean()
    .refine((value) => value === true, { message: "Accept the terms to continue." }),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;

export const shopClaimSchema = z.object({
  windowId: z.string().trim().min(1, "Choose a payment window.").max(80),
  reference: z
    .string()
    .trim()
    .min(3, "Enter the payment reference from your Paystack receipt.")
    .max(120, "That payment reference is too long.")
    .transform((value) => value.replace(/\s+/g, "")),
  fullName: attendeeSchema.shape.fullName,
  email: attendeeSchema.shape.email,
  phone: attendeeSchema.shape.phone,
});

export type ShopClaimInput = z.infer<typeof shopClaimSchema>;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
});

export const otpSchema = loginSchema.extend({
  token: z.string().trim().regex(/^\d{6,10}$/, "Enter the code from the email."),
});

export const profileSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name.").max(120),
  phone: z.string().trim().min(7, "Enter a valid phone number.").max(30),
});

export const usherSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Enter the usher's full name.")
    .max(120, "Name is too long."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid email address.")
    .max(254, "Email address is too long."),
});

export type UsherInput = z.infer<typeof usherSchema>;

export const checkInSchema = z.object({
  code: z.string().trim().min(3, "Enter a ticket code.").max(200),
  force: z.boolean().optional().default(false),
});

export const ticketTypeSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    priceKobo: z.number().int().min(0).max(100_000_000),
    installmentTotalKobo: z.number().int().min(0).max(500_000_000).nullable().optional(),
    installmentCount: z.number().int().min(2).max(12).nullable().optional(),
    capacity: z.number().int().min(1).max(500),
    description: z.string().trim().max(600).optional().default(""),
    benefits: z.array(z.string().trim().min(1).max(120)).max(8).optional().default([]),
    isActive: z.boolean().optional().default(true),
    sortOrder: z.number().int().min(0).max(1000).optional().default(0),
  })
  .superRefine((value, ctx) => {
    const hasTotal = value.installmentTotalKobo != null && value.installmentTotalKobo > 0;
    const hasCount = value.installmentCount != null;
    if (hasTotal !== hasCount) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["installmentTotalKobo"],
        message: "Set both the installment total and the number of payments, or leave both blank.",
      });
      return;
    }
    if (hasTotal && hasCount) {
      if ((value.installmentCount ?? 0) < 2 || (value.installmentCount ?? 0) > 12) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["installmentCount"],
          message: "Installment plans need 2 to 12 payments.",
        });
      }
      if ((value.installmentTotalKobo ?? 0) < value.priceKobo) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["installmentTotalKobo"],
          message: "The installment total cannot be less than the full-payment price.",
        });
      }
    }
  });

export const eventSettingsSchema = z.object({
  name: z.string().trim().min(2).max(120),
  eventDate: z.string().trim().min(1),
  venue: z.string().trim().max(160).optional().default(""),
  address: z.string().trim().max(300).optional().default(""),
  city: z.string().trim().max(80).optional().default("Warri, Delta State"),
  description: z.string().trim().max(1000).optional().default(""),
  capacity: z.coerce.number().int().min(1).max(650),
  installmentsEnabled: z.coerce.boolean().optional().default(true),
  initialPercent: z.coerce.number().min(1).max(99),
  installmentCount: z.coerce.number().int().min(2).max(12),
  intervalDays: z.coerce.number().int().min(1).max(365),
  finalDueDaysBefore: z.coerce.number().int().min(0).max(365),
  graceDays: z.coerce.number().int().min(0).max(90),
  reservationMinutes: z.coerce.number().int().min(5).max(1440),
  latePolicy: z.string().trim().max(2000).optional().default(""),
});

export const archiveItemSchema = z.object({
  id: z.string().min(1),
  imageUrl: z.string().min(1),
  year: z.string().trim().min(1).max(20),
  title: z.string().trim().min(1).max(120),
  caption: z.string().trim().max(400).optional().default(""),
  collection: z.string().trim().max(60).optional(),
  width: z.number().int().positive().max(12000).optional(),
  height: z.number().int().positive().max(12000).optional(),
  videoUrl: z.string().max(1000).optional(),
  videoDuration: z.string().trim().max(10).optional(),
});

export const contentSchema = z.object({
  hero: z.object({
    eyebrow: z.string().max(120),
    headline: z.string().max(200),
    accent: z.string().max(80),
    support: z.string().max(400),
    posterUrl: z.string().max(1000),
    videoUrl: z.string().max(1000),
    slides: z
      .array(
        z.object({
          id: z.string().max(80),
          imageUrl: z.string().max(1000),
          label: z.string().max(120),
          alt: z.string().max(300),
        }),
      )
      .max(8),
  }),
  feature: z.object({
    eyebrow: z.string().max(120),
    label: z.string().max(80),
    name: z.string().max(80),
    presentedBy: z.string().max(160),
    logline: z.string().max(300),
    body: z.array(z.string().max(1500)).max(6),
    posterUrl: z.string().max(1000),
    posterAlt: z.string().max(300),
    backdropUrl: z.string().max(1000),
    details: z.array(z.object({ label: z.string().max(80), value: z.string().max(160) })).max(8),
    ctaLabel: z.string().max(80),
    ctaHref: z.string().max(300),
  }),
  about: z.object({
    eyebrow: z.string().max(120),
    title: z.string().max(200),
    accent: z.string().max(80),
    body: z.array(z.string().max(1500)).max(8),
    imageUrl: z.string().max(1000),
    imageAlt: z.string().max(300),
    quote: z.string().max(300),
  }),
  experience: z.object({
    eyebrow: z.string().max(120),
    title: z.string().max(200),
    accent: z.string().max(80),
    intro: z.string().max(500),
    items: z
      .array(
        z.object({
          id: z.string().max(80),
          act: z.string().max(40),
          title: z.string().max(80),
          description: z.string().max(600),
          imageUrl: z.string().max(1000),
          imageAlt: z.string().max(300),
        }),
      )
      .max(6),
  }),
  schedule: z.object({
    eyebrow: z.string().max(120),
    title: z.string().max(200),
    accent: z.string().max(80),
    intro: z.string().max(500),
    note: z.string().max(400),
    items: z
      .array(
        z.object({
          id: z.string().min(1).max(80),
          time: z.string().trim().max(40),
          title: z.string().trim().min(1, "Give the schedule item a title.").max(100),
          tag: z.string().trim().max(60),
          description: z.string().trim().max(500),
          posterUrl: z.string().min(1, "Upload a poster for the schedule item.").max(1000),
          posterAlt: z.string().trim().max(300),
        }),
      )
      .max(20),
  }),
  archive: z.object({
    eyebrow: z.string().max(120),
    title: z.string().max(200),
    accent: z.string().max(80),
    intro: z.string().max(500),
    items: z.array(archiveItemSchema).max(200),
  }),
  trailer: z.object({
    eyebrow: z.string().max(120),
    title: z.string().max(200),
    description: z.string().max(500),
    videoUrl: z.string().max(1000),
    posterUrl: z.string().max(1000),
    duration: z.string().max(20),
  }),
  tickets: z.object({
    eyebrow: z.string().max(120),
    title: z.string().max(200),
    accent: z.string().max(80),
    note: z.string().max(500),
    soldOut: z.string().max(500),
    paymentWindows: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(80),
          label: z.string().trim().min(1, "Give the payment window a label.").max(80),
          description: z.string().trim().max(300),
          url: z
            .string()
            .trim()
            .max(600)
            .regex(/^https?:\/\/[^\s]+$/i, "Enter a full http(s) payment link."),
        }),
      )
      .max(8),
  }),
  contact: z.object({
    email: z.string().max(200),
    phone: z.string().max(60),
    location: z.string().max(160),
    socials: z.array(z.object({ label: z.string().max(60), url: z.string().max(500) })).max(8),
  }),
  legal: z.object({
    terms: z.string().max(20000),
    privacy: z.string().max(20000),
    refunds: z.string().max(20000),
    updated: z.string().max(80),
  }),
});
