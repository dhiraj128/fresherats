import type { Metadata } from 'next';
import { InterviewPrepClient } from '@/components/InterviewPrepClient';

export const metadata: Metadata = {
  title: 'Interview Prep Kit',
  description:
    'JD-specific Project Grill Questions, Missing-Skill Defense scripts, 60-Second Intro Pitches, and Referral DMs grounded strictly in your real fresher resume.',
};

export default function InterviewPrepPage() {
  return <InterviewPrepClient />;
}
