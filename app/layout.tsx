import type { Metadata, Viewport } from "next";
import "@fontsource-variable/overpass/index.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Word Ladder",
  description: "Climb from one word to another by changing a single letter at a time. Play alone or race your friends.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#d5e6f3" },
    { media: "(prefers-color-scheme: dark)", color: "#14233f" },
  ],
};

// Applies a saved theme before the first paint.
const theme = `try{var t=JSON.parse(localStorage.getItem("wl-prefs")).theme;if(t=="light"||t=="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: theme }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
