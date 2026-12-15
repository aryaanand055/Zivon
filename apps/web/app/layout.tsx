import "@fontsource-variable/fraunces/opsz.css";
import "@fontsource-variable/fraunces/opsz-italic.css";

import "@fontsource-variable/manrope";
import "./globals.css";
export const metadata = { title: "Zivon" };
export const viewport = { themeColor: "#0e0d0b", viewportFit: "cover" as const };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en-IN"><body>{children}</body></html>);
}
