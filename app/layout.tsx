import type { Metadata } from "next";
import { Amiri, Reem_Kufi, Spectral } from "next/font/google";
import { getLocale } from "next-intl/server";
import "./globals.css";

// Headings and buttons.
const reemKufi = Reem_Kufi({
  subsets: ["arabic", "latin"],
  variable: "--font-reem-kufi",
  display: "swap",
});

// Body text in Latin and Cyrillic.
const spectral = Spectral({
  subsets: ["latin", "cyrillic"],
  weight: ["300", "400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-spectral",
  display: "swap",
});

// Body text in Arabic: Spectral has no Arabic letters, so the browser falls through to this.
const amiri = Amiri({
  subsets: ["arabic"],
  weight: ["400", "700"],
  variable: "--font-amiri",
  display: "swap",
});

export const metadata: Metadata = {
  // Link previews need absolute URLs. Without this, a shared class page would
  // advertise a relative image path that no chat app can fetch.
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: "أكاديمية إيوان | تعلّم على يد أفضل المعلمين",
  description: "احجز جلسات فردية أو انضم إلى فصول جماعية مع معلمين مؤهلين.",
  icons: { icon: "/logo.png" },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const dir = locale === "ar" ? "rtl" : "ltr";
  return (
    <html lang={locale} dir={dir} className={`${reemKufi.variable} ${spectral.variable} ${amiri.variable} h-full`} suppressHydrationWarning>
      <body className="min-h-full flex flex-col font-sans antialiased text-foreground">
        {children}
      </body>
    </html>
  );
}
