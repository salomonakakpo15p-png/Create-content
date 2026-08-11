"use client";

import { useI18n } from "@/i18n/provider";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  return (
    <div className="flex min-h-screen">
      <div className="hidden w-1/2 bg-gradient-to-br from-zinc-900 via-zinc-800 to-zinc-900 lg:flex lg:flex-col lg:justify-between p-12 text-white">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 backdrop-blur-sm font-bold text-lg">
              TC
            </div>
            <span className="text-xl font-semibold">TakaContent</span>
          </div>
        </div>

        <div className="space-y-8">
          <h1 className="text-4xl font-bold leading-tight tracking-tight">
            {t("auth.branding.tagline")}
          </h1>
          <p className="text-lg text-zinc-400 max-w-md leading-relaxed">
            {t("auth.branding.description")}
          </p>

          <div className="space-y-4">
            {[
              t("auth.branding.feature1"),
              t("auth.branding.feature2"),
              t("auth.branding.feature3"),
            ].map((feature) => (
              <div key={feature} className="flex items-center gap-3">
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/20">
                  <svg
                    className="h-3.5 w-3.5 text-emerald-400"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={3}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                </div>
                <span className="text-sm text-zinc-300">{feature}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="text-sm text-zinc-600">
          &copy; {new Date().getFullYear()} TakaContent AI. All rights reserved.
        </p>
      </div>

      <div className="flex w-full items-center justify-center bg-white p-6 dark:bg-zinc-950 lg:w-1/2">
        <div className="w-full max-w-[400px]">{children}</div>
      </div>
    </div>
  );
}
