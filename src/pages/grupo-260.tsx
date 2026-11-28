import { useEffect, useRef, useState } from "react";
import { ArchitectureDiagram } from "@/components/architecture-diagram";

const facts = [
  ["Role", "Lead developer and infrastructure (volunteer)"],
  [
    "Team",
    "I built most of the platform. Another volunteer developer contributed from 2023 to 2026, on division management, scouts' personal progress and invoicing. One volunteer currently helps with maintenance and bug fixes.",
  ],
  ["Timeframe", "2016 to present"],
  [
    "Evolution",
    "Started as a React app with an Express API. The frontend moved to Next.js in early 2024; moving the backend into it is the next step.",
  ],
  [
    "App",
    "Next.js, with Server Actions as a server-side layer in front of the API that keeps secrets and session data off the client; Express + TypeScript API with MikroORM, PostgreSQL 18, Redis (BullMQ, Socket.IO)",
  ],
  [
    "Infrastructure",
    "ZimaBoard home server, Docker Swarm, Nginx, self-hosted GitHub Actions runners",
  ],
];

const features = [
  [
    "Members",
    "Scout records, enrollments with a public pre-enrollment form, section management, attendance, personal progress",
  ],
  [
    "Finance",
    "Invoicing (single, bulk and batch), transactions, bank reconciliation, analytical accounts, member fees, PDF invoices by email, Odoo sync",
  ],
  [
    "Inventory",
    "Items, categories, storage spaces, requisitions, expiry tracking, a uniform bank",
  ],
  ["Events", "A point of sale for group events"],
  [
    "Administration",
    "Users and roles, audit log, a secure shared credentials vault, real-time notifications",
  ],
];

// Why the stack looks the way it does, with the trade-off each choice accepts.
const decisions = [
  {
    title: "Next.js in front of the Express API",
    why: "The API is large, so the frontend moved first. Server Actions sit in front of the API, keeping secrets and session data on the server while endpoints move over.",
    tradeoff: "Two server layers to maintain until the migration is done.",
  },
  {
    title: "Single-node Docker Swarm",
    why: "Zero-downtime rolling deploys, which Compose lacks, with far less overhead than k3s on a 4-core, 8 GB box. It reuses the same compose files.",
    tradeoff: "The server is a single point of failure.",
  },
  {
    title: "Odoo for bank data",
    why: "The group's accounting system from 2016 to 2024. It still fetches bank transactions, since it's certified for bank APIs and one app is free. Enable Banking is being evaluated to replace it.",
    tradeoff: "Bank data depends on a third party and a sync job.",
  },
  {
    title: "Cloudflare and dynamic DNS",
    why: "The national association owns each group's DNS record in its Cloudflare account. Ours points at a dynamic DNS name that a container keeps updated with the home IP.",
    tradeoff:
      "DNS changes need the association, and the free DNS service has no guarantees.",
  },
];

// The headline challenge, told in full.
const featured = {
  title: "Deploys broke open tabs",
  situation:
    "Next.js Server Actions are tied to the build that served the page, so a tab opened before a deploy keeps calling actions that no longer exist.",
  problem:
    "The first form submit after a deploy failed with \u201cFailed to find Server Action\u201d. A volunteer could fill in a long form, press save, and lose the work.",
  solution:
    "A version endpoint changes with every deploy, and a watcher at the top of the React tree checks it every 5 minutes and when the tab regains focus. A stale tab reloads, but first saves the form values to sessionStorage by field name (never passwords) and fills them back in afterwards.",
  result:
    "The complaints stopped, and there have been no reports of lost work or \u201cFailed to find Server Action\u201d errors since.",
};

