import React, { useState } from 'react';
import {
  Wand2,
  MessageSquareText,
  Loader2,
  CornerDownLeft,
  Download,
} from 'lucide-react';
import { pdf } from '@react-pdf/renderer';
import {
  AtsResumePdf,
  type MasterProfile,
  type TailoredResume,
} from '@fresher-ats/shared';
import type { ScannedJobInfo } from '../content/adapters/generic';

interface AutofillTabProps {
  profile: MasterProfile | null;
  job: ScannedJobInfo | null;
  tailored: TailoredResume | null;
}

export const AutofillTab: React.FC<AutofillTabProps> = ({
  profile,
  job,
  tailored,
}) => {
  const [question, setQuestion] = useState(job?.detectedQuestions?.[0] ?? '');
  const [answer, setAnswer] = useState('');
  const [filling, setFilling] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const compilePdf = async () => {
    if (!profile || !tailored) {
      throw new Error('Generate your tailored resume in the ATS PDF tab first.');
    }
    const blob = await pdf(
      <AtsResumePdf
        profile={profile}
        tailored={tailored}
        targetRoleTitle={tailored.targetRoleTitle || job?.title}
      />
    ).toBlob();
    const safeName = `${(profile.basics.fullName || 'Resume').replace(/\s+/g, '_')}_${(
      job?.company || 'ATS'
    ).replace(/\s+/g, '_')}.pdf`.replace(/[^a-zA-Z0-9._-]/g, '_');
    return { blob, fileName: safeName };
  };

  const handleAutofillAndAttach = async () => {
    if (!profile) {
      setStatus('Connect & sync your Master Profile on /extension first.');
      return;
    }
    setFilling(true);
    setStatus(null);
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id) {
        setStatus('No active tab detected.');
        return;
      }
      const resp = await chrome.tabs.sendMessage(tab.id, {
        type: 'AUTOFILL_FIELDS',
        profile,
      });

      let msg = resp?.ok
        ? `Autofilled ${resp.filledCount} fields (${resp.adapter}).`
        : 'No matching form inputs found on this step.';

      if (tailored) {
        try {
          const { blob, fileName } = await compilePdf();
          const bytes = Array.from(new Uint8Array(await blob.arrayBuffer()));
          const attachResp = await chrome.tabs.sendMessage(tab.id, {
            type: 'ATTACH_RESUME_PDF',
            bytes,
            fileName,
          });
          msg += attachResp?.ok
            ? ` Attached ${fileName}.`
            : ' File input unavailable here — use Download Tailored PDF below.';
        } catch {
          msg += ' Use Download Tailored PDF fallback below.';
        }
      }

      setStatus(msg);
    } catch {
      setStatus('Reload the ATS tab so the content script attaches cleanly.');
    } finally {
      setFilling(false);
    }
  };

  const handleDownloadFallback = async () => {
    setDownloading(true);
    setStatus(null);
    try {
      const { blob, fileName } = await compilePdf();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setStatus(`Downloaded ${fileName}.`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setDownloading(false);
    }
  };

  const handleDraftAnswer = async () => {
    if (!question.trim()) return;
    setDrafting(true);
    setStatus(null);
    try {
      const resp = await chrome.runtime.sendMessage({
        type: 'API_PROXY',
        path: '/api/answer-question',
        method: 'POST',
        body: {
          question,
          jdText: job?.jdText ?? '',
          companyName: job?.company ?? '',
        },
      });
      if (resp?.ok && resp.data?.answer) {
        setAnswer(resp.data.answer as string);
      } else {
        setStatus(resp?.error || resp?.data?.error || 'Could not draft answer.');
      }
    } catch {
      setStatus('Web API unreachable — start apps/web or reconnect on /extension.');
    } finally {
      setDrafting(false);
    }
  };

  const handleInsertAnswer = async () => {
    if (!answer.trim()) return;
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;
    const resp = await chrome.tabs.sendMessage(tab.id, {
      type: 'INSERT_ANSWER',
      question,
      answer,
    });
    setStatus(resp?.ok ? 'Inserted grounded answer into textarea.' : 'No textarea matched.');
  };

  return (
    <div className="space-y-3">
      <div className="glass-card space-y-2.5 rounded-xl p-3.5">
        <div>
          <h2 className="text-xs font-semibold text-[#F8FAFC]">
            1-Click Autofill &amp; Resume Attach
          </h2>
          <p className="mt-0.5 text-[10px] text-[#94A3B8]">
            7 ATS adapters • Notice: {profile?.autofillDefaults.noticePeriod || 'Immediate'} • Expected:{' '}
            {profile?.autofillDefaults.expectedCtc || '6 - 12 LPA'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleAutofillAndAttach()}
          disabled={filling}
          className="brand-gradient-bg flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-60"
        >
          {filling ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Wand2 className="h-3.5 w-3.5" />
          )}
          Autofill &amp; Attach Resume
        </button>

        {/* Always-visible 1-click PDF fallback (critical for Workday & dynamic React forms) */}
        <button
          type="button"
          onClick={() => void handleDownloadFallback()}
          disabled={downloading || !tailored}
          className="glass-card flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium text-[#F8FAFC] hover:border-[rgba(99,102,241,0.45)] disabled:opacity-50"
        >
          {downloading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#22D3EE]" />
          ) : (
            <Download className="h-3.5 w-3.5 text-[#22D3EE]" />
          )}
          Download Tailored PDF
        </button>
      </div>

      <div className="glass-card space-y-2.5 rounded-xl p-3.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F8FAFC]">
          <MessageSquareText className="h-3.5 w-3.5 text-[#22D3EE]" />
          Grounded Q&amp;A Drafter
        </div>

        {job?.detectedQuestions?.length ? (
          <select
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="dark-input w-full rounded-lg px-2 py-1.5 text-[11px]"
          >
            {job.detectedQuestions.map((q, idx) => (
              <option key={idx} value={q} className="bg-[#090B14]">
                {q.slice(0, 80)}
              </option>
            ))}
          </select>
        ) : null}

        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Why do you want to join this company?"
          className="dark-input w-full rounded-lg px-2.5 py-2 text-[11px]"
        />

        <button
          type="button"
          onClick={() => void handleDraftAnswer()}
          disabled={drafting || !question.trim()}
          className="glass-card flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium text-[#F8FAFC] hover:border-[rgba(99,102,241,0.45)] disabled:opacity-50"
        >
          {drafting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          Draft Grounded Answer (3–4 sentences)
        </button>

        {answer ? (
          <div className="space-y-2">
            <textarea
              rows={4}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              className="dark-input w-full rounded-lg p-2 text-[11px] leading-relaxed"
            />
            <button
              type="button"
              onClick={() => void handleInsertAnswer()}
              className="pill-verified flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-semibold"
            >
              <CornerDownLeft className="h-3 w-3" />
              Insert into Active Textarea
            </button>
          </div>
        ) : null}
      </div>

      {status ? (
        <div className="pill-verified rounded-lg px-3 py-2 text-[11px]">{status}</div>
      ) : null}
    </div>
  );
};
