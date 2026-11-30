import type { Metadata } from "next";

export const metadata: Metadata = {
    title: "Create Account | JGECHelper",
    description: "Register for JGECHelper to access free JGEC PYQs, question papers, study notes, and campus notices.",
    robots: {
        index: false,
        follow: false,
    },
};

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
