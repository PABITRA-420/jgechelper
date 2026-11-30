import type { Metadata } from "next";

export const metadata: Metadata = {
    title: "Sign In | JGECHelper",
    description: "Sign in to JGECHelper to access JGEC PYQs, study materials, question papers, and campus notices.",
    robots: {
        index: false,
        follow: false,
    },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
