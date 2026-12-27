import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/components/AuthProvider';
import { Navbar } from '@/components/Navbar';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-plus-jakarta',
  weight: ['500', '600', '700', '800'],
});

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  weight: ['400', '500', '600', '700'],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  weight: ['400', '500', '600'],
});

const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#090B14',
};

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: 'FresherATS — Direct-ATS Fresher Jobs & 1-Click Vector Resume Tailor',
    template: '%s | FresherATS',
  },
  description:
    'India-first direct-company fresher job board covering Greenhouse, Lever, Ashby, SmartRecruiters, Workable, Recruitee, and Workday — with 2+ yr trap filtering and zero-hallucination 1-page ATS PDF tailoring.',
  keywords: [
    'fresher jobs India',
    'direct ATS jobs',
    'off campus placement 2026',
    'AI resume tailor',
    'ATS friendly resume PDF',
    'software engineer intern Bengaluru',
    'SDE 1 fresher openings',
  ],
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: appUrl,
    siteName: 'FresherATS',
    title: 'FresherATS — Skip Aggregators. Apply Direct with a 1-Click ATS Resume',
    description:
      'Verified 0-Yr Friendly jobs directly from Greenhouse, Lever, Ashby, SmartRecruiters, Workable, Recruitee & Workday. Zero fake skills, 100% vector ATS PDFs.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'FresherATS — Direct-ATS Fresher Jobs & AI Resume Co-Pilot',
    description:
      'Verified India & Remote fresher jobs + automatic 2+ yr trap filter + zero-hallucination 1-page vector ATS resumes.',
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`dark ${plusJakarta.variable} ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body className="aurora-hero bg-[#090B14] font-sans text-[#F8FAFC] antialiased">
        <AuthProvider>
          <Navbar />
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
