import "./globals.css";
import type { ReactNode } from "react";

export const metadata = {
  title: "H.I.M Construction Ltd — Project CRM",
  description: "Project CRM for H.I.M Construction Ltd",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IE">
      <body>{children}</body>
    </html>
  );
}