// The rest, short: what went wrong and what I did.
const challenges: {
  title: string;
  problem?: string;
  solution?: string;
  items?: string[];
}[] = [
  {
    title: "Moving to new hardware",
    problem:
      "Moving to a ZimaBoard 2 renamed the network interfaces, which broke the network bond, and NetworkManager broke DNS.",
    solution:
      "Planned for the rename, fixed the bond and pinned DNS to the gateway, then verified the RAID, Swarm and both links. Under an hour of downtime, announced in advance.",
  },
  {
    title: "Self-hosted CI and builds",
    problem:
      "Builds ran out of memory on the shared 8 GB server, every run started from scratch, and deploys failed over SSH.",
    solution:
      "Capped the build's Node heap, gave each runner a persistent cache, and traced the failures to a deleted deploy key, now kept in GitHub Secrets.",
  },
  {
    title: "Security patching",
    problem:
      "Critical remote-code-execution bugs in Nginx's HTTP/2 handling (CVE-2026-123007, CVE-2026-123633) exposed the public reverse proxy.",
    solution:
      "Upgraded to Nginx 1.30.7 two days after the fix was released on 18 November 2026.",
  },
  {
    title: "Routine upkeep",
    items: [
      "Replaced an expired No-IP hostname with DuckDNS, updated by a small Swarm service",
      "Fixed a Cloudflare/Nginx HTTPS redirect loop",
      "Upgraded PostgreSQL 16 to 18 via a parallel container, comparing row counts before switching",
    ],
  },
];

// App screenshots, one per theme so they match the page. All show generated demo data.
const screenshots = [
  {
    name: "reconcile",
    height: 900,
    alt: "Bank reconciliation screen: a list of bank transactions on the left, and the selected transaction with matching open receipts on the right",
    caption: "Bank reconciliation: matching a transaction to open receipts.",
  },
  {
    name: "members",
    height: 1087,
    alt: "Members list with avatars, membership numbers, names and each member's section",
    caption: "Members list, filtered by section.",
  },
  {
    name: "invoices",
    height: 1087,
    alt: "Invoices list with partner, dates, amounts and colour-coded payment states",
    caption:
      "Invoices screen, where receipts are issued and their payment status tracked.",
  },
];

type Shot = (typeof screenshots)[number];

const modalAspect = 1440 / Math.max(...screenshots.map((s) => s.height));

const shotSrc = (name: string, theme: "light" | "dark") =>
  `${import.meta.env.BASE_URL}projects/grupo-260/${name}-${theme}.webp`;

// The light and dark versions of a screenshot; CSS shows the one matching the site's theme.
function ThemedImage({ shot, lazy = true }: { shot: Shot; lazy?: boolean }) {
  const common = {
    alt: shot.alt,
    width: 1440,
    height: shot.height,
    decoding: "async" as const,
    loading: lazy ? ("lazy" as const) : undefined,
  };
  return (
    <>
      <img
        src={shotSrc(shot.name, "light")}
        {...common}
        className="block h-auto w-full dark:hidden"
      />
      <img
        src={shotSrc(shot.name, "dark")}
        {...common}
        className="hidden h-auto w-full dark:block"
      />
    </>
  );
}

function ScreenshotGallery() {
  const [open, setOpen] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open !== null && !el.open) el.showModal();
    if (open === null && el.open) el.close();
  }, [open]);

  const step = (by: number) =>
    setOpen((current) =>
      current === null
        ? null
        : (current + by + screenshots.length) % screenshots.length,
    );

  const currentScreenshot = open === null ? null : screenshots[open];

  return (
    <>
      <div className="mt-8 grid gap-6 sm:grid-cols-2">
        {screenshots.map((s, index) => (
          <figure key={s.name} className={index === 0 ? "sm:col-span-2" : ""}>
            <button
              type="button"
              onClick={() => setOpen(index)}
              aria-label={`Enlarge: ${s.caption}`}
              className="block w-full cursor-zoom-in overflow-hidden rounded-xl border border-line transition hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <ThemedImage shot={s} />
            </button>
            <figcaption className="mt-2 text-sm text-muted">
              {s.caption}
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted">
        Screens shown with generated demo data. Click to enlarge.
      </p>

      <dialog
        ref={dialog}
        aria-label="Screenshot gallery"
        onClose={() => setOpen(null)}
        onClick={(event) =>
          event.target === event.currentTarget && setOpen(null)
        }
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") step(1);
          if (event.key === "ArrowLeft") step(-1);
        }}
        className="m-auto max-h-none max-w-none bg-transparent p-4 backdrop:bg-black/90 backdrop:backdrop-blur-sm sm:p-8"
      >
        {currentScreenshot && (
          <figure
            className="mx-auto"
            // Same width for every screenshot, sized so the tallest one still fits with the caption row.
            style={{
              width: `min(1440px, 92vw, calc((100dvh - 9rem) * ${modalAspect}))`,
            }}
          >
            <div className="overflow-hidden rounded-xl border border-white/10 shadow-2xl">
              <ThemedImage shot={currentScreenshot} lazy={false} />
            </div>
            <figcaption className="mt-3 flex flex-col gap-3 text-sm text-white/80 sm:flex-row sm:items-center sm:justify-between">
              <span>{currentScreenshot.caption}</span>
              <span className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => step(-1)}
                  aria-label="Previous screenshot"
                  className="rounded-full border border-white/20 px-3 py-1 hover:bg-white/10"
                >
                  ←
                </button>
                <span aria-live="polite">
                  {open! + 1} / {screenshots.length}
                </span>
                <button
                  type="button"
                  onClick={() => step(1)}
                  aria-label="Next screenshot"
                  className="rounded-full border border-white/20 px-3 py-1 hover:bg-white/10"
                >
                  →
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(null)}
                  aria-label="Close"
                  className="ml-2 rounded-full border border-white/20 px-3 py-1 hover:bg-white/10"
                >
                  ✕
                </button>
              </span>
            </figcaption>
          </figure>
        )}
      </dialog>
    </>
  );
}

