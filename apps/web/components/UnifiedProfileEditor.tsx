'use client';

import React, { useEffect, useState } from 'react';
import {
  Save,
  Loader2,
  CheckCircle2,
  AlertCircle,
  User,
  GraduationCap,
  Link2,
  Briefcase,
  X,
  Plus,
  FileText,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  getAllProfileSkills,
  type UnifiedMasterProfile,
} from '@/lib/career-types';
import { useUnifiedProfile } from '@/components/UnifiedProfileProvider';
import { useAuth } from '@/components/AuthProvider';

interface UnifiedProfileEditorProps {
  title?: string;
  subtitle?: string;
  onSaved?: (saved: UnifiedMasterProfile) => void;
}

export function UnifiedProfileEditor({
  title = 'Saved Autofill & Career Profile',
  subtitle = 'Save once — automatically powers Resume Studio, Outreach DMs & Emails, AI Mock Interviews, and Chrome Extension autofill.',
  onSaved,
}: UnifiedProfileEditorProps) {
  const { user, isConfigured, openAuthModal } = useAuth();
  const { profile, profileLoaded, savingProfile, saveProfile } = useUnifiedProfile();
  const [draft, setDraft] = useState<UnifiedMasterProfile>(profile);
  const [skillInput, setSkillInput] = useState('');
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (profile.basics.email || !user?.email) {
      setDraft(profile);
    } else {
      setDraft({
        ...profile,
        basics: { ...profile.basics, email: user.email },
      });
    }
  }, [profile, user?.email]);

  const edu = draft.education[0] ?? {
    degree: '',
    institution: '',
    startYear: '',
    endYear: '',
    score: '',
  };

  const updateEdu = (patch: Partial<typeof edu>) => {
    const nextEdu = [...draft.education];
    nextEdu[0] = { ...edu, ...patch };
    setDraft({ ...draft, education: nextEdu });
  };

  const coreSkills = getAllProfileSkills(draft);

  const handleAddSkill = () => {
    const incoming = skillInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!incoming.length) return;
    const existingSet = new Set(coreSkills.map((s) => s.toLowerCase()));
    const fresh = incoming.filter((s) => !existingSet.has(s.toLowerCase()));
    if (fresh.length) {
      setDraft({
        ...draft,
        skills: {
          ...draft.skills,
          tools: [...draft.skills.tools, ...fresh],
        },
      });
    }
    setSkillInput('');
  };

  const handleRemoveSkill = (skill: string) => {
    const target = skill.toLowerCase();
    setDraft({
      ...draft,
      skills: {
        languages: draft.skills.languages.filter((s) => s.toLowerCase() !== target),
        frameworks: draft.skills.frameworks.filter((s) => s.toLowerCase() !== target),
        tools: draft.skills.tools.filter((s) => s.toLowerCase() !== target),
      },
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (isConfigured && !user) {
      openAuthModal('/extension');
      return;
    }
    const res = await saveProfile(draft);
    if (res.ok) {
      setNotice({
        kind: 'ok',
        text: 'Saved! Synced across Resume Studio, Outreach, Interview Prep, and Extension Autofill.',
      });
      onSaved?.(draft);
    } else {
      setNotice({ kind: 'err', text: res.error || 'Could not save profile.' });
    }
  };

  if (!profileLoaded) {
    return (
      <div className="glass-surface flex items-center justify-center rounded-2xl p-10">
        <Loader2 className="h-5 w-5 animate-spin text-[#6366F1]" />
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSave}
      id="unified-autofill-profile"
      data-testid="unified-profile-editor"
      className="glass-surface scroll-mt-24 rounded-2xl border border-[rgba(99,102,241,0.3)] p-5 sm:p-7"
    >
      <div className="mb-6 flex flex-col justify-between gap-3 border-b border-[rgba(255,255,255,0.08)] pb-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-heading text-xl font-bold text-[#F8FAFC]">{title}</h2>
          <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">{subtitle}</p>
        </div>
        <Button
          type="submit"
          variant="gradient"
          size="default"
          disabled={savingProfile}
          data-testid="unified-profile-save-btn"
          className="shrink-0"
        >
          {savingProfile ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          {savingProfile ? 'Saving...' : 'Save Autofill Profile'}
        </Button>
      </div>

      {isConfigured && !user ? (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[rgba(99,102,241,0.35)] bg-[rgba(99,102,241,0.1)] px-4 py-3 text-xs">
          <span className="text-[#CBD5E1]">
            Sign in to save your unified profile to Supabase and sync it across every tool.
          </span>
          <Button type="button" variant="gradient" size="sm" onClick={() => openAuthModal('/extension')}>
            Sign In
          </Button>
        </div>
      ) : null}

      {notice ? (
        <div
          data-testid="unified-profile-notice"
          className={`mb-5 flex items-center gap-2 rounded-xl px-4 py-3 text-xs ${
            notice.kind === 'ok' ? 'pill-verified' : 'pill-trap'
          }`}
        >
          {notice.kind === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      ) : null}

      <div className="space-y-7">
        {/* Basics */}
        <div>
          <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#A78BFA]">
            <User className="h-3.5 w-3.5" /> Personal Details
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="up-fullName">Full Name</Label>
              <Input
                id="up-fullName"
                value={draft.basics.fullName}
                onChange={(e) =>
                  setDraft({ ...draft, basics: { ...draft.basics, fullName: e.target.value } })
                }
                placeholder="Aarav Sharma"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="up-email">Email</Label>
              <Input
                id="up-email"
                type="email"
                value={draft.basics.email}
                onChange={(e) =>
                  setDraft({ ...draft, basics: { ...draft.basics, email: e.target.value } })
                }
                placeholder="you@college.edu"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="up-phone">Phone</Label>
              <Input
                id="up-phone"
                value={draft.basics.phone}
                onChange={(e) =>
                  setDraft({ ...draft, basics: { ...draft.basics, phone: e.target.value } })
                }
                placeholder="+91 98765 43210"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="up-location">Current Location</Label>
              <Input
                id="up-location"
                value={draft.basics.location}
                onChange={(e) =>
                  setDraft({ ...draft, basics: { ...draft.basics, location: e.target.value } })
                }
                placeholder="Bengaluru, India"
              />
            </div>
          </div>
        </div>

        {/* Education & Role */}
        <div>
          <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#22D3EE]">
            <GraduationCap className="h-3.5 w-3.5" /> Education &amp; Target Role
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="up-college">College / University</Label>
              <Input
                id="up-college"
                value={edu.institution}
                onChange={(e) => updateEdu({ institution: e.target.value })}
                placeholder="NIT Patna / VIT Vellore"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="up-degree">Degree &amp; Branch</Label>
              <Input
                id="up-degree"
                value={edu.degree}
                onChange={(e) => updateEdu({ degree: e.target.value })}
                placeholder="B.Tech CSE"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="up-gradYear">Grad Year</Label>
                <Input
                  id="up-gradYear"
                  value={edu.endYear}
                  onChange={(e) => updateEdu({ endYear: e.target.value })}
                  placeholder="2026"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="up-cgpa">CGPA / %</Label>
                <Input
                  id="up-cgpa"
                  value={edu.score}
                  onChange={(e) => updateEdu({ score: e.target.value })}
                  placeholder="8.4 CGPA"
                />
              </div>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="up-targetRole">Primary Target Role</Label>
              <Input
                id="up-targetRole"
                value={draft.basics.targetRole ?? ''}
                onChange={(e) =>
                  setDraft({ ...draft, basics: { ...draft.basics, targetRole: e.target.value } })
                }
                placeholder="Software Engineer Intern / SDE 1 / Data Analyst"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="up-expLevel">Experience Level</Label>
              <select
                id="up-expLevel"
                value={draft.basics.experienceLevel || 'Fresher / 0-1 Yr'}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    basics: { ...draft.basics, experienceLevel: e.target.value },
                  })
                }
                className="dark-input h-10 w-full rounded-lg px-3 text-xs"
              >
                <option value="Fresher / 0-1 Yr" className="bg-[#090B14]">
                  Fresher / 0-1 Yr
                </option>
                <option value="Student / Intern" className="bg-[#090B14]">
                  Student / Intern
                </option>
                <option value="1-2 Yrs" className="bg-[#090B14]">
                  1-2 Yrs
                </option>
              </select>
            </div>
          </div>

          {/* Core Skills Tag Picker */}
          <div className="mt-4 space-y-2">
            <Label htmlFor="up-skill-input">Core Skills (tags)</Label>
            <div className="flex gap-2">
              <Input
                id="up-skill-input"
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSkill();
                  }
                }}
                placeholder="Add skill(s) e.g. React, Python, SQL"
              />
              <Button type="button" variant="outline" size="default" onClick={handleAddSkill}>
                <Plus className="h-4 w-4" />
                Add
              </Button>
            </div>
            {coreSkills.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {coreSkills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1 rounded-full border border-[rgba(34,211,238,0.3)] bg-[#06B6D4]/10 px-2.5 py-0.5 font-mono text-[11px] text-[#67E8F9]"
                  >
                    {skill}
                    <button
                      type="button"
                      onClick={() => handleRemoveSkill(skill)}
                      aria-label={`Remove ${skill}`}
                      className="text-[#94A3B8] hover:text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-[#64748B]">No skills added yet.</p>
            )}
          </div>
        </div>

        {/* Links */}
        <div>
          <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#34D399]">
            <Link2 className="h-3.5 w-3.5" /> Public Links
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="up-github">GitHub URL</Label>
              <Input
                id="up-github"
                value={draft.basics.github ?? ''}
                onChange={(e) =>
                  setDraft({ ...draft, basics: { ...draft.basics, github: e.target.value } })
                }
                placeholder="https://github.com/username"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="up-linkedin">LinkedIn URL</Label>
              <Input
                id="up-linkedin"
                value={draft.basics.linkedin ?? ''}
                onChange={(e) =>
                  setDraft({ ...draft, basics: { ...draft.basics, linkedin: e.target.value } })
                }
                placeholder="https://linkedin.com/in/username"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="up-portfolio">Portfolio URL</Label>
              <Input
                id="up-portfolio"
                value={draft.basics.portfolio ?? ''}
                onChange={(e) =>
                  setDraft({ ...draft, basics: { ...draft.basics, portfolio: e.target.value } })
                }
                placeholder="https://yourportfolio.dev"
              />
            </div>
          </div>
        </div>

        {/* Standard HR Answers */}
        <div>
          <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#FBBF24]">
            <Briefcase className="h-3.5 w-3.5" /> Standard HR &amp; Autofill Answers
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="up-notice">Notice Period / Availability</Label>
              <Input
                id="up-notice"
                value={draft.autofillDefaults.noticePeriod}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    autofillDefaults: {
                      ...draft.autofillDefaults,
                      noticePeriod: e.target.value,
                    },
                  })
                }
                placeholder="Immediate / 0 Days"
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.5)] px-3.5 py-2.5">
              <div>
                <p className="text-xs font-medium text-[#F8FAFC]">Work Auth (India)</p>
                <p className="text-[10px] text-[#64748B]">No sponsorship needed</p>
              </div>
              <Switch
                checked={draft.autofillDefaults.workAuthorizationIndia}
                onCheckedChange={(checked) =>
                  setDraft({
                    ...draft,
                    autofillDefaults: {
                      ...draft.autofillDefaults,
                      workAuthorizationIndia: checked,
                    },
                  })
                }
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.5)] px-3.5 py-2.5">
              <div>
                <p className="text-xs font-medium text-[#F8FAFC]">Willing to Relocate</p>
                <p className="text-[10px] text-[#64748B]">Pan-India / Hybrid</p>
              </div>
              <Switch
                checked={draft.autofillDefaults.willingToRelocate}
                onCheckedChange={(checked) =>
                  setDraft({
                    ...draft,
                    autofillDefaults: {
                      ...draft.autofillDefaults,
                      willingToRelocate: checked,
                    },
                  })
                }
              />
            </div>
          </div>

          <div className="mt-4 space-y-1.5">
            <Label htmlFor="up-selfIntro">
              Short Self-Intro (&ldquo;Tell me about yourself&rdquo;)
            </Label>
            <Textarea
              id="up-selfIntro"
              rows={3}
              value={draft.basics.selfIntro ?? ''}
              onChange={(e) =>
                setDraft({ ...draft, basics: { ...draft.basics, selfIntro: e.target.value } })
              }
              placeholder="Final-year B.Tech CSE student passionate about building scalable backend APIs and data tools..."
            />
          </div>
        </div>

        {/* Parsed Master Resume Preview */}
        {draft.basics.masterResumeText ? (
          <div className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(9,11,20,0.55)] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1]">
                <FileText className="h-3.5 w-3.5 text-[#22D3EE]" />
                Parsed Master Resume Text
              </span>
              <span className="font-mono text-[10px] text-[#64748B]">
                {draft.basics.masterResumeText.length.toLocaleString()} chars stored
              </span>
            </div>
            <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-[11px] leading-relaxed text-[#94A3B8]">
              {draft.basics.masterResumeText}
            </p>
          </div>
        ) : null}
      </div>
    </form>
  );
}
