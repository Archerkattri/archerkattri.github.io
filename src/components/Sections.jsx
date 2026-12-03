// Sections — Research, Personal projects, Experience, School,
// School projects, Gallery, Contact, Footer
import { useEffect, useRef, useState } from "react";
import { Icon } from "./Shell";
import { isCountable, formatCount } from "../motion/reveal";

/* ── shared section header ──
   `index` doubles as the grid coordinate in map view (e.g. "N1"). */
export function SectionHead({ index, label, title, em, sub }) {
  return (
    <div className="sec-head">
      <div className="sec-index">
        <span className="sec-n">{index}</span>
        <span className="sec-label">{label}</span>
        <span className="sec-rule" aria-hidden="true" />
      </div>
      <h2 className="sec-title">
        {title} {em && <em>{em}</em>}
      </h2>
      {sub && <p className="sec-sub">{sub}</p>}
    </div>
  );
}

function ExtLinks({ links }) {
  return (
    <div className="ext-links">
      {links.map(l => {
        const external = !l.href.startsWith("#");
        return (
          <a
            key={l.label}
            href={l.href}
            target={external ? "_blank" : undefined}
            rel={external ? "noopener" : undefined}
          >
            {l.label} {external ? <Icon name="external" size={10} /> : <span aria-hidden="true">→</span>}
          </a>
        );
      })}
    </div>
  );
}

/* ── hero proof line: flagship + numbers + libraries, all deep links ──
   Plain hash anchors so it works in both render targets: the grid's
   hashchange router lands the room (and scrolls the card via
   sectionFromHash), the prerendered document scrolls natively. */
export function ProofLine({ proof }) {
  const f = proof.flagship;
  return (
    <p className="hero-proof">
      <a className="proof-flagship" href={f.href}>
        <strong>{f.pre}</strong>
        <StatValue value={f.statA} unit={f.statAUnit} className="proof-stat" />
        {f.mid}
        <span className="proof-stat">{f.statB}</span>
        {f.post}
      </a>{" "}
      <span className="proof-libs">
        {proof.libraries.map((l, i) => (
          <span key={l.label}>
            {i > 0 && ", "}
            <a className="proof-lib" href={l.href}>{l.label}</a>
          </span>
        ))}
        {proof.librariesTail}
      </span>
    </p>
  );
}

/* Instrument readout with a count-up landing for plain numerics.
   SSR / no-JS / reduced-motion render the final value (the proof must
   read without animation); anything non-numeric stays static. */
function StatValue({ value, unit, className = "stat-v", smallClass = null }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(null);
  const countable = isCountable(value);
  useEffect(() => {
    if (!countable || !ref.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!("IntersectionObserver" in window)) return;
    const decimals = (value.split(".")[1] || "").length;
    const target = parseFloat(value.replace(/,/g, ""));
    setShown(formatCount(target, decimals, 0));
    let raf = 0;
    const io = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      io.disconnect();
      const t0 = performance.now();
      const dur = 1100;
      const tick = now => {
        const t = Math.min(1, (now - t0) / dur);
        setShown(formatCount(target, decimals, t));
        if (t < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    io.observe(ref.current);
    return () => { io.disconnect(); if (raf) cancelAnimationFrame(raf); };
  }, [countable, value]);
  return (
    <span className={className} ref={ref}>
      {shown ?? value}{unit ? <small className={smallClass}> {unit}</small> : null}
    </span>
  );
}

function formatClipTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

/* Hero clip, mounted when scrolled into view: the multi-MB forming
   clip must not download on room land before the visitor can see it.
   SSR/no-JS render the poster frame; reduced-motion visitors get the
   poster plus opt-in native controls instead of autoplay. */
function LazyClip({ media }) {
  const ref = useRef(null);
  const [on, setOn] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const [rate, setRate] = useState(1);
  const [reduced] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) { setOn(true); return; }
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) { setOn(true); io.disconnect(); }
    }, { rootMargin: "400px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  /* src ships in the markup so the no-JS prerender gets a playable,
     controls-on video (preload="none" keeps the fetch opt-in there).
     With JS, drive playback explicitly on entering view: flipping the
     autoPlay attribute alone does not start a preload="none" clip. */
  useEffect(() => {
    const el = ref.current;
    if (!el || !on || reduced) return;
    el.play().catch(() => {});
  }, [on, reduced]);

  const togglePlay = () => {
    const el = ref.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => {});
    else el.pause();
  };
  const seek = e => {
    const el = ref.current;
    if (!el || !dur) return;
    const next = Number(e.target.value);
    el.currentTime = next;
    setTime(next);
  };
  const toggleRate = () => {
    const el = ref.current;
    const next = rate === 1 ? 0.5 : 1;
    setRate(next);
    if (el) el.playbackRate = next;
  };

  return (
    <div className="clip-wrap">
      <video
        ref={ref}
        src={media.video}
        poster={media.poster}
        autoPlay={on && !reduced}
        controls={reduced || !on}
        muted loop playsInline preload="none"
        aria-label={media.caption}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onLoadedMetadata={e => setDur(e.currentTarget.duration || 0)}
        onTimeUpdate={e => setTime(e.currentTarget.currentTime || 0)}
      />
      {on && !reduced && (
        <div className="clip-bar" role="group" aria-label="Video playback controls">
          <button
            type="button"
            className="clip-btn"
            onClick={togglePlay}
            aria-label={playing ? "Pause video" : "Play video"}
          >
            {playing ? "❚❚" : "▶"}
          </button>
          <input
            type="range"
            className="clip-scrub"
            min={0}
            max={dur || 1}
            step={0.05}
            value={Math.min(time, dur || 1)}
            onChange={seek}
            aria-label="Seek video"
          />
          <span className="clip-time">{formatClipTime(time)} / {formatClipTime(dur)}</span>
          <button
            type="button"
            className="clip-btn clip-rate"
            onClick={toggleRate}
            aria-label={`Playback speed ${rate}x, click to toggle`}
          >
            {rate}×
          </button>
        </div>
      )}
    </div>
  );
}

