import './globals.css';

export const metadata = {
  title: 'Email Checker',
  description: 'Check if an email address is working',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
