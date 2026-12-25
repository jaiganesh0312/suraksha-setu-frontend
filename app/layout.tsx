import "./globals.css";
export const metadata = {
  title: "SurakshaSetu · Health insurance",
  description:
    "Explore health plans and check your policy, claims and payments.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  );
}
