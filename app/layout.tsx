import { Suspense } from "react";
import Loading from "./loading";
import "@fontsource-variable/inter/index.css";
import "./globals.css";
import Shell from "./Shell";
export const metadata = {
  title: "SurakshaSetu · Health insurance",
  description:
    "Explore health plans and check your policy, claims and payments.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" data-theme="3" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{const theme=["Evergreen","Sandstone","Forest","Porcelain","Graphite"].indexOf(localStorage.getItem("palette"));if(theme>=0)document.documentElement.dataset.theme=theme}catch{}`,
          }}
        />
      </head>
      <body>
        <Suspense fallback={<Loading />}>
          <Shell>{children}</Shell>
        </Suspense>
      </body>
    </html>
  );
}
