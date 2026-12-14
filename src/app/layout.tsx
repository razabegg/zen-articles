import type { Metadata } from "next";
import "./globals.css";
import DisplayControls from "@/components/DisplayControls";

export const metadata: Metadata = { title: { default: "Guides", template: "%s" } };

/* Runs before first paint so a saved theme or text size never flashes the wrong one. */
const applySaved = `(function(){try{var t=localStorage.getItem('za-theme');var s=localStorage.getItem('za-text');var d=document.documentElement;if(t&&t!=='system')d.dataset.theme=t;if(s&&s!=='standard')d.dataset.text=s;}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <script dangerouslySetInnerHTML={{ __html: applySaved }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Nunito+Sans:wght@400;600;700;800&display=swap" />
      </head>
      <body>
        {children}
        <DisplayControls />
      </body>
    </html>
  );
}
