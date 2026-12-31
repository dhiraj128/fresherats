import type { Metadata } from 'next';
import { CareerAnalyticsClient } from '@/components/CareerAnalyticsClient';

export const metadata: Metadata = {
  title: 'Career Analytics Dashboard',
  description:
    'Live application conversion funnel, weekly job-hunt momentum, mock interview score progression, camera integrity, and skill-gap diagnostics.',
};

export default function DashboardPage() {
  return <CareerAnalyticsClient />;
}
