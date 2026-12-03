// ════════════════════════════════════════════════════════════
// The Map — 2D page-grid engine.
// Each room is a full-viewport page with native vertical scroll.
// Movement is by edge buttons / arrow keys / mini-map / swipe —
// a full-viewport slide in the pressed direction. No free pan,
// no scroll-hijacking; wheel only ever scrolls inside the room.
//
// Keyboard contract (documented in PORTFOLIO_MAINTENANCE.md):
//   ← / →            always move across the grid (rooms only
//                    scroll vertically, so horizontal arrows are free)
//   ↑ / ↓            scroll the room; AT the top/bottom edge a fresh
//                    press (not key-repeat) steps to the neighbor room
//   H / Esc          return to HOME
// ════════════════════════════════════════════════════════════
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ROOMS, ROOM_MAP, DIRS, neighborOf, roomFromHash, sectionFromHash } from "./grid";
import { RoomContent, GridMap, ScrollBeam, SectionRail } from "./RoomViews";
import { useReveals, useSpotlight } from "../motion/reveal";
import { Palette } from "../motion/Palette";

const SLIDE_MS = 520;       // cardinal slide
const SLIDE_DIAG_MS = 640;  // mini-map diagonal jump (single oblique slide)

const BASE_TITLE = "Krishi Attri · Robotics & AI Researcher";
const roomTitle = r => r.name.charAt(0) + r.name.slice(1).toLowerCase();

function scrollToSection(id, reduced) {
  if (!id) return;
  const el = document.getElementById(id);
  if (!el) return;
  let p = el;
  while (p) {
    if (p instanceof HTMLDetailsElement) p.open = true;
    p = p.parentElement;
  }
  el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
}

