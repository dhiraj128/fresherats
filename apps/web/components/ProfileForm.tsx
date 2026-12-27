'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  UploadCloud,
  User,
  GraduationCap,
  Briefcase,
  FolderGit2,
  Wrench,
  MapPin,
  Save,
  Plus,
  Trash2,
  CheckCircle2,
  Loader2,
  Sparkles,
} from 'lucide-react';
import {
  EMPTY_MASTER_PROFILE,
  calculateProfileReadiness,
  type MasterProfile,
} from '@fresher-ats/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useAuth } from '@/components/AuthProvider';
import { ReferralCard } from '@/components/ReferralCard';

type SectionId =
  | 'basics'
  | 'education'
  | 'experience'
  | 'projects'
  | 'skills'
  | 'autofill';

const SECTIONS: Array<{ id: SectionId; label: string; icon: React.ReactNode }> = [
  { id: 'basics', label: '1. Personal & Links', icon: <User className="h-4 w-4" /> },
  { id: 'education', label: '2. Education', icon: <GraduationCap className="h-4 w-4" /> },
  { id: 'experience', label: '3. Internships', icon: <Briefcase className="h-4 w-4" /> },
  { id: 'projects', label: '4. Master Project Bank', icon: <FolderGit2 className="h-4 w-4" /> },
  { id: 'skills', label: '5. Skills & Certs', icon: <Wrench className="h-4 w-4" /> },
  { id: 'autofill', label: '6. India Autofill Defaults', icon: <MapPin className="h-4 w-4" /> },
];

