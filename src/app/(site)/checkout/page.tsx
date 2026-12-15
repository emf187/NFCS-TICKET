import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, CalendarX } from "lucide-react";
import { CheckoutForm } from "@/components/checkout-form";
import { requireUser } from "@/lib/auth";
import { getTicketTypeForCheckout } from "@/lib/event";

export const metadata: Metadata = {
  title: "Checkout",
  robots: { index: false, follow: false },
};

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const params = await searchParams;
  const typeId = params.type ?? "";

  if (!typeId) {
    return (
      <div className="flex min-h-[70svh] items-center justify-center px-6 pt-24">
        <div className="max-w-md border border-white/12 bg-coal/50 p-8 text-center">
          <CalendarX className="mx-auto h-6 w-6 text-blood" aria-hidden />
          <h1 className="display mt-5 text-3xl text-bone">CHOOSE A CATEGORY.</h1>
          <p className="mt-4 text-sm leading-relaxed text-bone/55">
            Checkout starts from the admissions section, where every category is listed.
          </p>
          <Link href="/#tickets" className="btn-primary mt-6">
            View admissions
          </Link>
        </div>
      </div>
    );
  }

  const session = await requireUser(`/checkout?type=${typeId}`);
  const found = await getTicketTypeForCheckout(typeId).catch(() => null);

  if (!found) {
    return (
      <div className="flex min-h-[70svh] items-center justify-center px-6 pt-24">
        <div className="max-w-md border border-white/12 bg-coal/50 p-8 text-center">
          <CalendarX className="mx-auto h-6 w-6 text-blood" aria-hidden />
          <h1 className="display mt-5 text-3xl text-bone">THIS CATEGORY IS CLOSED.</h1>
          <p className="mt-4 text-sm leading-relaxed text-bone/55">
            It may have been paused, sold out or withdrawn. The current categories are on the
            admissions page.
          </p>
          <Link href="/#tickets" className="btn-primary mt-6">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Back to admissions
          </Link>
        </div>
      </div>
    );
  }

  const { event, ticketType, remaining } = found;
  if (remaining === 0) {
    return (
      <div className="flex min-h-[70svh] items-center justify-center px-6 pt-24">
        <div className="max-w-md border border-white/12 bg-coal/50 p-8 text-center">
          <CalendarX className="mx-auto h-6 w-6 text-blood" aria-hidden />
          <h1 className="display mt-5 text-3xl text-bone">SOLD OUT.</h1>
          <p className="mt-4 text-sm leading-relaxed text-bone/55">
            Every seat in this category has been taken. Other categories may still be open.
          </p>
          <Link href="/#tickets" className="btn-primary mt-6">
            View admissions
          </Link>
        </div>
      </div>
    );
  }

  return (
    <CheckoutForm
      event={event}
      ticketType={ticketType}
      remaining={remaining}
      defaults={{
        fullName: session.profile.full_name ?? "",
        email: session.profile.email || session.user.email || "",
        phone: session.profile.phone ?? "",
      }}
    />
  );
}