function StatRow({ stats }) {
  return (
    <div className="stat-row">
      {stats.map((s, i) => (
        <div key={i} className="stat">
          <StatValue value={s.value} unit={s.unit} />
          <span className="stat-l">{s.label}</span>
        </div>
      ))}
    </div>
  );
}

function BenchmarkView({ benchmarks }) {
  const [tab, setTab] = useState(0);
  const active = benchmarks[tab] || benchmarks[0];
  return (
    <div className="bench-box">
      <div className="bench-tabs" role="tablist" aria-label="Benchmark splits">
        {benchmarks.map((b, i) => (
          <button
            key={b.split}
            type="button"
            role="tab"
            aria-selected={i === tab}
            className={"bench-tab" + (i === tab ? " on" : "")}
            onClick={() => setTab(i)}
          >
            {b.split}
          </button>
        ))}
      </div>
      <div className="bench-table" role="tabpanel">
        {active.rows.map((r, i) => (
          <div key={i} className="bench-row">
            <span className="bench-metric">{r.metric}</span>
            <span className="bench-ours">{r.ours}</span>
            <span className="bench-base">{r.baseline}: {r.baselineVal}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ──────────────── 01 / RESEARCH ──────────────── */
export function ResearchCard({ item }) {
  return (
    <article className={"sheet reveal" + (item.flagship ? " flagship" : "")} id={item.id}>
      {item.media && (
        <figure className="sheet-media">
          <LazyClip media={item.media} />
          <figcaption>{item.media.caption}</figcaption>
        </figure>
      )}
      <header className="sheet-head">
        <div>
          <h3 className="sheet-title">{item.title}</h3>
          <p className="sheet-subtitle">{item.subtitle}</p>
        </div>
        <div className="sheet-meta">
          <span className="pill">{item.tag}</span>
          <span className="sheet-date">{item.date}</span>
        </div>
      </header>
      <p className="sheet-role">{item.role}</p>
      <p className="sheet-body">{item.summary}</p>
      {item.stats && <StatRow stats={item.stats} />}
      {item.benchmarks && <BenchmarkView benchmarks={item.benchmarks} />}
      {item.details && (
        <details className="sheet-details">
          <summary>Method & results<span className="sum-mark" aria-hidden="true">+</span></summary>
          <ul>
            {item.details.map((d, i) => <li key={i}>{d}</li>)}
          </ul>
          {item.tools && (
            <div className="chip-row">
              {item.tools.map(t => <span key={t} className="chip">{t}</span>)}
            </div>
          )}
        </details>
      )}
      <footer className="sheet-foot">
        {item.links && item.links.length > 0 && <ExtLinks links={item.links} />}
        {item.note && <span className="sheet-note">{item.note}</span>}
      </footer>
    </article>
  );
}

export function ResearchSection({ data }) {
  const main = data.research.filter(r => !r.compact);
  const compact = data.research.filter(r => r.compact);
  return (
    <section id="research" className="section">
      <div className="container">
        <SectionHead index="01" label="Research" title="Perception through" em="occlusion."
          sub="SLAM when the easy signal is denied: visuo-tactile perception through the robot's own grasp (M.S. thesis), dense visual SLAM, and GNSS-denied navigation (B.S. thesis research)." />
        <div className="sheet-stack">
          {main.map(r => <ResearchCard key={r.id} item={r} />)}
        </div>
        <div className="compact-grid">
          {compact.map(r => (
            <div key={r.id} className="compact-row">
              <div className="compact-head">
                <h4>{r.title}</h4>
                <span className="compact-date">{r.date}</span>
              </div>
              <p>{r.subtitle}</p>
              <span className="pill dim">{r.tag}</span>
            </div>
          ))}
        </div>
        <div className="pub-list" aria-label="Publications">
          <div className="pub-label">Publications</div>
          {data.publications.map((p, i) => (
            <div key={i} className="pub-row">
              <span className="pub-title">{p.title}</span>
              <span className="pub-meta">{p.venue} · {p.date}</span>
              <span className="pub-linkcell">
                {p.href
                  ? <a className="pub-link" href={p.href} target="_blank" rel="noopener">{p.status} <Icon name="external" size={10} /></a>
                  : <span className="pub-status">{p.status}</span>}
                {p.page && <a className="pub-link" href={p.page} target="_blank" rel="noopener">{p.pageLabel} <Icon name="external" size={10} /></a>}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ──────────────── 02 / PERSONAL PROJECTS ──────────────── */
function InstallLine({ cmd }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(cmd).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }).catch(() => {});
  };
  return (
    <button
      className="install"
      onClick={copy}
      title={copied ? "Copied" : "Copy to clipboard"}
      aria-label={copied ? "Copied to clipboard" : `Copy ${cmd} to clipboard`}
    >
      <span className="install-ps1" aria-hidden="true">$</span>
      <code>{cmd}</code>
      <span className="install-copy">{copied ? <Icon name="check" size={13} /> : <Icon name="copy" size={13} />}</span>
      <span className="gv-live" aria-live="polite">{copied ? "Copied" : ""}</span>
    </button>
  );
}

function AdapterCluster({ adapters }) {
  // native <details>: works in the no-JS prerender too
  return (
    <details className="adapters">
      <summary className="adapters-toggle">+ The 16-repo accelerator family</summary>
      <div className="adapters-grid">
        {adapters.map(a => (
          <div key={a.name} className="adapter">
            <a href={a.url} target="_blank" rel="noopener" className="adapter-main">
              <span className="adapter-name"><Icon name="github" size={11} /> {a.name}</span>
              <span className="adapter-desc">{a.desc}</span>
            </a>
            {a.guide && <a href={a.guide} target="_blank" rel="noopener" className="adapter-guide">Docs & guide</a>}
          </div>
        ))}
      </div>
    </details>
  );
}

/* `adaptersAction` (map view) replaces the inline cluster with a
   pointer to the Adapters room. */
export function SoftwareCard({ item, adapters, adaptersAction, index = 0 }) {
  return (
    <article className="sw reveal" id={item.id}>
      <div className="sw-grid">
        <div className="sw-id">
          <div className="sw-sys">SYS.{String(index + 1).padStart(2, "0")}</div>
          <h3 className="sw-name">{item.name}</h3>
          <p className="sw-oneliner">{item.oneliner}</p>
          <InstallLine cmd={item.install} />
          <p className="sw-spec">{item.spec}</p>
          <ExtLinks links={item.links} />
        </div>
        <div className="sw-body">
          <p>{item.summary}</p>
          <dl className="sw-stats">
            {item.stats.map((s, i) => (
              <div key={i} className="sw-stat">
                <dt>{s.label}</dt>
                <dd>{s.value}</dd>
              </div>
            ))}
          </dl>
          {item.adaptersNote && (adaptersAction ?? <AdapterCluster adapters={adapters} />)}
        </div>
      </div>
    </article>
  );
}

export function getFeaturedSoftware(data) {
  const byId = new Map(data.software.map(item => [item.id, item]));
  return data.featuredSoftwareIds.map(id => byId.get(id)).filter(Boolean);
}

export function getCompactSoftware(data) {
  const featured = new Set(data.featuredSoftwareIds);
  return data.software.filter(item => !featured.has(item.id));
}

export function CompactProjects({ items }) {
  return (
    <details className="project-fold">
      <summary className="project-fold-toggle">
        <span>
          <span className="bg-label">More personal projects</span>
          <span className="project-fold-count">{items.length} compact entries</span>
        </span>
        <span className="sum-mark" aria-hidden="true">+</span>
      </summary>
      <div className="project-compact-list">
        {items.map(item => (
          <article className="project-compact-row" id={item.id} key={item.id}>
            <div className="project-compact-copy">
              <h3>{item.name}</h3>
              <p>{item.oneliner}</p>
              <span>{item.spec}</span>
            </div>
            {item.links?.length > 0 && <ExtLinks links={item.links} />}
          </article>
        ))}
      </div>
    </details>
  );
}

export function PersonalProjectsSection({ data }) {
  const featured = getFeaturedSoftware(data);
  const compact = getCompactSoftware(data);
  return (
    <section id="personal-projects" className="section">
      <div className="container">
        <SectionHead index="02" label="Personal projects" title="Released &" em="installable."
          sub="Five flagship systems with measured results, followed by a compact archive of earlier and supporting work." />
        <div className="sw-stack">
          {featured.map((s, i) => <SoftwareCard key={s.id} item={s} adapters={data.adapters} index={i} />)}
        </div>
        <CompactProjects items={compact} />
      </div>
    </section>
  );
}

/* ──────────────── 03 / EXPERIENCE ──────────────── */
export function XpRow({ e }) {
  return (
    <div className="xp-row">
      <div className="xp-date">{e.date}</div>
      <div className="xp-main">
        <h3>{e.title}</h3>
        <div className="xp-org">{e.org} · {e.location}</div>
        <p className="xp-sum">{e.summary}</p>
        {e.bullets.length > 0 && (
          <ul className="xp-bullets">
            {e.bullets.map((b, i) => <li key={i}>{b}</li>)}
          </ul>
        )}
        {e.links?.length > 0 && (
          <div className="xp-links">
            <ExtLinks links={e.links} />
          </div>
        )}
      </div>
    </div>
  );
}

/* the two non-research university jobs, kept to one quiet line each */
export function EarlierRoles({ data }) {
  return (
    <div className="xp-earlier">
      <div className="bg-label">Also held, Villanova</div>
      {data.earlierRoles.map((r, i) => (
        <div key={i} className="xp-earlier-row">
          <span className="xp-earlier-title">{r.title}</span>
          <span className="xp-earlier-note">{r.note}</span>
          <span className="xp-earlier-date">{r.date}</span>
        </div>
      ))}
    </div>
  );
}

export function ExperienceSection({ data, index = "03", sub }) {
  return (
    <section id="experience" className="section">
      <div className="container">
        <SectionHead index={index} label="Experience" title="Lab, field &" em="industry." sub={sub} />
        <div className="xp-list">
          {data.experience.map(e => <XpRow key={e.id} e={e} />)}
        </div>
        <EarlierRoles data={data} />
      </div>
    </section>
  );
}

/* ──────────────── 04 / SCHOOL ──────────────── */
export function SchoolSection({ data, index = "04", children }) {
  return (
    <section id="school" className="section">
      <div className="container">
        <SectionHead index={index} label="School" title="Four schools," em="three countries." />
        <div className="edu-grid">
          {data.education.map(e => (
            <div key={e.id} id={e.id} className="edu-card">
              <span className={"status " + e.status}>{e.status}</span>
              <div className="edu-degree">{e.degree}</div>
              <div className="edu-school">{e.school}</div>
              <div className="edu-note">{e.note}</div>
              <div className="edu-date">
                {e.date}
                {e.links?.map(l => (
                  <a key={l.href} className="edu-link" href={l.href} target="_blank" rel="noopener">
                    {l.label} <Icon name="external" size={9} />
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="bg-cols">
          <div className="bg-col">
            <div className="bg-label">Honors & fellowships</div>
            {data.honors.map((h, i) => h.href ? (
              <a key={i} className="bg-row link" href={h.href} target="_blank" rel="noopener">
                <span className="bg-title">{h.title} <Icon name="external" size={10} /></span>
                <span className="bg-meta">{h.org} · {h.date}</span>
              </a>
            ) : (
              <div key={i} className="bg-row">
                <span className="bg-title">{h.title}</span>
                <span className="bg-meta">{h.org} · {h.date}</span>
              </div>
            ))}
            <div className="bg-label bg-label-follow">Leadership</div>
            {data.leadership.map((h, i) => h.href ? (
              <a key={i} className="bg-row link" href={h.href} target="_blank" rel="noopener">
                <span className="bg-title">{h.title} <Icon name="external" size={10} /></span>
                <span className="bg-meta">{h.org} · {h.date}</span>
              </a>
            ) : (
              <div key={i} className="bg-row">
                <span className="bg-title">{h.title}</span>
                <span className="bg-meta">{h.org} · {h.date}</span>
              </div>
            ))}
          </div>
          <div className="bg-col">
            {/* the certificate wall, folded behind one expander:
                native <details> so the no-JS prerender still opens it */}
            <details id="documents-fold" className="docs-fold">
              <summary className="bg-label docs-fold-toggle">
                Documents and certificates ({data.documents.length})
                <span className="sum-mark" aria-hidden="true">+</span>
              </summary>
              {data.documents.map((d, i) => (
                <div key={i} className="bg-row doc-row">
                  <a className="bg-title" href={d.href} target="_blank" rel="noopener">
                    {d.title} <Icon name="external" size={10} />
                  </a>
                  <span className="bg-meta">
                    <a className="doc-kind" href={d.href} target="_blank" rel="noopener">PDF</a>
                    {d.drive && <> · <a className="doc-kind" href={d.drive} target="_blank" rel="noopener">Drive</a></>}
                  </span>
                </div>
              ))}
            </details>
          </div>
        </div>

        <div className="skills">
          <div className="bg-label">Stack</div>
          <div className="skills-grid">
            {Object.entries(data.skills).map(([group, items]) => (
              <div key={group} className="skill-group">
                <h4>{group}</h4>
                <div className="chip-row">
                  {items.map(s => <span key={s} className="chip">{s}</span>)}
                </div>
              </div>
            ))}
          </div>
        </div>
        {children}
      </div>
    </section>
  );
}

/* ──────────────── 05 / SCHOOL PROJECTS ──────────────── */
export function SchoolProjectsSection({ data, index = "05", footer = null }) {
  const [capstone, ...earlier] = data.archive;
  const { gaussianFeels, eod } = data.schoolHighlights;
  return (
    <section id="school-projects" className="section">
      <div className="container">
        <SectionHead index={index} label="School projects" title="Built at" em="university."
          sub="The SNU thesis cross-reference, two undergraduate flagships, and the earlier hands-on builds." />
        <a className="school-crossref" href={gaussianFeels.href}>
          <span className="school-crossref-kicker">SNU · Graduate research</span>
          <span className="school-crossref-title">{gaussianFeels.title}</span>
          <span className="school-crossref-note">{gaussianFeels.note}</span>
          <span className="school-crossref-link">{gaussianFeels.linkLabel} →</span>
          <span className="school-crossref-date">{gaussianFeels.date}</span>
        </a>
        <div className="sheet-stack">
          <article className="sheet flagship">
            <header className="sheet-head">
              <div>
                <h3 className="sheet-title">{capstone.title}</h3>
                <p className="sheet-subtitle">{capstone.note}</p>
              </div>
              <div className="sheet-meta">
                <span className="pill">Capstone · 1st place</span>
                <span className="sheet-date">{capstone.date}</span>
              </div>
            </header>
            <footer className="sheet-foot">
              <ExtLinks links={data.capstoneLinks} />
            </footer>
          </article>
          <article className="sheet flagship" id="eod-robot">
            <header className="sheet-head">
              <div>
                <h3 className="sheet-title">{eod.title}</h3>
                <p className="sheet-subtitle">{eod.role}</p>
              </div>
              <div className="sheet-meta">
                <span className="pill">B.S. research flagship</span>
                <span className="sheet-date">{eod.date}</span>
              </div>
            </header>
            <p className="sheet-body">{eod.note}</p>
            <footer className="sheet-foot">
              <ExtLinks links={eod.links} />
            </footer>
          </article>
        </div>
        <div className="archive">
          <div className="bg-label">Earlier builds</div>
          <div className="archive-grid">
            {earlier.map((a, i) => (
              <div key={i} className="archive-row">
                <div className="archive-head">
                  {a.href
                    ? <a href={a.href} target="_blank" rel="noopener">{a.title} <Icon name="external" size={9} /></a>
                    : <span>{a.title}</span>}
                  <span className="archive-date">{a.date}</span>
                </div>
                <p>{a.note}</p>
              </div>
            ))}
          </div>
        </div>
        {footer}
      </div>
    </section>
  );
}

/* ── Gallery (photo strip) ── */
function toWebp(src) {
  return src.replace(/\.(jpe?g|png)$/i, ".webp");
}

export function GallerySection({ data }) {
  return (
    <section id="gallery" className="section fieldlog-sec">
      <div className="container">
        <div className="bg-label">Gallery · hardware along the way</div>
      </div>
      <div className="fieldlog" tabIndex="0" aria-label="Photo log, scrolls horizontally">
        {data.gallery.map((g, i) => (
          <figure key={i} className="log-item">
            <picture>
              <source srcSet={toWebp(g.src)} type="image/webp" />
              <img src={g.src} alt={g.caption} width={g.w} height={g.h} loading="lazy" decoding="async" />
            </picture>
            <figcaption>{g.caption}</figcaption>
          </figure>
        ))}
        {data.galleryVideos.map((v, i) => (
          <figure key={"v" + i} className="log-item">
            <video src={v.src} poster={v.poster} muted loop playsInline preload="none" controls aria-label={v.caption} />
            <figcaption>▶ {v.caption}</figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

/* ──────────────── 06 / CONTACT ──────────────── */
function CopyChip({ text, label }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }).catch(() => {});
  };
  return (
    <button
      className={"contact-copy" + (copied ? " done" : "")}
      onClick={copy}
      aria-label={copied ? `${label} copied to clipboard` : `Copy ${label} to clipboard`}
    >
      {copied ? "Copied" : "Copy"}
      <span className="gv-live" aria-live="polite">{copied ? "Copied" : ""}</span>
    </button>
  );
}

export function ContactSection({ data, index = "06", children }) {
  const c = data.profile.contact;
  return (
    <section id="contact" className="section">
      <div className="container">
        <SectionHead index={index} label="Contact" title="Write" em="first." />
        <div className="contact-grid">
          <div className="contact-main">
            <span className="contact-email-row">
              <a className="contact-email" href={`mailto:${c.email}`}>{c.email}</a>
              <CopyChip text={c.email} label="email address" />
            </span>
            <p className="contact-loc">{c.location}</p>
            <div className="contact-open">
              <div className="bg-label">Open to</div>
              {data.openTo.map((o, i) => (
                <div key={i} className="open-item"><span className="open-dash" aria-hidden="true" />{o}</div>
              ))}
            </div>
          </div>
          <div className="contact-links">
            {[
              { label: "GitHub", val: "github.com/Archerkattri", href: c.github, icon: "github" },
              { label: "LinkedIn", val: "linkedin.com/in/krishi-attri15", href: c.linkedin, icon: "linkedin" },
              { label: "ORCID", val: "0009-0005-4695-6467", href: c.orcid, icon: "orcid" },
              { label: "CV", val: "Krishi_Attri_CV.pdf", href: c.cv, icon: "file" },
              { label: "Resume", val: "Krishi_Attri_Resume.pdf", href: c.resume, icon: "file" },
              { label: "This site", val: "source on GitHub", href: c.siteSource, icon: "github" },
            ].map(l => (
              <a key={l.label} href={l.href} target="_blank" rel="noopener">
                <span className="cl-label">{l.label}</span>
                <span className="cl-val">{l.val}</span>
                <Icon name={l.icon} size={14} />
              </a>
            ))}
          </div>
        </div>
        {children}
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <span>© {new Date().getFullYear()} Krishi Attri</span>
      </div>
    </footer>
  );
}
