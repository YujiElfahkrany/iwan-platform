import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { SessionProvider } from "@/components/session-provider";
import { Toaster } from "@/components/ui/sonner";
import { Suspense } from "react";
import { NavigationProgress } from "@/components/layout/NavigationProgress";
import { ViewerCurrencyProvider } from "@/components/money/ViewerCurrency";

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  if (!(routing.locales as readonly string[]).includes(locale)) notFound();

  const messages = await getMessages();
  const dir = locale === "ar" ? "rtl" : "ltr";

  return (
    <NextIntlClientProvider messages={messages}>
      <SessionProvider>
        {/* It reads the address's ?query, which needs its own boundary so the
            pages around it can still be prepared ahead of time. */}
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        <ViewerCurrencyProvider>{children}</ViewerCurrencyProvider>
        <Toaster richColors position={dir === "rtl" ? "top-left" : "top-right"} />
      </SessionProvider>
    </NextIntlClientProvider>
  );
}
