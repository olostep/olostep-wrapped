import type { Metadata } from "next";
import { Roboto } from "next/font/google";
import "./globals.css";

const roboto = Roboto({
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: "Olostep Wrapped",
  description:
    "Enter a company domain. Get a year-end recap of the public record, written so a founder can post it.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${roboto.className} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
