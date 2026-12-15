import { LogOut } from "lucide-react";
import { signOutAction } from "@/app/actions/auth";
import { ProfileForm } from "@/components/profile-form";
import { requireUser } from "@/lib/auth";
import { formatDateTime } from "@/lib/dates";

export default async function ProfilePage() {
  const session = await requireUser("/account/profile");

  return (
    <div className="grid gap-10 lg:grid-cols-12 lg:gap-16">
      <section className="lg:col-span-7">
        <h2 className="font-mono text-[10px] uppercase tracking-[0.24em] text-bone/70">
          Contact details
        </h2>
        <p className="mt-2 max-w-lg text-sm leading-relaxed text-bone/55">
          These details appear on your orders and help the organiser reach you about the event.
          Attendee names and emails on a pass belong to that attendee and are edited per order.
        </p>
        <div className="mt-6">
          <ProfileForm
            fullName={session.profile.full_name ?? ""}
            phone={session.profile.phone ?? ""}
          />
        </div>
      </section>

      <aside className="lg:col-span-5">
        <div className="border border-white/12 bg-coal/30 p-6">
          <h2 className="font-mono text-[10px] uppercase tracking-[0.24em] text-bone/70">Identity</h2>
          <dl className="mt-5 space-y-4 text-[12px]">
            <div>
              <dt className="font-mono text-[8px] uppercase tracking-[0.18em] text-ash">Email</dt>
              <dd className="mt-1 break-all text-bone/80">{session.profile.email}</dd>
              <dd className="mt-1 text-[10px] text-ash">
                Email changes are handled by the organiser to keep passes secure.
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[8px] uppercase tracking-[0.18em] text-ash">
                Attendee ID
              </dt>
              <dd className="mt-1 font-mono text-bone/80">{session.profile.attendee_id}</dd>
            </div>
            <div>
              <dt className="font-mono text-[8px] uppercase tracking-[0.18em] text-ash">Role</dt>
              <dd className="mt-1 capitalize text-bone/80">{session.profile.role}</dd>
            </div>
            <div>
              <dt className="font-mono text-[8px] uppercase tracking-[0.18em] text-ash">
                Member since
              </dt>
              <dd className="mt-1 text-bone/80">{formatDateTime(session.profile.created_at)}</dd>
            </div>
          </dl>

          <form action={signOutAction} className="mt-7 border-t border-white/10 pt-5">
            <button type="submit" className="btn-ghost w-full">
              <LogOut className="h-3.5 w-3.5" aria-hidden /> Sign out
            </button>
          </form>
        </div>

        <p className="mt-4 text-[11px] leading-relaxed text-ash">
          Signing out clears the secure session on this device. Your passes remain available from
          the link in your ticket emails.
        </p>
      </aside>
    </div>
  );
}
