"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { usePathname } from "next/navigation";
import { auth, db } from "@/lib/firebase";

type BubblePosition = { top: number; right: number };
const START = Date.parse("2026-12-20T00:00:00+08:00");
const END = Date.parse("2027-01-06T00:00:00+08:00");
const DISMISS_KEY = "naya-winter-secret-bubble-dismissed-2026";

// Keep the surprise at the right edge without covering central booking controls.
const SAFE_POSITIONS: BubblePosition[] = [
  { top: 24, right: 12 },
  { top: 38, right: 32 },
  { top: 53, right: 12 },
  { top: 66, right: 32 },
];

export default function WinterMissionBubble() {
  const pathname = usePathname();
  const [isAdmin, setIsAdmin] = useState(false);
  const [visible, setVisible] = useState(false);
  const [position, setPosition] = useState<BubblePosition>(SAFE_POSITIONS[1]);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [preview, setPreview] = useState(false);

  // A single bubble lives in the shared layout. Check admin status only to offer prelaunch preview.
  useEffect(() => {
    let cancelled = false;
    const unsubscribe = onAuthStateChanged(auth, async user => {
      setIsAdmin(false);
      if (!user) return;
      try {
        const profile = await getDoc(doc(db, "users", user.uid));
        if (!cancelled) setIsAdmin(profile.data()?.role === "admin");
      } catch {
        if (!cancelled) setIsAdmin(false);
      }
    });
    return () => { cancelled = true; unsubscribe(); };
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(media.matches);
    const onPreferenceChange = (event: MediaQueryListEvent) => setReducedMotion(event.matches);
    media.addEventListener("change", onPreferenceChange);
    return () => media.removeEventListener("change", onPreferenceChange);
  }, []);

  useEffect(() => {
    // Hide within the event and sign-in flows so a floating button never covers their controls.
    const excluded = pathname === "/winter-mission" || pathname.startsWith("/winter-mission/") ||
      pathname.startsWith("/winter-mission-preview") ||
      pathname === "/login" || pathname === "/register" || pathname.startsWith("/admin");
    if (excluded) { setVisible(false); setPreview(false); return; }

    let deadlineTimer: ReturnType<typeof setTimeout> | undefined;
    const updateVisibility = () => {
      const now = Date.now();
      const active = now >= START && now < END;
      const adminPreview = isAdmin && now < START;
      setPreview(adminPreview);
      let dismissed = false;
      try { dismissed = sessionStorage.getItem(DISMISS_KEY) === "yes"; } catch { /* storage denied */ }
      setVisible(!dismissed && (active || adminPreview));
      // Existing open tabs automatically activate at midnight without a refresh.
      const upcoming = now < START ? START : now < END ? END : null;
      if (upcoming !== null) deadlineTimer = setTimeout(updateVisibility, Math.max(10, upcoming - now + 20));
    };
    updateVisibility();
    return () => { if (deadlineTimer) clearTimeout(deadlineTimer); };
  }, [pathname, isAdmin]);

  useEffect(() => {
    if (!visible || paused || reducedMotion) return;
    const timer = window.setInterval(() => {
      setPosition(prev => {
        const choices = SAFE_POSITIONS.filter(p => p.top !== prev.top);
        return choices[Math.floor(Math.random() * choices.length)];
      });
    }, 3000);
    return () => window.clearInterval(timer);
  }, [visible, paused, reducedMotion]);

  if (!visible) return null;

  function dismiss() {
    setVisible(false);
    try { sessionStorage.setItem(DISMISS_KEY, "yes"); } catch { /* In-app browsers may block storage. */ }
  }

  return (
    <aside
      aria-label="冬日秘密任務彩蛋"
      className="pointer-events-none fixed z-[45]"
      style={{
        top: `${position.top}vh`,
        right: `${position.right}px`,
        transition: reducedMotion ? "none" : "top 2.2s ease-in-out, right 2.2s ease-in-out",
      }}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div className="pointer-events-auto relative flex flex-col items-center">
        <button
          type="button"
          aria-label="本次先收起冬日彩蛋"
          onClick={dismiss}
          className="absolute -right-1 -top-3 z-10 flex h-7 w-7 items-center justify-center rounded-full border border-rose-200 bg-white text-sm font-bold text-slate-600 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
        >
          ×
        </button>
        <Link
          href="/winter-mission"
          aria-label="發現冬日秘密任務彩蛋，點擊進入"
          className="flex h-[72px] w-[72px] flex-col items-center justify-center rounded-full border border-white/80 bg-gradient-to-br from-sky-100/95 via-white/95 to-rose-200/95 text-rose-800 shadow-[0_4px_22px_rgba(190,95,144,0.26)] ring-2 ring-rose-100/60 backdrop-blur-sm transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rose-600 active:scale-95"
        >
          <span aria-hidden="true" className="text-[29px] leading-none">🦋</span>
          <span className="mt-1 text-[10px] font-bold tracking-wide">冬日彩蛋</span>
        </Link>
        {preview && <span className="mt-1 rounded-full bg-white/90 px-2 py-0.5 text-[10px] text-rose-700 shadow-sm">管理員預覽</span>}
      </div>
    </aside>
  );
}