// Headline figures for the results section (as of November 2026).
const stats = [
  { value: "101", label: "members" },
  { value: "9–10", label: "of 13 leaders active each month" },
  { value: "1,600+", label: "receipts issued" },
  { value: "~900", label: "bank transactions matched" },
];

// Committed work carries a target quarter; the rest is direction without a date.
const planned = [
  {
    when: "Q1 2027",
    text: "Automated off-site backups (Restic to S3). Until then, the lack of off-site backups is a known risk that I've accepted",
  },
  {
    when: "Q1 2027",
    text: "Fine-grained, permission-based access control: 12 profiles mapped to view, edit and delete permissions on each resource, replacing today's access, which follows each leader's role in the group",
  },
  {
    when: "Q3 2027",
    text: "Merge the Express API into Next.js. The Server Actions already sit between the browser and the API, so they act as the transitional layer while endpoints move over",
  },
];

const later = [
  "External uptime monitoring and self-hosted error tracking (evaluating Gatus and Bugsink)",
  "Integration with the national federation's membership system (Orgo)",
  "A built-in wiki for the group (spec drafted)",
];

function H2({ children }: { children: React.ReactNode }) {
  return <h2 className="mt-16 font-display text-2xl font-bold">{children}</h2>;
}

export function Grupo260() {
  useEffect(() => {
    document.title = "Grupo 260 Platform case study · Bruno Martins";
    return () => {
      document.title = "Bruno Martins · Full Stack Developer";
    };
  }, []);

  return (
    <article className="mx-auto max-w-3xl px-6 py-16 sm:py-24">
      <a
        href={`${import.meta.env.BASE_URL}#projects`}
        className="text-sm font-semibold text-accent hover:underline"
      >
        ← All projects
      </a>

      <p className="mt-10 font-display text-sm font-semibold uppercase tracking-widest text-accent">
        Case study
      </p>
      <h1 className="mt-3 font-display text-4xl font-bold leading-tight tracking-tight">
        Grupo 260 Platform: a scout group's back office on one home server
      </h1>
      <p className="mt-6 text-lg leading-relaxed text-muted">
        I designed, built and run the internal management platform for Grupo
        260, a Portuguese scout group, end to end: the app, the server it runs
        on and the pipeline that deploys it.
      </p>

      <dl className="mt-10 grid gap-x-8 gap-y-4 rounded-2xl border border-line bg-panel p-6 sm:grid-cols-[auto_1fr]">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-sm font-semibold">{label}</dt>
            <dd className="text-sm text-muted">{value}</dd>
          </div>
        ))}
      </dl>

      <H2>Context and problem</H2>
      <div className="mt-4 space-y-4 leading-relaxed text-muted">
        <p>
          Grupo 260 is a local scout group in Seixal, part of the Portuguese
          Scout Association (AEP). Its leaders are volunteers, so any tool has
          to be simple to use and cheap to run.
        </p>
        <p>
          Before the platform, the group's records lived in spreadsheets spread
          across Google Drive, with no single place to find or trust the data.
          The platform replaces them with one back office, with access tied to
          each leader's role in the group, so a division leader gets their
          division's dashboard and the group leader manages members and user
          accounts:
        </p>
      </div>
      <dl className="mt-6 divide-y divide-line border-y border-line">
        {features.map(([area, text]) => (
          <div
            key={area}
            className="grid gap-1 py-4 sm:grid-cols-[9rem_1fr] sm:gap-6"
          >
            <dt className="font-display font-semibold">{area}</dt>
            <dd className="text-muted">{text}</dd>
          </div>
        ))}
      </dl>
      <ScreenshotGallery />

      <p className="mt-8 leading-relaxed text-muted">
        Constraints that shaped the design:
      </p>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-muted marker:text-accent-bright">
        <li>No budget for cloud hosting, so it runs on a small home server</li>
        <li>Single organisation, so no multi-tenancy</li>
        <li>
          Maintained by a small volunteer team (one to three people over the
          years), so deploys and upkeep had to be automated
        </li>
      </ul>

      <H2>Architecture</H2>
      <ArchitectureDiagram />

      <H2>Design decisions</H2>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {decisions.map((d) => (
          <section
            key={d.title}
            className="flex flex-col rounded-2xl border border-line p-5"
          >
            <h3 className="font-display font-semibold">{d.title}</h3>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">
              {d.why}
            </p>
            <p className="mt-4 border-t border-line pt-3 text-sm leading-relaxed text-muted">
              <span className="font-semibold text-ink">Trade-off:</span>{" "}
              {d.tradeoff}
            </p>
          </section>
        ))}
      </div>

      <H2>Challenges solved</H2>
      <p className="mt-4 leading-relaxed text-muted">
        With production on a single home server, there's no one else to hand a
        problem to. These are the ones that taught me the most.
      </p>
      <section className="mt-6 rounded-2xl border border-line bg-panel p-6">
        <h3 className="font-display text-lg font-semibold">{featured.title}</h3>
        <dl className="mt-4 grid gap-4 sm:grid-cols-3">
          {(
            [
              ["Situation", featured.situation],
              ["What went wrong", featured.problem],
              ["What I did", featured.solution],
            ] as const
          ).map(([label, text]) => (
            <div key={label}>
              <dt className="text-xs font-semibold uppercase tracking-wider text-accent">
                {label}
              </dt>
              <dd className="mt-1 text-sm leading-relaxed text-muted">
                {text}
              </dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 border-t border-line pt-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">Result</p>
          <p className="mt-1 text-sm leading-relaxed text-ink">{featured.result}</p>
        </div>
      </section>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {challenges.map((c) => (
          <section key={c.title} className="rounded-2xl border border-line p-5">
            <h3 className="font-display font-semibold">{c.title}</h3>
            {c.items ? (
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted marker:text-accent-bright">
                {c.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : (
              <>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  {c.problem}
                </p>
                <p className="mt-3 text-sm leading-relaxed">
                  <span className="font-semibold text-accent">Fix:</span>{" "}
                  {c.solution}
                </p>
              </>
            )}
          </section>
        ))}
      </div>

      <H2>Results</H2>
      <dl className="mt-6 grid grid-cols-2 gap-6 rounded-2xl border border-line bg-panel p-6 sm:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="flex flex-col gap-1">
            <dt className="text-sm leading-snug text-muted">{stat.label}</dt>
            <dd className="order-first whitespace-nowrap font-display text-3xl font-bold tracking-tight text-accent">
              {stat.value}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-6 leading-relaxed text-muted">
        The platform is the group's day-to-day system. It holds 101 members, and
        9 to 10 of the 13 leaders use it themselves in a typical month, mostly
        without needing help. Since invoicing moved into the app, it has issued
        over 1,600 receipts (1,215 so far in 2026, up from 386 in 2025) and
        matched about 900 bank transactions to them. The only running cost is
        the server's power draw, an estimated €1.50–3 a month.
      </p>
      <H2>What's next</H2>
      <h3 className="mt-6 font-display text-lg font-semibold">Planned</h3>
      <ul className="mt-3 space-y-3 text-muted">
        {planned.map(({ when, text }) => (
          <li key={text} className="flex flex-col gap-1 sm:flex-row sm:gap-4">
            <span className="shrink-0 font-display text-sm font-semibold whitespace-nowrap text-accent sm:w-20 sm:pt-0.5">
              {when}
            </span>
            <span>{text}</span>
          </li>
        ))}
      </ul>
      <h3 className="mt-8 font-display text-lg font-semibold">Future work</h3>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-muted marker:text-accent-bright">
        {later.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </article>
  );
}
