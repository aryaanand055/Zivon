import "@fontsource-variable/fraunces/opsz.css";
import "@fontsource-variable/fraunces/opsz-italic.css";

import "@fontsource-variable/manrope";
import "./globals.css";
export const metadata = {
  title: { default: "Zivon", template: "%s · Zivon" },
  description: "Your Zivon Fitness Studio membership, visits and rewards.",
  robots: { index: false, follow: false }, // member and staff areas are private
  icons: { icon: "/icon.svg" },
  openGraph: { title: "Zivon", description: "Your Zivon Fitness Studio membership, visits and rewards.", siteName: "Zivon" },
};
export const viewport = { themeColor: "#0e0d0b", viewportFit: "cover" as const };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en-IN"><body>{children}</body></html>);
}
