import type { Metadata } from "next";
import { Be_Vietnam_Pro, Fira_Code } from "next/font/google";
import "./globals.css";

const sans = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-be-vietnam",
  display: "swap",
});

const mono = Fira_Code({
  subsets: ["latin"],
  variable: "--font-fira-code",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Marine Litter AI — Drone to Action",
  description:
    "Local marine litter workspace: YOLO detection, severity scoring and a vision-model cleanup recommendation.",
  icons: {
    icon: "/favicon.svg",
  },
};

// Applies the saved theme before first paint so the page never flashes dark.
const themeScript = `(function(){try{var q=new URLSearchParams(location.search).get("theme");if(q==="light"||q==="dark"){document.documentElement.dataset.theme=q;localStorage.setItem("marine-theme",q);}else if(localStorage.getItem("marine-theme")==="light"){document.documentElement.dataset.theme="light";}}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${sans.variable} ${mono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {children}
      </body>
    </html>
  );
}
