import type { Metadata } from "next";

export const metadata: Metadata = {
    title: "About JGECHelper",
    description: "Learn about JGECHelper — built for Jalpaiguri Government Engineering College students to access JGEC PYQs, study notes, routines, and notices.",
    alternates: {
        canonical: "/about",
    },
};

export default function AboutLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
