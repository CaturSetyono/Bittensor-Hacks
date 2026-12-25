import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "vibit: risk intelligence from Bittensor subnets",
  description: "Market forecasts and smart contract security checks from Bittensor subnets, combined into one Risk Brief. Every number links to the subnet call it came from.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="h-full font-sans">{children}</body>
    </html>
  );
}
