import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource-variable/public-sans";
import "./globals.css";
export const metadata = { title: "Zivon" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en-IN"><body>{children}</body></html>);
}
