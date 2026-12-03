"use client";

import { useLocale, useTranslations } from "next-intl";
import { EnrolLink } from "@/components/class/EnrolLink";
import { Dialog, DialogPortal, DialogOverlay, DialogClose } from "@/components/ui/dialog";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { BookOpen, Clock, GraduationCap, Tag, X } from "lucide-react";
import { LocalDate } from "@/components/LocalDate";
import { ShareClassButton } from "@/components/class/ShareClassButton";
import { classImagePath } from "@/lib/classArt";
import { formatDuration } from "@/lib/schedule";
import type { PublicClass } from "@/lib/publicClasses";
import { Price } from "@/components/money/ViewerCurrency";

interface Props {
  cls: PublicClass | null;
  isSignedIn: boolean;
  onClose: () => void;
}

/**
 * The picked class, opened over a blurred page: everything the card could not
 * fit, and the button to enrol.
 *
 * It is composed from the dialog parts rather than from DialogContent so the
 * page behind it can be blurred much harder than a normal dialog blurs it.
 */
export function FeaturedClassModal({ cls, isSignedIn, onClose }: Props) {
  const t = useTranslations("featured");
  const tb = useTranslations("browse");
  const tc = useTranslations("common");
  const locale = useLocale();

  const image = cls ? classImagePath(cls.id, cls.imageUpdatedAt) : null;
  const bookHref = isSignedIn ? "/dashboard/student/classes" : "/auth/login";

  return (
    <Dialog open={Boolean(cls)} onOpenChange={(open) => !open && onClose()}>
      {cls && (
        <DialogPortal>
          <DialogOverlay className="bg-[#241e1a]/40 supports-backdrop-filter:backdrop-blur-md" />
          <DialogPrimitive.Popup className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-lg max-h-[88vh] overflow-y-auto -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-card shadow-2xl ring-1 ring-[#7a2e3f]/30 outline-none duration-150 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95">
            <div className="relative">
              {image ? (
                /* eslint-disable-next-line @next/next/no-img-element -- served from our own API route, already sized 1200x630 */
                <img src={image} alt={cls.title} width={1200} height={630} className="w-full aspect-[1200/630] object-cover rounded-t-2xl" />
              ) : (
                <div className="h-1.5 bg-gradient-to-r from-[#7a2e3f] to-[#a8863a] rounded-t-2xl" />
              )}
              <DialogClose
                aria-label={tc("close")}
                className="absolute top-3 end-3 rounded-full bg-card/90 p-1.5 text-[#241e1a] hover:bg-card transition-colors"
              >
                <X className="h-4 w-4" />
              </DialogClose>
            </div>

            <div className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-medium px-2.5 py-1 rounded-full border bg-[#7a2e3f]/10 text-[#7a2e3f] border-[#7a2e3f]/30">
                    {cls.subject}
                  </span>
                  <DialogPrimitive.Title className="text-xl font-bold text-[#241e1a] mt-3">
                    {cls.title}
                  </DialogPrimitive.Title>
                </div>
                <ShareClassButton classId={cls.id} title={cls.title} className="mt-1" />
              </div>

              {cls.description && (
                <p className="text-sm text-[#574e45] leading-relaxed whitespace-pre-line">{cls.description}</p>
              )}

              <div className="space-y-2 text-sm text-[#574e45] border-t border-[#ded7c7] pt-4">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#a8863a] shrink-0" />
                  <LocalDate iso={cls.startTime} locale={locale} />
                </div>
                <div className="flex items-center gap-2">
                  <Tag className="h-4 w-4 text-[#a8863a] shrink-0" />
                  <span>{tb("duration", { d: formatDuration(cls.startTime, cls.endTime, tb("minute"), tb("hour")) })}</span>
                </div>
                <div className="flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 text-[#a8863a] shrink-0" />
                  <span>{t("taught_by", { teacher: cls.teacherName })}</span>
                </div>
                {cls.totalSessions > 0 && (
                  <div className="flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-[#a8863a] shrink-0" />
                    <span>{t("sessions", { n: cls.totalSessions })} · {t("assignments", { n: cls.curriculumCount })}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 pt-4 border-t border-[#ded7c7]">
                {cls.price !== null ? (
                  <span className={cls.price === 0 ? "font-bold text-green-600 text-lg" : "font-bold text-[#7a2e3f] text-lg"}>
                    {cls.price === 0 ? tb("free_label") : <Price pounds={cls.price} />}
                  </span>
                ) : (
                  <span />
                )}
                <EnrolLink
                  href={bookHref}
                  isFull={cls.isFull}
                  label={t("enrol")}
                  fullLabel={tb("class_full")}
                  className="text-sm font-semibold px-5 py-2 rounded-full"
                  activeClassName="bg-[#241e1a] text-white hover:bg-[#3a3029]"
                />
              </div>
            </div>
          </DialogPrimitive.Popup>
        </DialogPortal>
      )}
    </Dialog>
  );
}
