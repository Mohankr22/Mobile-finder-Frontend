import "./globals.css";

export const metadata = {
  title: "B2I SPOC Mobile Finder",
  description: "Find and verify SPOC mobile numbers, landlines and emails from college websites.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
