import { Playfair_Display, DM_Sans } from 'next/font/google'
import LauncherLink from '@/components/LauncherLink'
import './globals.css'

const playfair = Playfair_Display({
  subsets: ['latin'],
  variable: '--font-playfair',
  display: 'swap',
})

const dmSans = DM_Sans({
  subsets: ['latin'],
  variable: '--font-dm',
  display: 'swap',
})

export const metadata = {
  title: 'Patrimony — Personal Wealth Dashboard',
  description: 'Track your net worth, investments, pension and property in one place.',
}

export default function RootLayout({ children }) {
  // Set by scripts/launch.mjs. Absent when the app is started with `npm run dev`.
  const launcherPort = process.env.PATRIMONY_LAUNCHER_PORT

  return (
    <html lang="en" className={`${playfair.variable} ${dmSans.variable}`}>
      <body className="bg-bg-dark text-text-primary font-dm antialiased min-h-screen">
        {children}
        {launcherPort && <LauncherLink port={launcherPort} />}
      </body>
    </html>
  )
}
