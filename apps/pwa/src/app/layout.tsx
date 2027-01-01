import type { Metadata, Viewport } from "next";
import { Providers } from "@/app/providers";
import { WorkspaceProvider } from "@/features/workspace/WorkspaceProvider";
import { AppGate } from "@/features/workspace/AppGate";
import "./globals.css";

export const metadata: Metadata = {
  title: "MyLife",
  description: "A warm, personal space for routines, tasks, captures, and the rest of your day.",
  applicationName: "MyLife",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "MyLife" },
  icons: {
    icon: [{ url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" }, { url: "/icons/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }]
  },
  formatDetection: { telephone: false }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#F3F6F4" }, { media: "(prefers-color-scheme: dark)", color: "#16121A" }]
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <WorkspaceProvider>
            <AppGate>{children}</AppGate>
          </WorkspaceProvider>
        </Providers>
      </body>
    </html>
  );
}
