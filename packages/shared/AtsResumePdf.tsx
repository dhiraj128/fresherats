import React from 'react';
import {
  Document,
  Font,
  Link,
  Page,
  Text,
  View,
  StyleSheet,
} from '@react-pdf/renderer';
import { computeAtsLayoutPlan, resolveTargetRoleTitle } from './ats-scorer';
import type { MasterProfile, TailoredResume } from './types';

// Prevent @react-pdf/renderer from splitting technical words with hyphens (e.g., Post-greSQL)
Font.registerHyphenationCallback((word) => [word]);

/**
 * Strict ATS-Safe Fresher PDF Architecture (@react-pdf/renderer):
 * - 100% selectable vector Helvetica text (no images, no icons, no sidebars, no tables).
 * - Line 1: Candidate Full Name (18pt Bold).
 * - Line 2: Dynamic Target Role Title (11pt Semibold — NEVER omitted).
 * - Line 3: Single-line contact bar separated by ` | ` with clickable LinkedIn/GitHub/Portfolio URLs.
 * - Smart Fresher Section Order:
 *     1) PROFESSIONAL SUMMARY
 *     2) TECHNICAL SKILLS
 *     3) EXPERIENCE (auto-hidden when empty; single-line Role — Company, Location left | Dates right)
 *     4) PROJECTS
 *     5) EDUCATION (auto-drops secondary Class X/XII whole when needed for 1-page fit)
 *     6) CERTIFICATIONS (compact 1-line entries inside bottom margin)
 * - ZERO mid-word truncation and deterministic 1-page Auto-Fit Controller.
 */

function normalizeHref(raw?: string): string {
  const clean = (raw || '').trim();
  if (!clean) return '';
  return /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
}

function cleanDisplayUrl(raw?: string): string {
  return (raw || '')
    .trim()
    .replace(/^https?:\/\/(www\.)?/i, '')
    .replace(/\/$/, '');
}

export interface AtsResumePdfProps {
  profile: MasterProfile;
  tailored: TailoredResume;
  targetRoleTitle?: string;
}

