"use client";
import dynamic from "next/dynamic";
import content from "../content.json";

const Hero3D = dynamic(() => import("./Hero3D"), { ssr: false });

export default function Page() {
  const accent = content.accent || "#7c5cff";
  return (
    <main className="min-h-screen bg-neutral-950 text-white" style={{ ["--accent" as string]: accent }}>
      <section className="relative flex min-h-screen items-center">
        <div className="absolute inset-0">
          <Hero3D color={accent} />
        </div>
        <div className="relative z-10 mx-auto w-[min(1100px,92%)]">
          <p className="mb-4 inline-block rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs uppercase tracking-[.2em] text-white/70 backdrop-blur">
            {content.tagline}
          </p>
          <h1 className="max-w-3xl text-5xl font-extrabold leading-[1.05] tracking-tight sm:text-7xl">{content.title}</h1>
          <p className="mt-6 max-w-xl text-lg text-white/70">{content.description}</p>
          <a href={content.cta?.url || "#features"} className="mt-8 inline-block rounded-2xl px-6 py-3 font-semibold" style={{ background: accent }}>
            {content.cta?.label || "Get started"}
          </a>
        </div>
      </section>
      <section id="features" className="mx-auto grid w-[min(1100px,92%)] gap-5 py-24 sm:grid-cols-2 lg:grid-cols-3">
        {content.sections.map((section) => (
          <article key={section.heading} className="rounded-3xl border border-white/10 bg-white/5 p-7 backdrop-blur transition hover:-translate-y-1">
            <h3 className="text-xl font-bold">{section.heading}</h3>
            <p className="mt-2 text-white/65">{section.body}</p>
          </article>
        ))}
      </section>
    </main>
  );
}
