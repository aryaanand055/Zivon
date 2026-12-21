import "@fontsource/big-shoulders-display/700";
import "@fontsource/big-shoulders-display/900";
import "@fontsource/pinyon-script/400";
import "@fontsource/playfair-display/800.css";
import "@fontsource/playfair-display/900.css";
import "@fontsource-variable/fraunces/full.css";
import "@fontsource/anton/400";
import "@fontsource-variable/inter-tight";
import "@fontsource/unbounded/800";
import "@fontsource/unbounded/900";
import "@fontsource/instrument-serif/400";
import "@fontsource/instrument-serif/400-italic";
import "@fontsource-variable/syne";
import "@fontsource-variable/bricolage-grotesque";
import "./globals.css";
import "./brand.css";
export const metadata = {
  title: { default: "Zivon", template: "%s · Zivon" },
  description: "Your Zivon Fitness Studio membership, visits and rewards.",
  robots: { index: false, follow: false }, // member and staff areas are private
  icons: { icon: "/icon.svg" },
  openGraph: { title: "Zivon", description: "Your Zivon Fitness Studio membership, visits and rewards.", siteName: "Zivon" },
};
export const viewport = { themeColor: "#0e0d0b", viewportFit: "cover" as const, width: "device-width", initialScale: 1, maximumScale: 1, userScalable: false };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en-IN"><body>{children}</body></html>);
}
