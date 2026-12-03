"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { EnrolLink } from "@/components/class/EnrolLink";
import { BookOpen, ChevronLeft, ChevronRight, Clock, GraduationCap, RotateCcw } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { LocalDate } from "@/components/LocalDate";
import { ShareClassButton } from "@/components/class/ShareClassButton";
import { FeaturedClassModal } from "./FeaturedClassModal";
import { classImagePath } from "@/lib/classArt";
import { classIndexAt, middleCopyOf, rebasePosition, trackLength } from "@/lib/carousel";
import type { PublicClass } from "@/lib/publicClasses";
import { Price } from "@/components/money/ViewerCurrency";

/** How far a card's middle is from the middle of the track, in pixels. */
function middleGap(track: HTMLElement, card: HTMLElement): number {
  const trackBox = track.getBoundingClientRect();
  const cardBox = card.getBoundingClientRect();
  return cardBox.left + cardBox.width / 2 - (trackBox.left + trackBox.width / 2);
}

interface Props {
  classes: PublicClass[];
  /** Decides where the enrol button leads. Prices arrive already filtered. */
  isSignedIn: boolean;
}

/**
 * The featured-classes carousel on the home page.
 *
 * One class sits in the middle at full size; its neighbours are smaller and
 * dimmed and can be brought in by swiping, dragging, the arrows or the dots.
 * The middle card turns over on Details to show the course and the enrol
 * button; clicking its picture opens the class over a blurred page instead.
 */
