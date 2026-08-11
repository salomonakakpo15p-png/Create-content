import type { Metadata } from "next";
import { Geist, Geist_Mono, Inter } from "next/font/google";
import { cookies } from "next/headers";
import { Toaster } from "sonner";
import "./globals.css";
import { cn } from "@/lib/utils";
import { I18nProvider } from "@/i18n/provider";
import { DomGuard } from "@/components/dom-guard";

const inter = Inter({subsets:['latin'],variable:'--font-sans'});

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "TakaContent AI",
  description: "AI-powered content automation for brands",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const savedLocale = cookieStore.get("locale")?.value;
  const initialLocale =
    savedLocale === "fr" || savedLocale === "en" ? savedLocale : "en";

  return (
    <html
      lang={initialLocale}
      suppressHydrationWarning
      className={cn("h-full", "antialiased", geistSans.variable, geistMono.variable, "font-sans", inter.variable)}
    >
      <body className="min-h-full flex flex-col">
        <DomGuard />
        <I18nProvider initialLocale={initialLocale}>
          {children}
        </I18nProvider>
        <Toaster
          position="bottom-right"
          richColors
          closeButton
          toastOptions={{
            duration: 3000,
            style: {
              zIndex: 99999,
            },
          }}
        />
      </body>
    </html>
  );
}