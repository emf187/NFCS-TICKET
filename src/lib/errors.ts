export class AppError extends Error {
  code: string;
  status: number;

  constructor(message: string, options?: { code?: string; status?: number }) {
    super(message);
    this.name = "AppError";
    this.code = options?.code ?? "APP_ERROR";
    this.status = options?.status ?? 400;
  }
}

export class ConfigurationError extends AppError {
  constructor(message: string) {
    super(message, { code: "NOT_CONFIGURED", status: 503 });
    this.name = "ConfigurationError";
  }
}

export function errorMessage(error: unknown, fallback = "Something went wrong. Please try again."): string {
  if (error instanceof AppError) return error.message;
  if (error instanceof Error) {
    // Supabase and Postgres errors can contain internal detail. Only surface
    // messages we authored.
    if (error.message.startsWith("PAYMENT_")) return "We could not verify this payment. Please contact us.";
    if (error.message === "SOLD_OUT") return "That category has just sold out.";
    if (error.message === "SEATS_UNAVAILABLE") return "Those seats were taken while you were checking out. Please try again.";
    if (error.message === "ORDER_QUANTITY") return "You can book between 1 and 8 seats at a time.";
  }
  return fallback;
}