function splitCsv(value: string): string[] {
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function ProfileForm() {
  const { user, loading: authLoading, isConfigured, signInWithGoogle } = useAuth();
  const [profile, setProfile] = useState<MasterProfile>(EMPTY_MASTER_PROFILE);
  const [activeSection, setActiveSection] = useState<SectionId>('basics');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isWelcome, setIsWelcome] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('welcome') === '1') setIsWelcome(true);
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (isConfigured && !user) {
      setLoading(false);
      return;
    }
    fetch('/api/profile')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.profile) {
          setProfile({
            ...EMPTY_MASTER_PROFILE,
            ...data.profile,
            basics: { ...EMPTY_MASTER_PROFILE.basics, ...(data.profile.basics || {}) },
            skills: { ...EMPTY_MASTER_PROFILE.skills, ...(data.profile.skills || {}) },
            autofillDefaults: {
              ...EMPTY_MASTER_PROFILE.autofillDefaults,
              ...(data.profile.autofillDefaults || {}),
            },
          });
        }
      })
      .finally(() => setLoading(false));
  }, [authLoading, isConfigured, user]);

  const readiness = calculateProfileReadiness(profile);

  const handleSave = async () => {
    setSaving(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Failed to save profile.');
      } else {
        setStatusMessage(
          data.referralBonusAwarded
            ? 'Master Profile saved! Your Give 3, Get 3 referral bonus (+3 credits) was unlocked!'
            : 'Master Profile saved cleanly.'
        );
      }
    } catch {
      setErrorMessage('Network error while saving profile.');
    } finally {
      setSaving(false);
    }
  };

  const handlePdfUpload = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setErrorMessage('Please upload a valid PDF file.');
      return;
    }
    setParsing(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/profile/parse', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Failed to parse PDF.');
      } else if (data.profile) {
        setProfile(data.profile);
        setStatusMessage(
          data.usedFallback
            ? `Parsed "${file.name}" using local deterministic extractor (add GEMINI_API_KEY for full structured extraction).`
            : `Parsed "${file.name}" with Gemini Flash — zero fabricated fields.`
        );
      }
    } catch {
      setErrorMessage('Upload error while parsing PDF.');
    } finally {
      setParsing(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-6xl items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#6366F1]" />
      </div>
    );
  }

  return (
    <div className="relative z-10 mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-6">
      {/* Top Readiness Bar + Sticky Save Profile Button */}
      <div className="glass-surface mb-6 flex flex-col gap-4 rounded-xl p-4 sm:flex-row sm:items-center sm:justify-between lg:sticky lg:top-16 lg:z-30">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-heading text-lg font-bold text-[#F8FAFC]">
              Master Profile &amp; PDF Importer
            </h1>
            <Badge variant={readiness.percent >= 80 ? 'verified' : 'trap'} className="font-mono">
              Readiness: {readiness.percent}%
            </Badge>
          </div>
          <div className="mt-2 h-2 w-full max-w-md overflow-hidden rounded-full bg-[rgba(9,11,20,0.9)]">
            <div
              className="brand-gradient-bg h-full rounded-full transition-all duration-300"
              style={{ width: `${readiness.percent}%` }}
            />
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {readiness.checks.map((c) => (
              <span
                key={c.label}
                className={cn(
                  'inline-flex items-center gap-1 text-[11px]',
                  c.complete ? 'text-[#34D399]' : 'text-[#64748B]'
                )}
              >
                <CheckCircle2 className="h-3 w-3" />
                {c.label}
              </span>
            ))}
          </div>
        </div>

        <Button
          variant="gradient"
          size="default"
          onClick={handleSave}
          disabled={saving}
          className="shrink-0"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save Profile
        </Button>
      </div>

      {/* Welcome banner for new Google OAuth signups */}
      {isWelcome ? (
        <div className="pill-verified mb-5 rounded-xl px-4 py-3 text-xs">
          <strong>Welcome to FresherATS!</strong> Upload your existing PDF resume once below
          to auto-fill your Master Profile and unlock zero-hallucination tailoring.
        </div>
      ) : null}

      {/* Sign-in prompt when Supabase Auth is active & signed out */}
      {isConfigured && !user ? (
        <div className="glass-surface mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[rgba(99,102,241,0.35)] px-4 py-3 text-xs">
          <span className="text-[#CBD5E1]">
            Sign in with Google to save your Master Profile and auto-parse PDF resumes.
          </span>
          <Button variant="gradient" size="sm" onClick={() => void signInWithGoogle()}>
            Sign in with Google
          </Button>
        </div>
      ) : null}

      {/* Feedback banners */}
      {statusMessage ? (
        <div className="pill-verified mb-5 rounded-lg px-4 py-2.5 text-xs">
          {statusMessage}
        </div>
      ) : null}
      {errorMessage ? (
        <div className="pill-trap mb-5 rounded-lg px-4 py-2.5 text-xs">
          {errorMessage}
        </div>
      ) : null}

      {/* Dashed Indigo-Glow Drag-and-Drop PDF Upload Card */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) void handlePdfUpload(file);
        }}
        onClick={() => fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
        }}
        className={cn(
          'mb-8 cursor-pointer rounded-xl border-2 border-dashed p-7 text-center transition-all',
          dragging
            ? 'border-[#6366F1] bg-[rgba(99,102,241,0.16)] shadow-aurora-glow'
            : 'border-[rgba(99,102,241,0.45)] bg-[rgba(17,21,36,0.65)] hover:border-[#6366F1] hover:shadow-aurora-glow'
        )}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handlePdfUpload(file);
            e.target.value = '';
          }}
        />
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl brand-gradient-bg shadow-aurora-glow">
          {parsing ? (
            <Loader2 className="h-5 w-5 animate-spin text-[#F8FAFC]" />
          ) : (
            <UploadCloud className="h-5 w-5 text-[#F8FAFC]" />
          )}
        </div>
        <h2 className="font-heading text-base font-semibold text-[#F8FAFC]">
          {parsing
            ? 'Extracting text in memory via unpdf...'
            : 'Drop your existing PDF Resume to auto-populate'}
        </h2>
        <p className="mt-1 text-xs text-[#94A3B8]">
          Calls <span className="font-mono text-[#22D3EE]">POST /api/profile/parse</span> in memory —
          never fabricates skills, companies, or metrics. Max 5MB PDF.
        </p>
      </div>

      {/* 2-Column Editor: Left 6-Item Vertical Sub-Menu + Right Glass Form Card */}
      <div className="flex flex-col gap-6 lg:flex-row">
        <nav className="glass-surface h-fit w-full shrink-0 overflow-x-auto rounded-xl p-2 lg:sticky lg:top-40 lg:w-64">
          <div className="flex flex-row gap-1 lg:flex-col">
            {SECTIONS.map((sec) => {
              const active = activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSection(sec.id)}
                  className={cn(
                    'flex shrink-0 items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 py-2.5 text-left text-xs font-medium transition-colors',
                    active
                      ? 'bg-[rgba(99,102,241,0.18)] text-[#F8FAFC] ring-1 ring-[rgba(99,102,241,0.4)]'
                      : 'text-[#94A3B8] hover:bg-[rgba(255,255,255,0.04)] hover:text-[#F8FAFC]'
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <span className={active ? 'text-[#22D3EE]' : 'text-[#64748B]'}>
                      {sec.icon}
                    </span>
                    {sec.label}
                  </span>
                  {sec.id === 'projects' ? (
                    <span className="font-mono text-[10px] text-[#A78BFA]">
                      {profile.projects.length}/6
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </nav>

        <section className="glass-card min-w-0 flex-1 rounded-xl p-6">
          {/* 1. Personal & Links */}
          {activeSection === 'basics' ? (
            <div className="space-y-4">
              <div className="mb-2">
                <h2 className="font-heading text-base font-semibold text-[#F8FAFC]">
                  Personal Information &amp; Links
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  Rendered at the top of your single-column vector ATS PDF and used by Chrome autofill.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Full Name</Label>
                  <Input
                    value={profile.basics.fullName}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        basics: { ...profile.basics, fullName: e.target.value },
                      })
                    }
                    placeholder="Aarav Sharma"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Email</Label>
                  <Input
                    type="email"
                    value={profile.basics.email}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        basics: { ...profile.basics, email: e.target.value },
                      })
                    }
                    placeholder="you@college.ac.in"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Phone (+91)</Label>
                  <Input
                    value={profile.basics.phone}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        basics: { ...profile.basics, phone: e.target.value },
                      })
                    }
                    placeholder="+91 98765 43210"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Location</Label>
                  <Input
                    value={profile.basics.location}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        basics: { ...profile.basics, location: e.target.value },
                      })
                    }
                    placeholder="Bengaluru, India"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>LinkedIn URL</Label>
                  <Input
                    value={profile.basics.linkedin ?? ''}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        basics: { ...profile.basics, linkedin: e.target.value },
                      })
                    }
                    placeholder="https://linkedin.com/in/..."
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>GitHub URL</Label>
                  <Input
                    value={profile.basics.github ?? ''}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        basics: { ...profile.basics, github: e.target.value },
                      })
                    }
                    placeholder="https://github.com/..."
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Primary Target Role (default PDF subtitle)</Label>
                  <Input
                    value={profile.basics.targetRole ?? ''}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        basics: { ...profile.basics, targetRole: e.target.value },
                      })
                    }
                    placeholder="Data Analyst / Software Engineer Intern"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Portfolio Website (optional)</Label>
                  <Input
                    value={profile.basics.portfolio ?? ''}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        basics: { ...profile.basics, portfolio: e.target.value },
                      })
                    }
                    placeholder="https://yourportfolio.dev"
                  />
                </div>
              </div>
            </div>
          ) : null}

          {/* 2. Education */}
          {activeSection === 'education' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-heading text-base font-semibold text-[#F8FAFC]">
                    Education
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    Add your degree, college, graduation years, and CGPA/percentage.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setProfile({
                      ...profile,
                      education: [
                        ...profile.education,
                        { degree: '', institution: '', startYear: '', endYear: '', score: '' },
                      ],
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Degree
                </Button>
              </div>
              {profile.education.length === 0 ? (
                <p className="text-xs text-[#64748B]">No education entries yet.</p>
              ) : null}
              {profile.education.map((edu, idx) => (
                <div
                  key={`edu-${idx}`}
                  className="rounded-lg border border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.5)] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-[#A78BFA]">Degree #{idx + 1}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-[#94A3B8]"
                      onClick={() =>
                        setProfile({
                          ...profile,
                          education: profile.education.filter((_, i) => i !== idx),
                        })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1 sm:col-span-2">
                      <Label>Degree &amp; Branch</Label>
                      <Input
                        value={edu.degree}
                        onChange={(e) => {
                          const next = [...profile.education];
                          next[idx] = { ...edu, degree: e.target.value };
                          setProfile({ ...profile, education: next });
                        }}
                        placeholder="B.Tech in Computer Science & Engineering"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label>Institution</Label>
                      <Input
                        value={edu.institution}
                        onChange={(e) => {
                          const next = [...profile.education];
                          next[idx] = { ...edu, institution: e.target.value };
                          setProfile({ ...profile, education: next });
                        }}
                        placeholder="NIT / IIT / IIIT / University"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Start Year</Label>
                      <Input
                        value={edu.startYear}
                        onChange={(e) => {
                          const next = [...profile.education];
                          next[idx] = { ...edu, startYear: e.target.value };
                          setProfile({ ...profile, education: next });
                        }}
                        placeholder="2022"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>End Year</Label>
                      <Input
                        value={edu.endYear}
                        onChange={(e) => {
                          const next = [...profile.education];
                          next[idx] = { ...edu, endYear: e.target.value };
                          setProfile({ ...profile, education: next });
                        }}
                        placeholder="2026"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label>CGPA / Percentage</Label>
                      <Input
                        value={edu.score}
                        onChange={(e) => {
                          const next = [...profile.education];
                          next[idx] = { ...edu, score: e.target.value };
                          setProfile({ ...profile, education: next });
                        }}
                        placeholder="8.74 CGPA"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {/* 3. Internships / Experience */}
          {activeSection === 'experience' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-heading text-base font-semibold text-[#F8FAFC]">
                    Internships &amp; Experience
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    One bullet per line (max 3 selected per role in the 1-page PDF).
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setProfile({
                      ...profile,
                      experience: [
                        ...profile.experience,
                        { company: '', role: '', location: '', duration: '', bullets: [''] },
                      ],
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Internship
                </Button>
              </div>
              {profile.experience.map((exp, idx) => (
                <div
                  key={`exp-${idx}`}
                  className="space-y-3 rounded-lg border border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.5)] p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-[#22D3EE]">Experience #{idx + 1}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={() =>
                        setProfile({
                          ...profile,
                          experience: profile.experience.filter((_, i) => i !== idx),
                        })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>Company</Label>
                      <Input
                        value={exp.company}
                        onChange={(e) => {
                          const next = [...profile.experience];
                          next[idx] = { ...exp, company: e.target.value };
                          setProfile({ ...profile, experience: next });
                        }}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Role</Label>
                      <Input
                        value={exp.role}
                        onChange={(e) => {
                          const next = [...profile.experience];
                          next[idx] = { ...exp, role: e.target.value };
                          setProfile({ ...profile, experience: next });
                        }}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Location</Label>
                      <Input
                        value={exp.location}
                        onChange={(e) => {
                          const next = [...profile.experience];
                          next[idx] = { ...exp, location: e.target.value };
                          setProfile({ ...profile, experience: next });
                        }}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Duration</Label>
                      <Input
                        value={exp.duration}
                        onChange={(e) => {
                          const next = [...profile.experience];
                          next[idx] = { ...exp, duration: e.target.value };
                          setProfile({ ...profile, experience: next });
                        }}
                        placeholder="May 2025 - Jul 2025"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label>Impact Bullets (1 per line)</Label>
                      <Textarea
                        value={exp.bullets.join('\n')}
                        onChange={(e) => {
                          const next = [...profile.experience];
                          next[idx] = {
                            ...exp,
                            bullets: e.target.value.split('\n'),
                          };
                          setProfile({ ...profile, experience: next });
                        }}
                        rows={3}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {/* 4. Master Project Bank (up to 6) */}
          {activeSection === 'projects' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-heading text-base font-semibold text-[#F8FAFC]">
                    Master Project Bank (Up to 6)
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    For each job, FresherATS selects only your 2–3 most relevant real projects.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={profile.projects.length >= 6}
                  onClick={() =>
                    setProfile({
                      ...profile,
                      projects: [
                        ...profile.projects,
                        { name: '', techStack: [], link: '', bullets: [''] },
                      ],
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Project ({profile.projects.length}/6)
                </Button>
              </div>
              {profile.projects.map((proj, idx) => (
                <div
                  key={`proj-${idx}`}
                  className="space-y-3 rounded-lg border border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.5)] p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#A78BFA]">
                      <Sparkles className="h-3 w-3" /> Project #{idx + 1}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={() =>
                        setProfile({
                          ...profile,
                          projects: profile.projects.filter((_, i) => i !== idx),
                        })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>Project Name</Label>
                      <Input
                        value={proj.name}
                        onChange={(e) => {
                          const next = [...profile.projects];
                          next[idx] = { ...proj, name: e.target.value };
                          setProfile({ ...profile, projects: next });
                        }}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>GitHub / Live Link</Label>
                      <Input
                        value={proj.link ?? ''}
                        onChange={(e) => {
                          const next = [...profile.projects];
                          next[idx] = { ...proj, link: e.target.value };
                          setProfile({ ...profile, projects: next });
                        }}
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label>Tech Stack (comma separated)</Label>
                      <Input
                        value={proj.techStack.join(', ')}
                        onChange={(e) => {
                          const next = [...profile.projects];
                          next[idx] = { ...proj, techStack: splitCsv(e.target.value) };
                          setProfile({ ...profile, projects: next });
                        }}
                        placeholder="Next.js, TypeScript, PostgreSQL, Docker"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label>Bullets (1 per line, max 130 chars each)</Label>
                      <Textarea
                        value={proj.bullets.join('\n')}
                        onChange={(e) => {
                          const next = [...profile.projects];
                          next[idx] = { ...proj, bullets: e.target.value.split('\n') };
                          setProfile({ ...profile, projects: next });
                        }}
                        rows={3}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {/* 5. Skills & Certifications */}
          {activeSection === 'skills' ? (
            <div className="space-y-5">
              <div>
                <h2 className="font-heading text-base font-semibold text-[#F8FAFC]">
                  Verified Skills &amp; Certifications
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  Only skills listed here are permitted inside your tailored resumes.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label>Languages (comma separated)</Label>
                <Input
                  value={profile.skills.languages.join(', ')}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      skills: { ...profile.skills, languages: splitCsv(e.target.value) },
                    })
                  }
                  placeholder="TypeScript, JavaScript, Python, SQL, C++"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Frameworks &amp; Libraries (comma separated)</Label>
                <Input
                  value={profile.skills.frameworks.join(', ')}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      skills: { ...profile.skills, frameworks: splitCsv(e.target.value) },
                    })
                  }
                  placeholder="React, Next.js, Node.js, FastAPI, Tailwind CSS"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Tools &amp; Platforms (comma separated)</Label>
                <Input
                  value={profile.skills.tools.join(', ')}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      skills: { ...profile.skills, tools: splitCsv(e.target.value) },
                    })
                  }
                  placeholder="Git, Docker, PostgreSQL, Redis, Linux, CI/CD"
                />
              </div>

              <div className="border-t border-[rgba(255,255,255,0.09)] pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#F8FAFC]">Certifications</h3>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setProfile({
                        ...profile,
                        certifications: [
                          ...profile.certifications,
                          { name: '', issuer: '', year: '' },
                        ],
                      })
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Cert
                  </Button>
                </div>
                {profile.certifications.map((cert, idx) => (
                  <div key={`cert-${idx}`} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                    <Input
                      className="sm:col-span-5"
                      placeholder="Certification Name"
                      value={cert.name}
                      onChange={(e) => {
                        const next = [...profile.certifications];
                        next[idx] = { ...cert, name: e.target.value };
                        setProfile({ ...profile, certifications: next });
                      }}
                    />
                    <Input
                      className="sm:col-span-4"
                      placeholder="Issuer"
                      value={cert.issuer}
                      onChange={(e) => {
                        const next = [...profile.certifications];
                        next[idx] = { ...cert, issuer: e.target.value };
                        setProfile({ ...profile, certifications: next });
                      }}
                    />
                    <Input
                      className="sm:col-span-2"
                      placeholder="Year"
                      value={cert.year}
                      onChange={(e) => {
                        const next = [...profile.certifications];
                        next[idx] = { ...cert, year: e.target.value };
                        setProfile({ ...profile, certifications: next });
                      }}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="sm:col-span-1"
                      onClick={() =>
                        setProfile({
                          ...profile,
                          certifications: profile.certifications.filter((_, i) => i !== idx),
                        })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* 6. India Autofill Defaults */}
          {activeSection === 'autofill' ? (
            <div className="space-y-4">
              <div>
                <h2 className="font-heading text-base font-semibold text-[#F8FAFC]">
                  India Autofill Defaults
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  Used by the Chrome Extension Side Panel when autofilling Greenhouse, Lever, and Ashby forms.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Notice Period</Label>
                  <Input
                    value={profile.autofillDefaults.noticePeriod}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        autofillDefaults: {
                          ...profile.autofillDefaults,
                          noticePeriod: e.target.value,
                        },
                      })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Current CTC</Label>
                  <Input
                    value={profile.autofillDefaults.currentCtc}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        autofillDefaults: {
                          ...profile.autofillDefaults,
                          currentCtc: e.target.value,
                        },
                      })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Expected CTC</Label>
                  <Input
                    value={profile.autofillDefaults.expectedCtc}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        autofillDefaults: {
                          ...profile.autofillDefaults,
                          expectedCtc: e.target.value,
                        },
                      })
                    }
                  />
                </div>
              </div>
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between rounded-lg border border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.45)] p-3.5">
                  <div>
                    <p className="text-sm font-medium text-[#F8FAFC]">Willing to relocate</p>
                    <p className="text-xs text-[#64748B]">
                      Bengaluru, Hyderabad, Mumbai, Pune, Delhi NCR
                    </p>
                  </div>
                  <Switch
                    checked={profile.autofillDefaults.willingToRelocate}
                    onCheckedChange={(checked) =>
                      setProfile({
                        ...profile,
                        autofillDefaults: {
                          ...profile.autofillDefaults,
                          willingToRelocate: checked,
                        },
                      })
                    }
                  />
                </div>
                <div className="flex items-center justify-between rounded-lg border border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.45)] p-3.5">
                  <div>
                    <p className="text-sm font-medium text-[#F8FAFC]">
                      Authorized to work in India
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Auto-answers sponsorship / eligibility questions
                    </p>
                  </div>
                  <Switch
                    checked={profile.autofillDefaults.workAuthorizationIndia}
                    onCheckedChange={(checked) =>
                      setProfile({
                        ...profile,
                        autofillDefaults: {
                          ...profile.autofillDefaults,
                          workAuthorizationIndia: checked,
                        },
                      })
                    }
                  />
                </div>
              </div>
            </div>
          ) : null}
        </section>
      </div>

      {/* Give 3, Get 3 Referral Card */}
      <div className="mt-8">
        <ReferralCard />
      </div>
    </div>
  );
}
