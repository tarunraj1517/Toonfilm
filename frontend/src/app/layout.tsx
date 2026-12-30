import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'ToonFilm AI | 3D Cartoon Video Production Studio',
  description: 'Story idea likho aur consistent 3D cartoon videos ready karo.'
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-film-bg text-film-ink antialiased flex flex-col">{children}</body>
    </html>
  );
}