export const AtsResumePdf: React.FC<AtsResumePdfProps> = ({
  profile,
  tailored,
  targetRoleTitle,
}) => {
  const plan = computeAtsLayoutPlan(profile, tailored);
  const { basics } = profile;

  const resolvedRole = resolveTargetRoleTitle(
    targetRoleTitle || tailored.targetRoleTitle,
    null,
    basics.targetRole
  );

  const styles = StyleSheet.create({
    page: {
      fontFamily: 'Helvetica',
      fontSize: plan.fontSize,
      lineHeight: plan.lineHeight,
      color: '#111827',
      backgroundColor: '#FFFFFF',
      paddingTop: plan.paddingY,
      paddingBottom: plan.paddingY,
      paddingLeft: plan.paddingX,
      paddingRight: plan.paddingX,
    },
    header: {
      textAlign: 'center',
      marginBottom: plan.sectionGap + 2,
    },
    name: {
      fontFamily: 'Helvetica-Bold',
      fontSize: plan.nameSize,
      lineHeight: 1.22,
      letterSpacing: 0.3,
      color: '#000000',
      marginBottom: 4,
    },
    roleSubtitle: {
      fontFamily: 'Helvetica-Bold',
      fontSize: plan.roleSize,
      lineHeight: 1.28,
      color: '#1F2937',
      marginBottom: 5,
      letterSpacing: 0.2,
    },
    contactBar: {
      flexDirection: 'column',
      alignItems: 'center',
      gap: 1.5,
      lineHeight: 1.25,
      fontSize: Math.max(8, plan.fontSize - 0.8),
      color: '#374151',
    },
    contactRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      alignItems: 'center',
    },
    contactLink: {
      color: '#1E3A8A',
      textDecoration: 'none',
    },
    contactSep: {
      color: '#6B7280',
      marginHorizontal: 3.5,
    },
    section: {
      marginTop: plan.sectionGap,
    },
    sectionHeader: {
      fontFamily: 'Helvetica-Bold',
      fontSize: plan.sectionHeaderSize,
      letterSpacing: 0.55,
      color: '#000000',
      borderBottomWidth: 0.75,
      borderBottomColor: '#111827',
      borderBottomStyle: 'solid',
      paddingBottom: 1.5,
      marginBottom: 3.5,
      textTransform: 'uppercase',
    },
    bodyText: {
      fontSize: plan.fontSize,
      color: '#1F2937',
      textAlign: 'left',
    },
    entryBlock: {
      marginBottom: plan.entryGap,
    },
    entryTitleRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      marginBottom: 1.2,
    },
    entryTitle: {
      fontFamily: 'Helvetica-Bold',
      fontSize: plan.fontSize,
      color: '#000000',
      flexShrink: 1,
      paddingRight: 8,
    },
    entryTitleRegular: {
      fontFamily: 'Helvetica',
      fontWeight: 'normal',
      color: '#374151',
    },
    entryDate: {
      fontFamily: 'Helvetica',
      fontSize: Math.max(8, plan.fontSize - 0.5),
      color: '#374151',
      flexShrink: 0,
    },
    entrySubtitleRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      marginBottom: 1,
    },
    entrySubtitle: {
      fontFamily: 'Helvetica-Oblique',
      fontSize: Math.max(8.2, plan.fontSize - 0.4),
      color: '#374151',
      flexShrink: 1,
      paddingRight: 8,
    },
    bulletRow: {
      flexDirection: 'row',
      marginBottom: 1.4,
      paddingLeft: 5,
    },
    bulletMark: {
      width: 9,
      fontSize: plan.fontSize,
      color: '#111827',
    },
    bulletText: {
      flex: 1,
      fontSize: plan.fontSize,
      color: '#1F2937',
    },
    skillLine: {
      fontSize: plan.fontSize,
      color: '#1F2937',
      marginBottom: 1.8,
    },
    skillLabel: {
      fontFamily: 'Helvetica-Bold',
      color: '#000000',
    },
    certLine: {
      fontSize: Math.max(8.3, plan.fontSize - 0.2),
      color: '#1F2937',
      marginBottom: 1.5,
    },
    certTitle: {
      fontFamily: 'Helvetica-Bold',
      color: '#000000',
    },
    projectLink: {
      fontSize: Math.max(8, plan.fontSize - 0.7),
      color: '#1E3A8A',
      textDecoration: 'none',
      flexShrink: 0,
      paddingLeft: 10,
    },
  });

  // Two balanced contact rows — never leaves a dangling trailing `|` on wrap
  const contactPrimary: Array<{ label: string; href?: string }> = [];
  if (basics.phone?.trim()) contactPrimary.push({ label: basics.phone.trim() });
  if (basics.email?.trim()) {
    contactPrimary.push({
      label: basics.email.trim(),
      href: `mailto:${basics.email.trim()}`,
    });
  }
  if (basics.location?.trim()) contactPrimary.push({ label: basics.location.trim() });

  const contactLinks: Array<{ label: string; href?: string }> = [];
  if (basics.linkedin?.trim()) {
    contactLinks.push({
      label: cleanDisplayUrl(basics.linkedin),
      href: normalizeHref(basics.linkedin),
    });
  }
  if (basics.github?.trim()) {
    contactLinks.push({
      label: cleanDisplayUrl(basics.github),
      href: normalizeHref(basics.github),
    });
  }
  if (basics.portfolio?.trim()) {
    contactLinks.push({
      label: cleanDisplayUrl(basics.portfolio),
      href: normalizeHref(basics.portfolio),
    });
  }

  const langs = (tailored.prioritizedSkills?.languages || []).filter(Boolean);
  const frameworks = (tailored.prioritizedSkills?.frameworks || []).filter(Boolean);
  const tools = (tailored.prioritizedSkills?.tools || []).filter(Boolean);

  return (
    <Document
      title={`${basics.fullName || 'Candidate'} - ${resolvedRole}`}
      author={basics.fullName || 'FresherATS Candidate'}
      subject={`ATS-Optimized 1-Page Fresher Resume — ${resolvedRole}`}
      creator="FresherATS"
      producer="FresherATS (@react-pdf/renderer)"
    >
      <Page size="A4" style={styles.page} wrap={false}>
        {/* Header: Name (18pt Bold) + Dynamic Target Role Title (11pt) + Contact Bar */}
        <View style={styles.header}>
          <Text style={styles.name}>{basics.fullName || 'Your Name'}</Text>
          <Text style={styles.roleSubtitle}>{resolvedRole}</Text>
          <View style={styles.contactBar}>
            {contactPrimary.length > 0 ? (
              <View style={styles.contactRow}>
                {contactPrimary.map((item, idx) => (
                  <React.Fragment key={`cp-${idx}`}>
                    {idx > 0 ? <Text style={styles.contactSep}>|</Text> : null}
                    {item.href ? (
                      <Link src={item.href} style={styles.contactLink}>
                        {item.label}
                      </Link>
                    ) : (
                      <Text>{item.label}</Text>
                    )}
                  </React.Fragment>
                ))}
              </View>
            ) : null}
            {contactLinks.length > 0 ? (
              <View style={styles.contactRow}>
                {contactLinks.map((item, idx) => (
                  <React.Fragment key={`cl-${idx}`}>
                    {idx > 0 ? <Text style={styles.contactSep}>|</Text> : null}
                    {item.href ? (
                      <Link src={item.href} style={styles.contactLink}>
                        {item.label}
                      </Link>
                    ) : (
                      <Text>{item.label}</Text>
                    )}
                  </React.Fragment>
                ))}
              </View>
            ) : null}
          </View>
        </View>

        {/* 1) PROFESSIONAL SUMMARY */}
        {plan.summary ? (
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>PROFESSIONAL SUMMARY</Text>
            <Text style={styles.bodyText}>{plan.summary}</Text>
          </View>
        ) : null}

        {/* 2) TECHNICAL SKILLS */}
        {langs.length > 0 || frameworks.length > 0 || tools.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>TECHNICAL SKILLS</Text>
            {langs.length > 0 ? (
              <Text style={styles.skillLine}>
                <Text style={styles.skillLabel}>Programming &amp; Databases: </Text>
                {langs.join(', ')}
              </Text>
            ) : null}
            {frameworks.length > 0 ? (
              <Text style={styles.skillLine}>
                <Text style={styles.skillLabel}>Frameworks &amp; Libraries: </Text>
                {frameworks.join(', ')}
              </Text>
            ) : null}
            {tools.length > 0 ? (
              <Text style={styles.skillLine}>
                <Text style={styles.skillLabel}>BI, Cloud &amp; Tools: </Text>
                {tools.join(', ')}
              </Text>
            ) : null}
          </View>
        ) : null}

        {/* 3) EXPERIENCE (auto-hidden if empty) */}
        {plan.experiences.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>EXPERIENCE</Text>
            {plan.experiences.map((exp, idx) => (
              <View key={`exp-${idx}`} style={styles.entryBlock}>
                <View style={styles.entryTitleRow}>
                  <Text style={styles.entryTitle}>
                    {exp.role} — {exp.company}
                    {exp.location ? (
                      <Text style={styles.entryTitleRegular}>, {exp.location}</Text>
                    ) : null}
                  </Text>
                  <Text style={styles.entryDate}>{exp.duration}</Text>
                </View>
                {exp.bullets.map((bullet, bIdx) => (
                  <View key={`exp-${idx}-b-${bIdx}`} style={styles.bulletRow}>
                    <Text style={styles.bulletMark}>•</Text>
                    <Text style={styles.bulletText}>{bullet}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        ) : null}

        {/* 4) PROJECTS */}
        {plan.projects.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>PROJECTS</Text>
            {plan.projects.map((proj, idx) => (
              <View key={`proj-${idx}`} style={styles.entryBlock}>
                <View style={styles.entryTitleRow}>
                  <Text style={styles.entryTitle}>
                    {proj.name}
                    {proj.techStack && proj.techStack.length > 0 ? (
                      <Text style={styles.entryTitleRegular}>
                        {' '}
                        | {proj.techStack.slice(0, 6).join(', ')}
                      </Text>
                    ) : null}
                  </Text>
                  {proj.link ? (
                    <Link src={normalizeHref(proj.link)} style={styles.projectLink}>
                      {/github\.com/i.test(proj.link) ? 'GitHub' : 'Live Link'}
                    </Link>
                  ) : null}
                </View>
                {proj.bullets.map((bullet, bIdx) => (
                  <View key={`proj-${idx}-b-${bIdx}`} style={styles.bulletRow}>
                    <Text style={styles.bulletMark}>•</Text>
                    <Text style={styles.bulletText}>{bullet}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        ) : null}

        {/* 5) EDUCATION */}
        {plan.education.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>EDUCATION</Text>
            {plan.education.map((item, idx) => (
              <View key={`edu-${idx}`} style={styles.entryBlock}>
                <View style={styles.entryTitleRow}>
                  <Text style={styles.entryTitle}>{item.institution}</Text>
                  <Text style={styles.entryDate}>
                    {[item.startYear, item.endYear].filter(Boolean).join(' – ')}
                  </Text>
                </View>
                <View style={styles.entrySubtitleRow}>
                  <Text style={styles.entrySubtitle}>{item.degree}</Text>
                  {item.score ? (
                    <Text style={styles.entryDate}>{item.score}</Text>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {/* 6) CERTIFICATIONS (guaranteed inside bottom margin) */}
        {plan.certifications.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>CERTIFICATIONS</Text>
            {plan.certifications.map((cert, idx) => (
              <Text key={`cert-${idx}`} style={styles.certLine}>
                <Text style={styles.certTitle}>{cert.name}</Text>
                {cert.issuer ? ` (${cert.issuer}${cert.year ? `, ${cert.year}` : ''})` : ''}
                {cert.focus ? `: ${cert.focus}` : ''}
              </Text>
            ))}
          </View>
        ) : null}
      </Page>
    </Document>
  );
};

export default AtsResumePdf;
