import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookOpen, Clock, Tag, Users } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/landing/Footer";
import { Link } from "@/i18n/navigation";
import { LocalDate } from "@/components/LocalDate";
import { ShareClassButton } from "@/components/class/ShareClassButton";
import { auth } from "@/lib/auth";
import { classImagePath } from "@/lib/classArt";
import { EnrolLink } from "@/components/class/EnrolLink";
import { getPublicClass } from "@/lib/publicClasses";
import { formatDuration } from "@/lib/schedule";
import { Price } from "@/components/money/ViewerCurrency";

interface Props {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

/** Picture shown in a link preview for a class that has no artwork of its own. */
const FALLBACK_PREVIEW_IMAGE = "/banner-1.png";

/**
 * The tags WhatsApp, Telegram and the rest read when the link is pasted into a
 * chat. They are fetched by an anonymous crawler, so everything here is what a
 * signed-out visitor may see: no price and no enrolment numbers.
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  const [cls, t] = await Promise.all([getPublicClass(id, null), getTranslations({ locale, namespace: "browse" })]);
  if (!cls) return { title: t("class_not_found") };

  const image = classImagePath(cls.id, cls.imageUpdatedAt) ?? FALLBACK_PREVIEW_IMAGE;
  const description = cls.description?.trim() || t("taught_by", { teacher: cls.teacherName });

  return {
    title: cls.title,
    description,
    openGraph: {
      type: "website",
      title: cls.title,
      description,
      url: `/${locale}/classes/${cls.id}`,
      images: [{ url: image, width: 1200, height: 630, alt: cls.title }],
      locale,
    },
    twitter: {
      card: "summary_large_image",
      title: cls.title,
      description,
      images: [image],
    },
  };
}

export default async function ClassDetailPage({ params, searchParams }: Props) {
  const [{ locale, id }, { invite }] = await Promise.all([params, searchParams]);
  const inviteCode = typeof invite === "string" ? invite : null;
  const session = await auth();
  const [cls, t] = await Promise.all([getPublicClass(id, session?.user, inviteCode), getTranslations("browse")]);
  if (!cls) notFound();

  const isSignedIn = Boolean(session?.user);
  const image = classImagePath(cls.id, cls.imageUpdatedAt);
  // An invite carries on to the classes page, where the private class is then listed to enrol.
  const bookHref = !isSignedIn
    ? "/auth/login"
    : inviteCode
      ? `/dashboard/student/classes?invite=${encodeURIComponent(inviteCode)}`
      : "/dashboard/student/classes";

  return (
    <div className="flex flex-col min-h-screen">
      <Navbar />
      <main className="flex-1">
        <div className="mx-auto w-[90%] bg-[#f5f1e8]/90 shadow-[0_0_60px_rgba(0,0,0,0.18)] min-h-screen">
          <div className="container mx-auto px-4 py-10 max-w-3xl">
            <div className="bg-card rounded-2xl border border-[#cec6b2] shadow-sm overflow-hidden">
              {image ? (
                // eslint-disable-next-line @next/next/no-img-element -- served from our own API route, already sized 1200x630
                <img src={image} alt={cls.title} width={1200} height={630} className="w-full aspect-[1200/630] object-cover" />
              ) : (
                <div className="h-1.5 bg-gradient-to-r from-[#7a2e3f] to-[#a8863a]" />
              )}

              <div className="p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-medium px-2.5 py-1 rounded-full border bg-[#7a2e3f]/10 text-[#7a2e3f] border-[#7a2e3f]/30">
                      {cls.subject}
                    </span>
                    <h1 className="text-2xl font-bold text-[#241e1a] mt-3">{cls.title}</h1>
                  </div>
                  <ShareClassButton classId={cls.id} title={cls.title} className="mt-1" />
                </div>

                {cls.description && (
                  <p className="text-sm text-[#574e45] leading-relaxed whitespace-pre-line">{cls.description}</p>
                )}

                <div className="space-y-2 text-sm text-[#574e45] border-t border-[#ded7c7] pt-4">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-[#a8863a] shrink-0" />
                    <span><LocalDate iso={cls.startTime} locale={locale} /></span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Tag className="h-4 w-4 text-[#a8863a] shrink-0" />
                    <span>{t("duration", { d: formatDuration(cls.startTime, cls.endTime, t("minute"), t("hour")) })}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-[#a8863a] shrink-0" />
                    <span>
                      {isSignedIn
                        ? t("students_enrolled", { enrolled: cls.enrolledCount, max: cls.maxStudents, teacher: cls.teacherName })
                        : t("taught_by", { teacher: cls.teacherName })}
                    </span>
                  </div>
                  {cls.totalSessions > 0 && (
                    <div className="flex items-center gap-2">
                      <BookOpen className="h-4 w-4 text-[#a8863a] shrink-0" />
                      <span>{t("sessions_assignments", { sessions: cls.totalSessions, assignments: cls.curriculumCount })}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-4 border-t border-[#ded7c7]">
                  {cls.price !== null ? (
                    <span className={cls.price === 0 ? "font-bold text-green-600 text-lg" : "font-bold text-[#7a2e3f] text-lg"}>
                      {cls.price === 0 ? t("free_label") : <Price pounds={cls.price} />}
                    </span>
                  ) : (
                    <span />
                  )}
                  <EnrolLink
                    href={bookHref}
                    isFull={cls.isFull}
                    label={t("book_now")}
                    fullLabel={t("class_full")}
                    className="text-sm font-semibold px-5 py-2 rounded-full"
                    activeClassName="bg-[#241e1a] text-white hover:bg-[#3a3029]"
                  />
                </div>
              </div>
            </div>

            <div className="mt-6 text-center">
              <Link href="/classes" className="text-sm text-[#574e45] hover:text-[#7a2e3f]">
                {t("classes")}
              </Link>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
