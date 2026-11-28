import { Link } from "@/i18n/navigation";
import Image from "next/image";

const LICENSE_LINK = "underline hover:text-burgundy";

export function Footer() {
  return (
    <footer className="border-t border-rule bg-ground-3 pt-11 pb-7">
      <div className="mx-auto max-w-[1220px] px-6">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <Link href="/" className="flex items-center gap-3">
            <Image src="/logo.png" alt="إيوان" width={46} height={46} className="shrink-0" unoptimized />
            <span className="font-heading text-[19px] font-semibold">أكاديمية إيوان</span>
          </Link>
          <div className="flex gap-6 text-[0.9rem] text-ink-soft">
            <Link href="/auth/login" className="transition-colors hover:text-burgundy">
              تسجيل الدخول
            </Link>
            <Link href="/auth/register" className="transition-colors hover:text-burgundy">
              إنشاء حساب
            </Link>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap justify-between gap-4 border-t border-rule pt-4 text-xs text-ink-faint">
          <span>© {new Date().getFullYear()} أكاديمية إيوان — جميع الحقوق محفوظة</span>
          {/* The licences of both photographs require the credit to be shown. */}
          <span dir="ltr">
            Photographs: al-Azhar © Francisco Anzola (
            <a href="https://creativecommons.org/licenses/by/2.0/" className={LICENSE_LINK} target="_blank" rel="noopener noreferrer">
              CC BY 2.0
            </a>
            ) · Ibn Tulun © Abdo tahoon (
            <a href="https://creativecommons.org/licenses/by-sa/4.0/" className={LICENSE_LINK} target="_blank" rel="noopener noreferrer">
              CC BY-SA 4.0
            </a>
            ), via Wikimedia Commons
          </span>
        </div>
      </div>
    </footer>
  );
}
