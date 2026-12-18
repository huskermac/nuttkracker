import type { Metadata, Viewport } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "NuttKracker", template: "%s · NuttKracker" },
  description: "A private household bill and debt tracker with reminders.",
  applicationName: "NuttKracker",
  appleWebApp: {
    capable: true,
    title: "NuttKracker",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#7c2d12",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <ClerkProvider>{children}</ClerkProvider>
      </body>
    </html>
  );
}
