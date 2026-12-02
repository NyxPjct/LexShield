import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "./globals.css";
import { LocaleProvider } from "./lib/locale";

export const metadata: Metadata = {
  title: "LexShield AI | Know before you sign.",
  description: "Leia e entenda as condições dos seus documentos com evidências rastreáveis.",
  icons: { icon: "/shield.svg" },
};

export default function RootLayout({children}: Readonly<{children: React.ReactNode}>) {
  return <html lang="pt-BR"><body><LocaleProvider>{children}</LocaleProvider></body></html>;
}
