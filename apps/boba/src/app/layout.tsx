import type { Metadata, Viewport } from "next"
import { DM_Sans, DM_Serif_Display, Nanum_Pen_Script } from "next/font/google"
import "./globals.css"
import "@niche/ui/feel.css"
import { getServerSession } from "@niche/auth/server"
import Observability from "@/components/system/Observability"

// Self-hosted at build time: no render-blocking request to Google on load.
const hand = Nanum_Pen_Script({ weight: "400", subsets: ["latin"], variable: "--nf-hand", display: "swap", adjustFontFallback: false })
const display = DM_Serif_Display({ weight: "400", style: ["normal", "italic"], subsets: ["latin"], variable: "--nf-display", display: "swap" })
const ui = DM_Sans({ weight: ["400", "500", "600"], subsets: ["latin"], variable: "--nf-ui", display: "swap" })
const fontVars = [hand, display, ui].map(f => f.variable).join(" ")

const DESCRIPTION = "Log, rate and find the best bubble tea with your friends."
const SITE = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000"

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "boba! Bubble tea, ranked by fans", template: "%s · boba!" },
  description: DESCRIPTION,
  manifest: "/manifest.json",
  icons: { icon: [{ url: "/favicon.svg", type: "image/svg+xml" }], apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, statusBarStyle: "default", title: "boba!" },
  other: { "mobile-web-app-capable": "yes" },
  openGraph: { title: "boba! Bubble tea, ranked by fans", description: DESCRIPTION, type: "website", siteName: "boba!", images: [{ url: "/icons/share.jpg", width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image" },
}

export const viewport: Viewport = {
  themeColor: "#f6f3ec",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Cached per request (verified locally from the JWT), shared with the page.
  const { user } = await getServerSession()
  return (
    <html lang="en" className={fontVars}>
      <body>
        {children}
        <Observability userId={user?.id ?? null} />
      </body>
    </html>
  )
}
