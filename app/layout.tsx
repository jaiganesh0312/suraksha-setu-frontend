import "./globals.css";
import Shell from "./Shell";
export const metadata = {
  title: "SurakshaSetu · Health insurance",
  description:
    "Explore health plans and check your policy, claims and payments.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
