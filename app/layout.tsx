import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Auto Encarte | Mercado Padrão",
  description: "Monte encartes a partir da sua lista de ofertas.",
  other: {
    "codex-preview": "development",
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="antialiased">{children}</body>
    </html>
  );
}
