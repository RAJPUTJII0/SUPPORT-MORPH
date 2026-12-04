import { LifeBuoy, ShieldCheck, Sparkles } from "lucide-react";

export default function AuthLayout({ children, eyebrow, title, description }) {
  return (
    <main className="min-h-screen bg-canvas text-ink">
      <div className="mx-auto grid min-h-screen max-w-7xl items-center gap-10 px-5 py-10 lg:grid-cols-[1fr_0.85fr] lg:px-12">
        <section className="mx-auto w-full max-w-xl">
          <a href="/login" className="inline-flex items-center gap-3" aria-label="SupportMorph home">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand text-white shadow-lg shadow-brand/20">
              <LifeBuoy size={23} strokeWidth={2.2} />
            </span>
            <span className="text-xl font-bold tracking-tight">SupportMorph</span>
          </a>

          <div className="mt-14 max-w-lg lg:mt-20">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white px-3 py-1.5 text-xs font-semibold text-brand shadow-sm">
              <Sparkles size={14} />
              A calmer way to solve customer issues
            </div>
            <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
              Support that shifts with the situation.
            </h1>
            <p className="mt-5 max-w-md text-base leading-7 text-muted">
              One thoughtful workspace for the details your team needs to help every customer.
            </p>
          </div>

          <div className="mt-10 grid gap-3 sm:grid-cols-2">
            <Feature icon={<Sparkles size={17} />} title="Intent-led workspace" text="Bring relevant context into focus." />
            <Feature icon={<ShieldCheck size={17} />} title="Private by design" text="Your session stays in a secure cookie." />
          </div>
        </section>

        <section className="mx-auto w-full max-w-md">
          <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-card sm:p-9">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand">{eyebrow}</p>
            <h2 className="mt-3 text-2xl font-bold tracking-tight">{title}</h2>
            <p className="mt-2 text-sm leading-6 text-muted">{description}</p>
            <div className="mt-7">{children}</div>
          </div>
          <p className="mt-5 text-center text-xs text-muted">
            SupportMorph · Secure workspace for support teams
          </p>
        </section>
      </div>
    </main>
  );
}

function Feature({ icon, title, text }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-slate-100 bg-white/70 p-4">
      <span className="mt-0.5 text-brand">{icon}</span>
      <div>
        <p className="text-sm font-semibold">{title}</p>
        <p className="mt-1 text-xs leading-5 text-muted">{text}</p>
      </div>
    </div>
  );
}
