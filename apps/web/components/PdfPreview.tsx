'use client';

import React, { useEffect, useState } from 'react';
import { Download, Loader2, FileCheck2 } from 'lucide-react';
import { pdf } from '@react-pdf/renderer';
import {
  AtsResumePdf,
  type MasterProfile,
  type TailoredResume,
} from '@fresher-ats/shared';
import { Button } from '@/components/ui/button';

export async function generateAtsPdfBlob(
  profile: MasterProfile,
  tailored: TailoredResume,
  targetRoleTitle?: string
): Promise<Blob> {
  return pdf(
    <AtsResumePdf
      profile={profile}
      tailored={tailored}
      targetRoleTitle={targetRoleTitle}
    />
  ).toBlob();
}

export async function downloadAtsPdf(
  profile: MasterProfile,
  tailored: TailoredResume,
  filename?: string,
  targetRoleTitle?: string
): Promise<void> {
  const blob = await generateAtsPdfBlob(profile, tailored, targetRoleTitle);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = (
    filename ||
    `${(profile.basics.fullName || 'Resume').replace(/\s+/g, '_')}_FresherATS.pdf`
  ).replace(/[^a-zA-Z0-9._-]/g, '_');
  link.href = url;
  link.download = safeName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

interface PdfPreviewProps {
  profile: MasterProfile;
  tailored: TailoredResume;
  fileName?: string;
  targetRoleTitle?: string;
}

/**
 * Pure-white floating 1-page vector PDF preview sheet rendered strictly via @react-pdf/renderer.
 * Zero html2canvas or rasterized screenshots.
 */
export function PdfPreview({ profile, tailored, fileName, targetRoleTitle }: PdfPreviewProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let currentUrl: string | null = null;
    const timer = setTimeout(() => {
      setRendering(true);
      setError(null);
      generateAtsPdfBlob(profile, tailored, targetRoleTitle)
        .then((blob) => {
          if (!active) return;
          currentUrl = URL.createObjectURL(blob);
          setBlobUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return currentUrl;
          });
        })
        .catch(() => {
          if (active) setError('Could not compile vector PDF preview.');
        })
        .finally(() => {
          if (active) setRendering(false);
        });
    }, 260);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [profile, tailored, targetRoleTitle]);

  return (
    <div className="flex h-full flex-col">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 text-xs text-[#94A3B8]">
          <FileCheck2 className="h-4 w-4 text-[#34D399]" />
          <span>100% Selectable Vector PDF (@react-pdf/renderer • Helvetica • 1 Page)</span>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void downloadAtsPdf(profile, tailored, fileName)}
          disabled={rendering && !blobUrl}
        >
          <Download className="h-3.5 w-3.5 text-[#22D3EE]" />
          Export PDF
        </Button>
      </div>

      {/* Floating pure-white 1-page ATS sheet */}
      <div className="relative flex-1 overflow-hidden rounded-xl bg-white shadow-[0_24px_60px_-15px_rgba(0,0,0,0.75)] ring-1 ring-white/20">
        {rendering && !blobUrl ? (
          <div className="flex h-[760px] flex-col items-center justify-center gap-2 bg-white text-slate-600">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
            <span className="text-xs font-medium">Compiling vector 1-page PDF...</span>
          </div>
        ) : error ? (
          <div className="flex h-[760px] items-center justify-center bg-white p-8 text-center text-sm text-amber-700">
            {error}
          </div>
        ) : (
          <iframe
            src={`${blobUrl}#toolbar=0&navpanes=0&view=FitH`}
            title="1-Page ATS Vector Resume Preview"
            className="h-[780px] w-full border-0 bg-white"
          />
        )}
        {rendering && blobUrl ? (
          <div className="pointer-events-none absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-slate-900/90 px-2.5 py-1 text-[10px] font-medium text-white shadow">
            <Loader2 className="h-3 w-3 animate-spin" />
            Syncing PDF...
          </div>
        ) : null}
      </div>
    </div>
  );
}