export default function GridSite({ reduced }) {
  const [room, setRoom] = useState("home");
  const [trans, setTrans] = useState(null); // { to, dx, dy, dur }
  const [edgeHint, setEdgeHint] = useState(null); // { dir, name }
  // cold-open flag: scopes the home landing settle (grid.css gvRise) to the
  // first paint; dropped after the stagger finishes so later returns home
  // (which re-key the room wrapper) never replay it
  const [palette, setPalette] = useState(false);
  /* shortcut glyph follows the platform (GridSite is client-only, so
     navigator is always available here) */
  const isMac = useMemo(
    () => /mac/i.test(navigator.userAgentData?.platform || navigator.platform || ""),
    []
  );
  const [boot, setBoot] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setBoot(false), 1100);
    return () => clearTimeout(t);
  }, []);
  const roomRef = useRef(room);
  roomRef.current = room;
  const transRef = useRef(null);
  transRef.current = trans;
  /* View-Transitions flight flag (separate ref: the line above re-syncs
     transRef from state on every render, so it can't hold VT state) */
  const vtRef = useRef(false);
  const pendingRef = useRef(null);
  const scrollerRef = useRef(null);
  const liveRef = useRef(null);
  const hintTimerRef = useRef(0);

  /* brief "press again to continue" cue when a held ↑/↓ parks at the
     scroll edge (the swallowed key-repeat presses; a fresh press at the
     edge navigates immediately, see the keyboard contract) */
  const showEdgeHint = useCallback((dir, name) => {
    window.clearTimeout(hintTimerRef.current);
    setEdgeHint({ dir, name });
    hintTimerRef.current = window.setTimeout(() => setEdgeHint(null), 1200);
  }, []);

  /* per-room document titles ("Research · Krishi Attri") */
  useEffect(() => {
    document.title = room === "home"
      ? BASE_TITLE
      : `${roomTitle(ROOM_MAP[room])} · Krishi Attri`;
  }, [room]);

  const announce = useCallback(id => {
    const r = ROOM_MAP[id];
    if (liveRef.current) liveRef.current.textContent = `${r.code} · ${r.name}`;
  }, []);

  const setHash = useCallback((id, push) => {
    const url = id === "home"
      ? location.pathname + location.search
      : `#${id}`;
    if (push) history.pushState(null, "", url);
    else history.replaceState(null, "", url);
  }, []);

  /* navigate — `push` adds a history entry (false for back/forward/deep-link) */
  const navigate = useCallback((to, { push = true, section = null } = {}) => {
    if (!ROOM_MAP[to]) return;
    if (to === roomRef.current) {
      if (section) requestAnimationFrame(() => scrollToSection(section, reduced));
      return;
    }
    if (transRef.current || vtRef.current) { pendingRef.current = { to, push, section }; return; }
    const a = ROOM_MAP[roomRef.current];
    const b = ROOM_MAP[to];
    if (section) pendingSectionRef.current = section;
    if (push) setHash(to, true);
    window.clearTimeout(hintTimerRef.current);
    setEdgeHint(null);
    announce(to);
    if (reduced) { setRoom(to); return; }
    const dx = Math.sign(b.col - a.col);
    const dy = Math.sign(b.row - a.row);
    /* View Transitions fast path: native directional slide (direction via
       --gv-vtx/--gv-vty on <html>, read by the vtIn/vtOut keyframes). The
       classic keyframe slide below stays as the fallback for unsupported
       browsers and for any throw; transRef guards both paths alike so a
       second move queues instead of colliding mid-flight. */
    if (typeof document.startViewTransition === "function") {
      try {
        const root = document.documentElement;
        root.style.setProperty("--gv-vtx", dx);
        root.style.setProperty("--gv-vty", dy);
        vtRef.current = true;
        const done = () => {
          vtRef.current = false;
          requestAnimationFrame(() => scrollerRef.current?.focus({ preventScroll: true }));
          const p = pendingRef.current;
          pendingRef.current = null;
          if (p && p.to !== to) navigate(p.to, { push: p.push, section: p.section });
        };
        document.startViewTransition(() => { setRoom(to); }).finished.then(done, done);
        return;
      } catch {
        vtRef.current = false;
      }
    }
    const dur = dx && dy ? SLIDE_DIAG_MS : SLIDE_MS;
    setTrans({ to, dx, dy, dur });
    window.setTimeout(() => {
      setRoom(to);
      setTrans(null);
      // give keyboard scrolling (↑/↓/PgDn/space) the new room
      requestAnimationFrame(() => scrollerRef.current?.focus({ preventScroll: true }));
      const p = pendingRef.current;
      pendingRef.current = null;
      if (p && p.to !== to) navigate(p.to, { push: p.push, section: p.section });
    }, dur + 40);
  }, [announce, reduced, setHash]);
  const navRef = useRef(navigate);
  navRef.current = navigate;

  /* section-level deep links (e.g. legacy #adapters → the E1
     constellation): scroll once the target room has landed */
  const pendingSectionRef = useRef(null);
  useEffect(() => {
    const sec = pendingSectionRef.current;
    if (!sec) return;
    pendingSectionRef.current = null;
    requestAnimationFrame(() => scrollToSection(sec, reduced));
  }, [room, reduced]);

  /* deep link: land on the hashed room — quick orient slide from home */
  useEffect(() => {
    const target = roomFromHash(location.hash);
    if (target && target !== "home") {
      pendingSectionRef.current = sectionFromHash(location.hash);
      if (reduced) { setRoom(target); announce(target); return; }
      const t = setTimeout(() => navRef.current(target, { push: false }), 380);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* hash routing: back/forward + manual edits */
  useEffect(() => {
    const onHash = () => {
      const id = roomFromHash(location.hash);
      if (id && id !== roomRef.current) {
        pendingSectionRef.current = sectionFromHash(location.hash);
        navRef.current(id, { push: false });
      }
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  /* keyboard */
  useEffect(() => {
    const key = e => {
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setPalette(o => !o);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target.matches?.("input, textarea, select")) return;
      const cur = ROOM_MAP[roomRef.current];
      if (e.key === "Escape" || e.key === "h" || e.key === "H") {
        e.preventDefault();
        navRef.current("home");
        return;
      }
      const go = d => {
        const n = neighborOf(cur, d);
        if (n) navRef.current(n.id);
      };
      /* at a scroll edge: a fresh press steps to the neighbor at once;
         swallowed key-repeats (a held key) flash the continue cue */
      const edge = d => {
        if (!e.repeat) { go(d); return; }
        const n = neighborOf(cur, d);
        if (n) showEdgeHint(d, n.name);
      };
      const sc = scrollerRef.current;
      switch (e.key) {
        case "ArrowLeft": e.preventDefault(); go("w"); break;
        case "ArrowRight": e.preventDefault(); go("e"); break;
        case "ArrowUp": {
          e.preventDefault();
          if (sc && sc.scrollTop <= 1) edge("n");
          else sc?.scrollBy({ top: -90 });
          break;
        }
        case "ArrowDown": {
          e.preventDefault();
          if (sc && sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 2) edge("s");
          else sc?.scrollBy({ top: 90 });
          break;
        }
        default: break;
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [showEdgeHint]);

  /* initial focus so PgUp/PgDn/space scroll the room immediately */
  useEffect(() => {
    scrollerRef.current?.focus({ preventScroll: true });
  }, []);

  /* mobile: horizontal swipe = E/W move (vertical stays native scroll) */
  const touchRef = useRef(null);
  const onTouchStart = e => {
    const t = e.touches[0];
    touchRef.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = e => {
    const s = touchRef.current;
    touchRef.current = null;
    if (!s) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    if (Math.abs(dx) > 70 && Math.abs(dx) > 1.6 * Math.abs(dy)) {
      const n = neighborOf(ROOM_MAP[roomRef.current], dx < 0 ? "e" : "w");
      if (n) navRef.current(n.id);
    }
  };

  const cur = ROOM_MAP[room];
  const animStyle = trans
    ? { "--gv-dx": trans.dx, "--gv-dy": trans.dy, "--gv-dur": `${trans.dur}ms` }
    : undefined;

  return (
    <div className={"gridview" + (boot ? " gv-boot" : "")} data-room={room} data-moving={trans ? "" : undefined}>
      <div className="gv-stage" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <div
          key={room}
          className={"gv-roomwrap" + (trans ? " gv-out" : "")}
          style={animStyle}
          aria-hidden={trans ? true : undefined}
        >
          <RoomShell id={room} navigate={navigate} scrollerRef={trans ? undefined : scrollerRef} />
        </div>
        {trans && (
          <div key={trans.to} className="gv-roomwrap gv-in" style={animStyle}>
            <RoomShell id={trans.to} navigate={navigate} />
          </div>
        )}
      </div>

      {/* ── HUD: fixed instruments over the sliding pages ──
          Edge buttons are bare arrows; hover / keyboard focus slides the
          destination name out. Touch: N/S keep their labels (room at the
          edges), E/W stay chevron-only thumb tabs (see grid.css). */}
      <nav className="gv-edges" aria-label="Map navigation, neighboring pages">
        {Object.keys(DIRS).map(d => {
          const n = neighborOf(cur, d);
          if (!n) return null;
          return (
            <button
              key={d}
              className={`gv-edge gv-edge-${d}`}
              onClick={() => navigate(n.id)}
              aria-label={`Go ${DIRS[d].word}: ${n.name}`}
            >
              <span className="gv-edge-arrow" aria-hidden="true">{DIRS[d].arrow}</span>
              <span className="gv-edge-label" aria-hidden="true">{n.name}</span>
            </button>
          );
        })}
      </nav>

      <SectionRail key={room} roomId={room} scrollerRef={scrollerRef} />

      {/* Identity anchor: on HOME the hero name is the only name on screen
          (no corner brand). In every other room the top-left control is the
          name itself acting as the home link, so each page stays signed and
          one press returns to the hero. */}
      {room !== "home" && (
        <button
          className="gv-homebtn"
          onClick={() => navigate("home")}
          aria-label="Krishi Attri, return home (H)"
          title="Home (H)"
        >
          <span aria-hidden="true">⌖</span> KRISHI ATTRI
        </button>
      )}

      <div className="gv-corner-map">
        <GridMap cur={room} navigate={navigate} />
      </div>

      {edgeHint && (
        <div className={`gv-edgehint gv-edgehint-${edgeHint.dir}`} aria-hidden="true">
          {DIRS[edgeHint.dir].arrow} again · {edgeHint.name}
        </div>
      )}

      {/* on home the hero name stands alone, so the caption skips the © name */}
      <div className="gv-caption" aria-hidden="true">
        {cur.code} · {cur.name}
        {room !== "home" && <> · © {new Date().getFullYear()} KRISHI ATTRI</>}
      </div>

      {!palette && (
        <>
          <button
            className="gv-palette-btn"
            onClick={() => setPalette(true)}
            aria-label={`Jump to room or card (${isMac ? "Command" : "Control"} K)`}
            title={`Jump to room or card (${isMac ? "⌘" : "Ctrl "}K)`}
          >
            {isMac ? "⌘K" : "Ctrl K"}
          </button>
          <button
            className="gv-search-fab"
            onClick={() => setPalette(true)}
            aria-label="Search rooms and cards"
            title="Search"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          </button>
        </>
      )}
      <Palette open={palette} onClose={() => setPalette(false)} navigate={navigate} />

      <span className="gv-live" role="status" aria-live="polite" ref={liveRef} />
    </div>
  );
}

/* ── one room = full-viewport page with native vertical scroll ── */
function RoomShell({ id, navigate, scrollerRef }) {
  const def = ROOM_MAP[id];
  useReveals(scrollerRef);
  useSpotlight(scrollerRef);
  return (
    <section className="gv-room" aria-label={`${def.code} · ${def.name}`}>
      <ScrollBeam scrollerRef={scrollerRef} />
      <div className="gv-scroll" ref={scrollerRef} tabIndex={-1}>
        <div className="gv-inner">
          <RoomContent id={id} navigate={navigate} />
          {id !== "home" && (
            <footer className="gv-foot">
              <span>{def.code} · {def.name}</span>
            </footer>
          )}
        </div>
      </div>
    </section>
  );
}
