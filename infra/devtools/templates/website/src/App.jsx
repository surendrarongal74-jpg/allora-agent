import { lazy, Suspense, useEffect } from "react";
import content from "./content.json";

const Hero3D = lazy(() => import("./Hero3D.jsx"));

function useReveal() {
  useEffect(() => {
    const items = document.querySelectorAll("[data-reveal]");
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((entry) => entry.isIntersecting && entry.target.classList.add("animate-rise")),
      { threshold: 0.15 },
    );
    items.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, []);
}

export default function App() {
  useReveal();
  const accent = content.accent || "#7c5cff";
  useEffect(() => {
    document.documentElement.style.setProperty("--accent", accent);
    if (content.font) {
      document.documentElement.style.setProperty("--font", `"${content.font}"`);
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(content.font)}:wght@400;600;800&display=swap`;
      document.head.appendChild(link);
    }
    document.title = content.title;
  }, [accent]);

  return (
    <main className="min-h-screen overflow-x-hidden">
      <nav className="fixed inset-x-0 top-4 z-20 mx-auto flex w-[min(1100px,92%)] items-center justify-between rounded-2xl px-5 py-3 glass">
        <span className="font-extrabold tracking-tight">{content.title}</span>
        <a href={content.cta?.url || "#features"} className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold transition hover:scale-105 hover:brightness-110">
          {content.cta?.label || "Explore"}
        </a>
      </nav>

      <section className="relative flex min-h-screen items-center">
        <div className="absolute inset-0">
          <Suspense fallback={<div className="h-full w-full bg-gradient-to-br from-neutral-900 to-black" />}>
            <Hero3D color={accent} />
          </Suspense>
        </div>
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,rgba(0,0,0,.85))]" />
        <div className="relative z-10 mx-auto w-[min(1100px,92%)] animate-rise">
          <p className="mb-4 inline-block rounded-full px-3 py-1 text-xs uppercase tracking-[.2em] text-white/70 glass">{content.tagline}</p>
          <h1 className="max-w-3xl text-5xl font-extrabold leading-[1.05] tracking-tight sm:text-7xl">{content.title}</h1>
          <p className="mt-6 max-w-xl text-lg text-white/70">{content.description}</p>
          <div className="pointer-events-auto mt-8 flex gap-3">
            <a href={content.cta?.url || "#features"} className="glow rounded-2xl bg-accent px-6 py-3 font-semibold transition hover:-translate-y-0.5">
              {content.cta?.label || "Get started"}
            </a>
            <a href="#features" className="rounded-2xl px-6 py-3 font-semibold glass transition hover:bg-white/10">Learn more</a>
          </div>
        </div>
      </section>

      <section id="features" className="mx-auto grid w-[min(1100px,92%)] gap-5 py-24 sm:grid-cols-2 lg:grid-cols-3">
        {(content.sections || []).map((section) => (
          <article key={section.heading} data-reveal className="group rounded-3xl p-7 opacity-0 glass transition duration-300 hover:-translate-y-1 hover:border-white/25">
            <div className="mb-5 h-10 w-10 rounded-xl bg-accent/80 transition group-hover:rotate-12 group-hover:scale-110" />
            <h3 className="text-xl font-bold">{section.heading}</h3>
            <p className="mt-2 text-white/65">{section.body}</p>
          </article>
        ))}
      </section>

      {(content.contact?.email || content.contact?.phone) && (
        <section data-reveal className="mx-auto mb-24 w-[min(1100px,92%)] rounded-3xl p-10 text-center opacity-0 glass">
          <h2 className="text-3xl font-bold">Get in touch</h2>
          <p className="mt-3 text-white/70">
            {content.contact.email && <a className="underline" href={`mailto:${content.contact.email}`}>{content.contact.email}</a>}
            {content.contact.email && content.contact.phone && " · "}
            {content.contact.phone && <a className="underline" href={`tel:${content.contact.phone}`}>{content.contact.phone}</a>}
          </p>
        </section>
      )}

      <footer className="border-t border-white/10 py-8 text-center text-sm text-white/50">© {new Date().getFullYear()} {content.title}</footer>
    </main>
  );
}
