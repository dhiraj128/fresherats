import type { Metadata } from 'next';
import { InterviewPrepClient } from '@/components/InterviewPrepClient';

export const metadata: Metadata = {
  title: 'AI Mock Interview Studio & Prep Kit',
  description:
    'Live adaptive AI Mock Interviews with voice/text hybrid, contextual follow-ups, detailed scorecards, and role-tailored interview prep kits.',
};

export default function InterviewPrepAliasPage() {
  return <InterviewPrepClient />;
}
