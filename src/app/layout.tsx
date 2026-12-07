import "./globals.css";
export const metadata = {
  title: "Startup Outreach",
  description: "Discover founders and manage personalized outreach.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-background text-foreground antialiased">
        {children}
      </body>
    </html>
  );
}