export function FeaturedClassSlider({ classes, isSignedIn }: Props) {
  const t = useTranslations("featured");
  const tb = useTranslations("browse");
  const locale = useLocale();
  const trackRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  /** Position in the tripled track, not the index of a class. */
  const [active, setActive] = useState(() => middleCopyOf(0, classes.length));
  const [opened, setOpened] = useState<PublicClass | null>(null);
  const [flipped, setFlipped] = useState<string | null>(null);

  /** Every copy of every class, so the row can be scrolled through endlessly. */
  const positions = Array.from({ length: trackLength(classes.length) }, (_, position) => ({
    position,
    cls: classes[classIndexAt(position, classes.length)],
  }));

  /**
   * Puts one position in the middle of the track.
   *
   * Measured as the gap between the two middles and applied to the current
   * scroll offset, rather than computed from the card's left edge: that keeps
   * the same code correct in Arabic, where a track scrolls the other way, and
   * never nudges the page itself the way scrollIntoView can.
   */
  const scrollToPosition = useCallback((position: number, behavior: ScrollBehavior = "smooth") => {
    const track = trackRef.current;
    const card = cardRefs.current[position];
    if (!track || !card) return;
    track.scrollTo({ left: track.scrollLeft + middleGap(track, card), behavior });
  }, []);

  /**
   * Whichever card's middle is nearest the middle of the track is the active
   * one. Once that card is outside the middle copy, the view is moved to the
   * same class in the middle copy — instantly and with the same picture on
   * screen, so the row appears to have no end.
   */
  const syncActive = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    let nearest = 0;
    let best = Infinity;
    cardRefs.current.forEach((card, index) => {
      if (!card) return;
      const distance = Math.abs(middleGap(track, card));
      if (distance < best) {
        best = distance;
        nearest = index;
      }
    });
    setActive(nearest);

    const rebased = rebasePosition(nearest, classes.length);
    // Only once the card has settled in the middle, or the jump would fight the
    // scrolling still in progress.
    if (rebased !== null && best < 2) scrollToPosition(rebased, "instant");
  }, [classes.length, scrollToPosition]);

  useEffect(() => {
    // Start in the middle copy, so there is something to scroll to either way.
    scrollToPosition(middleCopyOf(0, classes.length), "instant");
    // The card widths change with the viewport, so the middle does too.
    window.addEventListener("resize", syncActive);
    return () => window.removeEventListener("resize", syncActive);
  }, [classes.length, scrollToPosition, syncActive]);

  /** Arrows move by one card and never run out, since the row wraps. */
  function step(direction: 1 | -1) {
    scrollToPosition(active + direction);
  }

  // Dragging with a mouse. Touch screens already scroll the track themselves,
  // so this only covers the pointer a desktop visitor has.
  const drag = useRef<{ startX: number; startScroll: number } | null>(null);

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === "touch") return;
    const track = trackRef.current;
    if (!track) return;
    drag.current = { startX: e.clientX, startScroll: track.scrollLeft };
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const track = trackRef.current;
    if (!drag.current || !track) return;
    track.scrollLeft = drag.current.startScroll - (e.clientX - drag.current.startX);
  }

  function endDrag() {
    if (!drag.current) return;
    drag.current = null;
    // Let the snap settle before deciding which card ended up in the middle.
    requestAnimationFrame(syncActive);
  }

  return (
    <section className="py-14">
      <div className="mx-auto max-w-[1220px] px-6">
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-[clamp(26px,3.5vw,40px)] leading-tight font-semibold">{t("title")}</h2>
            </div>
            <p className="text-sm text-[#574e45] mt-1">{t("subtitle")}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => step(-1)}
              aria-label={t("previous")}
              className="rounded-full border border-[#cec6b2] bg-card p-2 text-[#574e45] hover:text-[#7a2e3f] hover:border-[#7a2e3f]/40 transition-colors"
            >
              <ChevronLeft className="h-4 w-4 rtl:hidden" />
              <ChevronRight className="h-4 w-4 hidden rtl:block" />
            </button>
            <button
              type="button"
              onClick={() => step(1)}
              aria-label={t("next")}
              className="rounded-full border border-[#cec6b2] bg-card p-2 text-[#574e45] hover:text-[#7a2e3f] hover:border-[#7a2e3f]/40 transition-colors"
            >
              <ChevronRight className="h-4 w-4 rtl:hidden" />
              <ChevronLeft className="h-4 w-4 hidden rtl:block" />
            </button>
          </div>
        </div>
      </div>

      <div
        ref={trackRef}
        onScroll={syncActive}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
        // The side padding is half the track minus half a card, which is what
        // lets every card, first and last included, reach the middle.
        className="flex gap-6 overflow-x-auto snap-x snap-mandatory py-8 px-[calc(50%-39vw)] sm:px-[calc(50%-13rem)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden touch-pan-x cursor-grab active:cursor-grabbing"
      >
        {positions.map(({ position, cls }) => {
          // The portrait cut: these cards are taller than they are wide.
          const image = classImagePath(cls.id, cls.imageUpdatedAt, "tall");
          const isActive = position === active;
          // Only the card in the middle turns over: its copies elsewhere in the
          // track stay picture-side up.
          const isFlipped = flipped === cls.id && isActive;
          return (
            <div
              key={position}
              ref={(el) => {
                cardRefs.current[position] = el;
              }}
              className={`snap-center shrink-0 w-[78vw] sm:w-[26rem] aspect-3/4 perspective-distant transition-all duration-300 ${
                isActive ? "scale-100 opacity-100" : "scale-[0.86] opacity-50"
              }`}
            >
              <div
                className={`relative h-full w-full transition-transform duration-500 transform-3d ${
                  isFlipped ? "rotate-y-180" : ""
                }`}
              >
                {/* Front. Each face is also faded out while it is the hidden one,
                    switching halfway through the turn. Hiding by "facing away"
                    alone is not enough: a browser that mishandles the 3D turn
                    would leave the back lying on top of the picture. */}
                <div
                  className={`absolute inset-0 backface-hidden transition-opacity duration-0 delay-250 ${
                    isFlipped ? "opacity-0" : "opacity-100"
                  } rounded-2xl border bg-card overflow-hidden flex flex-col isolate ${
                    isActive ? "border-[#c9a961]/60 shadow-xl ring-2 ring-[#c9a961]/30" : "border-[#cec6b2] shadow-sm"
                  } ${isFlipped ? "pointer-events-none" : ""}`}
                  aria-hidden={isFlipped}
                >
                  {image ? (
                    <button
                      type="button"
                      // The picture is the way into the full view; a card off to
                      // the side comes to the middle first instead.
                      onClick={() => (isActive ? setOpened(cls) : scrollToPosition(position))}
                      aria-label={cls.title}
                      className="absolute inset-0 block"
                    >
                      {/* Loaded straight away, not lazily: older Chrome does not reliably
                          start a lazy picture inside a sideways-scrolling, 3D-turned card. */}
                      {/* eslint-disable-next-line @next/next/no-img-element -- served from our own API route, already sized 900x1200 */}
                      <img src={image} alt={cls.title} width={900} height={1200} draggable={false} className="h-full w-full object-cover" />
                    </button>
                  ) : (
                    <div className="absolute inset-0 bg-gradient-to-br from-[#241e1a] to-[#4a3d33]" />
                  )}

                  {/* The words lie on the picture itself, over a dark wash that
                      fades upward — readable without cutting the card in two. */}
                  <div className="relative mt-auto p-5 pt-16 flex flex-col text-white bg-gradient-to-t from-black/85 via-black/60 to-transparent pointer-events-none">
                    <div className="flex items-center justify-between mb-3 pointer-events-auto">
                      <span className="text-xs font-medium px-2.5 py-1 rounded-full border bg-[#c9a961]/25 text-[#e0c27a] border-[#c9a961]/50 backdrop-blur-sm">
                        {cls.subject}
                      </span>
                      <ShareClassButton classId={cls.id} title={cls.title} className="text-white/80 hover:text-white hover:bg-white/15" />
                    </div>
                    <h3 className="text-lg font-bold leading-snug mb-2 line-clamp-2 drop-shadow-sm">{cls.title}</h3>
                    <div className="flex items-center gap-2 text-xs text-white/80">
                      <Clock className="h-3.5 w-3.5 text-[#c9a961] shrink-0" />
                      <LocalDate iso={cls.startTime} locale={locale} />
                    </div>
                    <div className="flex items-center gap-2 text-xs text-white/80 mt-1.5">
                      <GraduationCap className="h-3.5 w-3.5 text-[#c9a961] shrink-0" />
                      {t("taught_by", { teacher: cls.teacherName })}
                    </div>
                    <button
                      type="button"
                      // A card off to the side comes to the middle first, so a
                      // half-hidden card is never the one that turns over.
                      onClick={() => (isActive ? setFlipped(cls.id) : scrollToPosition(position))}
                      className="mt-4 self-start pointer-events-auto text-sm font-semibold px-4 py-1.5 rounded-full bg-[#c9a961] text-[#241e1a] hover:bg-[#e0c27a] active:ring-2 active:ring-white/70 transition-colors"
                    >
                      {t("flip_hint")}
                    </button>
                  </div>
                </div>

                {/* Back */}
                <div
                  className={`absolute inset-0 backface-hidden rotate-y-180 transition-opacity duration-0 delay-250 ${
                    isFlipped ? "opacity-100" : "opacity-0"
                  } rounded-2xl border border-[#c9a961]/40 bg-[#241e1a] text-white shadow-xl overflow-hidden flex flex-col p-6 ${
                    isFlipped ? "" : "pointer-events-none"
                  }`}
                  aria-hidden={!isFlipped}
                >
                  <h3 className="text-lg font-bold leading-snug mb-2 line-clamp-2">{cls.title}</h3>
                  <p className="text-sm text-white/70 leading-relaxed line-clamp-6 flex-1">
                    {cls.description || t("taught_by", { teacher: cls.teacherName })}
                  </p>
                  <div className="space-y-1.5 text-xs text-white/70 border-t border-white/10 pt-3">
                    <div className="flex items-center gap-2">
                      <GraduationCap className="h-3.5 w-3.5 text-[#a8863a] shrink-0" />
                      <span>{t("taught_by", { teacher: cls.teacherName })}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="h-3.5 w-3.5 text-[#a8863a] shrink-0" />
                      <LocalDate iso={cls.startTime} locale={locale} />
                    </div>
                    {cls.totalSessions > 0 && (
                      <div className="flex items-center gap-2">
                        <BookOpen className="h-3.5 w-3.5 text-[#a8863a] shrink-0" />
                        <span>{t("sessions", { n: cls.totalSessions })} · {t("assignments", { n: cls.curriculumCount })}</span>
                      </div>
                    )}
                    {cls.price !== null && (
                      <div className={cls.price === 0 ? "font-bold text-green-400" : "font-bold text-[#c9a961]"}>
                        {cls.price === 0 ? tb("free_label") : <Price pounds={cls.price} />}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-4">
                    <EnrolLink
                      href={isSignedIn ? "/dashboard/student/classes" : "/auth/login"}
                      isFull={cls.isFull}
                      label={t("enrol")}
                      fullLabel={tb("class_full")}
                      className="flex-1 text-center text-sm font-semibold px-4 py-2 rounded-full"
                      activeClassName="bg-[#c9a961] text-[#241e1a] hover:bg-[#e0c27a]"
                    />
                    <button
                      type="button"
                      onClick={() => setFlipped(null)}
                      aria-label={t("back_hint")}
                      title={t("back_hint")}
                      className="rounded-full p-2 text-white/60 hover:text-white hover:bg-white/10 transition-colors"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Position dots, the active one drawn as a pill. */}
      <div className="flex items-center justify-center gap-2 mt-2">
        {classes.map((cls, index) => {
          const isActive = index === classIndexAt(active, classes.length);
          return (
            <button
              key={cls.id}
              type="button"
              onClick={() => scrollToPosition(middleCopyOf(index, classes.length))}
              aria-label={cls.title}
              aria-current={isActive}
              className={`h-2 rounded-full transition-all ${
                isActive ? "w-6 bg-[#7a2e3f]" : "w-2 bg-[#7a2e3f]/30 hover:bg-[#7a2e3f]/60"
              }`}
            />
          );
        })}
      </div>

      <div className="text-center mt-5">
        <Link href="/classes" className="text-sm font-medium text-[#7a2e3f] hover:underline">
          {t("view_all")}
        </Link>
      </div>

      <FeaturedClassModal cls={opened} isSignedIn={isSignedIn} onClose={() => setOpened(null)} />
    </section>
  );
}
