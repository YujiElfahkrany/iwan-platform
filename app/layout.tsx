import type { Metadata } from "next";
import { Marhey } from "next/font/google";
import { getLocale } from "next-intl/server";
import "./globals.css";

const marhey = Marhey({
  subsets: ["arabic", "latin"],
  variable: "--font-marhey",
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
    <html lang={locale} dir={dir} className={`${marhey.variable} h-full`} suppressHydrationWarning>
      <body className="min-h-full flex flex-col font-[family-name:var(--font-marhey)] antialiased text-foreground">
        {children}
      </body>
    </html>
  );
}
