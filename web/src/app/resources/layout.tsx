import type { Metadata } from "next";

export const metadata: Metadata = {
    title: "JGEC PYQs, Notes & Resources | JGECHelper",
    description: "Browse JGEC PYQs, previous year question papers, class notes, routines, and study materials for CSE, IT, ECE, EE, ME & CE on JGECHelper (JGEC Helper).",
    alternates: {
        canonical: "/resources",
    },
};

export default function ResourcesLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
