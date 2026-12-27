import React, { useState } from 'react';
import { Sparkles, Paperclip, Download, Loader2, ArrowRight } from 'lucide-react';
import { pdf } from '@react-pdf/renderer';
import {
  AtsResumePdf,
  type MasterProfile,
  type TailoredResume,
} from '@fresher-ats/shared';
import type { ScannedJobInfo } from '../content/adapters/generic';

interface ResumeTabProps {
  profile: MasterProfile | null;
  job: ScannedJobInfo | null;
  tailored: TailoredResume | null;
  setTailored: (next: TailoredResume) => void;
  onApiTailor: () => Promise<void>;
  tailoring: boolean;
}

export const ResumeTab: React.FC<ResumeTabProps> = ({
  profile,
  job,
  tailored,
  setTailored,
  onApiTailor,
  tailoring,
}) => {
  const [attaching, setAttaching] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const compileBlob = async (): Promise<{ blob: Blob; fileName: string }> => {
    if (!profile || !tailored) {
      throw new Error('Generate a tailored resume first.');
    }
    const blob = await pdf(
      <AtsResumePdf profile={profile} tailored={tailored} />
    ).toBlob();
    const safeName = `${(profile.basics.fullName || 'Resume').replace(/\s+/g, '_')}_${(
      job?.company || 'ATS'
    ).replace(/\s+/g, '_')}.pdf`.replace(/[^a-zA-Z0-9._-]/g, '_');
    return { blob, fileName: safeName };
  };

  const handleAttach = async () => {
    setAttaching(true);
    setStatusMsg(null);
    try {
      const { blob, fileName } = await compileBlob();
      const buffer = await blob.arrayBuffer();
      const bytes = Array.from(new Uint8Array(buffer));

      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id) {
        setStatusMsg('No active tab found. Use Download PDF fallback.');
        return;
      }

      const resp = await chrome.tabs.sendMessage(tab.id, {
        type: 'ATTACH_RESUME_PDF',
        bytes,
        fileName,
      });
      setStatusMsg(
        resp?.message ||
          (resp?.ok
            ? `Attached ${fileName} via DataTransfer API.`
            : 'Could not find file input — use Download PDF below.')
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'PDF attach failed.');
    } finally {
      setAttaching(false);
    }
  };

  const handleDownload = async () => {
    setStatusMsg(null);
    try {
      const { blob, fileName } = await compileBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setStatusMsg(`Downloaded ${fileName}.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Download failed.');
    }
  };

  return (
    <div className="space-y-3">
      <div className="glass-card space-y-2.5 rounded-xl p-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xs font-semibold text-[#F8FAFC]">
              Zero-Hallucination Tailor
            </h2>
            <p className="text-[10px] text-[#64748B]">
              Uses shared @react-pdf/renderer vector template
            </p>
          </div>
          {tailored ? (
            <span className="pill-verified inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px]">
              {tailored.atsScoreBefore}% <ArrowRight className="h-2.5 w-2.5" />{' '}
              {tailored.atsScoreAfter}%
            </span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => void onApiTailor()}
          disabled={tailoring || !job}
          className="brand-gradient-bg flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50"
        >
          {tailoring ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          {tailoring ? 'Calling /api/tailor...' : 'Generate Tailored Resume'}
        </button>
      </div>

      {tailored ? (
        <>
          <div className="glass-card space-y-2 rounded-xl p-3.5">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
              Summary ({tailored.summary.length}/260)
            </label>
            <textarea
              value={tailored.summary}
              maxLength={260}
              rows={3}
              onChange={(e) => setTailored({ ...tailored, summary: e.target.value })}
              className="dark-input w-full rounded-lg p-2 text-[11px] leading-relaxed"
            />
            {tailored.selectedProjects.slice(0, 2).map((proj, idx) => (
              <div
                key={`sp-${idx}`}
                className="rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(9,11,20,0.6)] p-2"
              >
                <p className="mb-1 text-[11px] font-semibold text-[#A78BFA]">{proj.name}</p>
                <textarea
                  rows={2}
                  value={proj.bullets.join('\n')}
                  onChange={(e) => {
                    const next = [...tailored.selectedProjects];
                    next[idx] = { ...proj, bullets: e.target.value.split('\n').slice(0, 3) };
                    setTailored({ ...tailored, selectedProjects: next });
                  }}
                  className="dark-input w-full rounded p-1.5 text-[10px]"
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleAttach()}
              disabled={attaching}
              className="brand-gradient-bg flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-60"
            >
              {attaching ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Paperclip className="h-3.5 w-3.5" />
              )}
              Attach PDF
            </button>
            <button
              type="button"
              onClick={() => void handleDownload()}
              className="glass-card flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium text-[#F8FAFC] hover:border-[rgba(99,102,241,0.45)]"
            >
              <Download className="h-3.5 w-3.5 text-[#22D3EE]" />
              Download PDF
            </button>
          </div>
        </>
      ) : null}

      {statusMsg ? (
        <div className="pill-verified rounded-lg px-3 py-2 text-[11px]">{statusMsg}</div>
      ) : null}
    </div>
  );
};
