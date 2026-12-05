import { getTranslations } from "next-intl/server";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/landing/Footer";
import { ButtonLink } from "@/components/ui/button-link";
import { auth } from "@/lib/auth";

const NEEDS = ["public_need_1", "public_need_2", "public_need_3", "public_need_4"] as const;
const STEPS = ["public_how_1", "public_how_2", "public_how_3"] as const;

/** The public financial aid page: who it is for, what to prepare, and the way
 *  to the application form in the student dashboard. */
export default async function FinancialAidPage() {
  const [session, t] = await Promise.all([auth(), getTranslations("financial_aid")]);
  const isStudent = session?.user?.role === "student";

  return (
    <div className="flex flex-col min-h-screen">
      <Navbar />
      <main className="flex-1">
        <div className="mx-auto w-[90%] bg-[#f5f1e8]/90 shadow-[0_0_60px_rgba(0,0,0,0.18)] min-h-screen">
          <div className="bg-[#241e1a]/95 text-white py-12 text-center px-4">
            <div className="h-0.5 bg-gradient-to-r from-transparent via-[#7a2e3f] to-transparent mb-8" />
            <h1 className="text-3xl font-bold mb-2">{t("public_title")}</h1>
            <p className="text-white/70 text-sm max-w-2xl mx-auto">{t("public_intro")}</p>
            <div className="h-0.5 bg-gradient-to-r from-transparent via-[#7a2e3f] to-transparent mt-8" />
          </div>
          <div className="container mx-auto max-w-3xl space-y-10 px-4 py-12">
            <section className="space-y-3">
              <h2 className="font-heading text-2xl text-ink">{t("public_needs_title")}</h2>
              <ul className="list-disc space-y-1 ps-6 text-ink-soft">
                {NEEDS.map((key) => <li key={key}>{t(key)}</li>)}
              </ul>
            </section>
            <section className="space-y-3">
              <h2 className="font-heading text-2xl text-ink">{t("public_how_title")}</h2>
              <ol className="list-decimal space-y-1 ps-6 text-ink-soft">
                {STEPS.map((key) => <li key={key}>{t(key)}</li>)}
              </ol>
            </section>
            <ButtonLink href={isStudent ? "/dashboard/student/financial-aid" : "/auth/login?role=student"} size="lg">
              {isStudent ? t("cta_apply") : t("cta_login")}
            </ButtonLink>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
