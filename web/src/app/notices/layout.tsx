import type { Metadata } from "next";

export const metadata: Metadata = {
    title: "JGEC Notice Board | JGECHelper",
    description: "Stay updated with the latest official announcements, exam schedules, holidays, and urgent notices from JGEC on JGECHelper.",
    alternates: {
        canonical: "/notices",
    },
};

export default function NoticesLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
