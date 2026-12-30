import type { Metadata } from "next";
import "./globals.css";
import { PlannerProvider } from "@/components/PlannerContext";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "Cadence — AI Student Task & Study Planner",
  description:
    "Manage academic tasks, overlapping deadlines, exams, and AI-generated study schedules with focus session tracking and analytics.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans bg-canvas text-ink min-h-screen">
        <PlannerProvider>
          <AppShell>{children}</AppShell>
        </PlannerProvider>
      </body>
    </html>
  );
}
