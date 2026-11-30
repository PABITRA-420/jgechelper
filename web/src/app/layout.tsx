import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { GeistSans } from "geist/font/sans";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { AuthProvider } from "@/context/AuthContext";
import MaintenanceWrapper from "@/components/MaintenanceWrapper";
import NetworkMonitor from "@/components/NetworkMonitor";
import NotificationListener from "@/components/NotificationListener";
import { OnboardingWrapper } from "@/components/OnboardingModal";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/next";
import { Toaster } from "sonner";
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const siteUrl = "https://jgechelper-web.vercel.app";
const siteTitle = "JGECHelper | PYQs, Notes & Notices";
const siteDescription =
  "JGECHelper— free JGEC PYQs, previous year question papers, class notes, routines & notices for Jalpaiguri Government Engineering College.";

const websiteJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      name: "JGECHelper",
      alternateName: ["JGEC Helper", "jgec helper", "JGEC PYQ Hub", "JGEC PYQ"],
      url: siteUrl,
      description: siteDescription,
    },
    {
      "@type": "WebApplication",
      name: "JGECHelper",
      alternateName: "JGEC Helper",
      url: siteUrl,
      applicationCategory: "EducationalApplication",
      operatingSystem: "Web",
      description: siteDescription,
      about: {
        "@type": "EducationalOrganization",
        name: "Jalpaiguri Government Engineering College",
        alternateName: "JGEC",
      },
    },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: siteTitle,
    template: "%s",
  },
  description: siteDescription,
  keywords: [
    "JGECHelper",
    "JGEC Helper",
    "jgec helper",
    "JGEC",
    "JGEC PYQ",
    "JGEC PYQs",
    "jgec pyq",
    "jgec previous year question",
    "JGEC previous year question papers",
    "jgec question paper",
    "jgec notes",
    "JGEC notes",
    "jgec study material",
    "jgec notices",
    "jgec routine",
    "jgec syllabus",
    "Jalpaiguri Government Engineering College",
    "MAKAUT JGEC PYQ",
  ],
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    title: siteTitle,
    description: siteDescription,
    url: siteUrl,
    siteName: "JGECHelper",
    images: [
      {
        url: "/icon.png",
        width: 512,
        height: 512,
        alt: "JGECHelper - JGEC Helper Logo",
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: siteTitle,
    description: siteDescription,
    images: ["/icon.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} ${GeistSans.variable} antialiased selection:bg-primary selection:text-primary-foreground`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(websiteJsonLd).replace(/</g, "\\u003c"),
          }}
        />
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem={false}
          disableTransitionOnChange
        >
          <AuthProvider>
            <NetworkMonitor />
            <NotificationListener />
            <MaintenanceWrapper>
            <OnboardingWrapper>
              {children}
            </OnboardingWrapper>
            <Toaster position="bottom-right" richColors />
          </MaintenanceWrapper>
        </AuthProvider>
        </ThemeProvider>
        <SpeedInsights />
        <Analytics />
      </body>
    </html>
  );
}
