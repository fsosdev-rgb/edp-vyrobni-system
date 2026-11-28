import type { Metadata, Viewport } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Výrobní systém | Prezentační ukázka",
  description: "Ukázka elektronické průvodky s fiktivními daty, bez ukládání změn",
  applicationName: "Výrobní systém",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Výroba" },
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#132e52",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="cs">
      <body>{children}</body>
    </html>
  );
}
