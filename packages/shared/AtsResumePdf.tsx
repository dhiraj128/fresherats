import React from 'react';
import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
} from '@react-pdf/renderer';
import type { MasterProfile, TailoredResume } from './types';

/**
 * Hard-locked ATS PDF Rules (Section 5 of FresherATS Blueprint):
 * - 100% Selectable Vector Text via @react-pdf/renderer (never html2canvas).
 * - Strict Single-Column Layout: no sidebars, no photos, no icons, no skill bars, no multi-column tables.
 * - Built-in Helvetica font family.
 * - Name: 16pt bold.
 * - Uppercase section headers: 10.5pt bold with 1pt bottom border.
 * - Body text: 9.5pt.
 * - Margins: 32pt.
 * - Standard headers: SUMMARY, EDUCATION, EXPERIENCE, PROJECTS, TECHNICAL SKILLS, CERTIFICATIONS.
 * - 1-page guarantee: caps bullets to 3 per entry and truncates defensively to fit Letter/A4 cleanly.
 */

const styles = StyleSheet.create({
  page: {
    fontFamily: 'Helvetica',
    fontSize: 9.5,
    lineHeight: 1.28,
    color: '#111827',
    backgroundColor: '#FFFFFF',
    paddingTop: 32,
    paddingBottom: 32,
    paddingLeft: 32,
    paddingRight: 32,
  },
  header: {
    marginBottom: 8,
    textAlign: 'center',
  },
  name: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 16,
    letterSpacing: 0.4,
    color: '#000000',
    marginBottom: 4,
  },
  contactLine: {
    fontSize: 8.8,
    color: '#374151',
    marginBottom: 1.5,
  },
  section: {
    marginTop: 7,
  },
  sectionHeader: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 10.5,
    letterSpacing: 0.6,
    color: '#000000',
    borderBottomWidth: 1,
    borderBottomColor: '#111827',
    borderBottomStyle: 'solid',
    paddingBottom: 1.5,
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  bodyText: {
    fontSize: 9.5,
    color: '#1F2937',
    textAlign: 'left',
  },
  entryBlock: {
    marginBottom: 5,
  },
  entryTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  entryTitle: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 9.5,
    color: '#000000',
    flexShrink: 1,
    paddingRight: 8,
  },
  entryMeta: {
    fontSize: 8.8,
    color: '#374151',
  },
  entrySubtitle: {
    fontFamily: 'Helvetica-Oblique',
    fontSize: 9,
    color: '#374151',
    marginBottom: 1.5,
  },
  bulletRow: {
    flexDirection: 'row',
    marginBottom: 1.5,
    paddingLeft: 6,
  },
  bulletMark: {
    width: 9,
    fontSize: 9.5,
    color: '#111827',
  },
  bulletText: {
    flex: 1,
    fontSize: 9.5,
    color: '#1F2937',
  },
  skillLine: {
    fontSize: 9.5,
    color: '#1F2937',
    marginBottom: 2,
  },
  skillLabel: {
    fontFamily: 'Helvetica-Bold',
    color: '#000000',
  },
  certLine: {
    fontSize: 9.5,
    color: '#1F2937',
    marginBottom: 1.8,
  },
});

function trimText(value: string, maxChars: number): string {
  const cleaned = value.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxChars) return cleaned;
  return `${cleaned.slice(0, maxChars - 1).trimEnd()}.`;
}

export interface AtsResumePdfProps {
  profile: MasterProfile;
  tailored: TailoredResume;
}

export const AtsResumePdf: React.FC<AtsResumePdfProps> = ({
  profile,
  tailored,
}) => {
  const { basics, education, certifications } = profile;
  const contactPrimary = [basics.location, basics.phone, basics.email]
    .filter((v) => Boolean(v && v.trim()))
    .join(' | ');
  const contactLinks = [basics.linkedin, basics.github, basics.portfolio]
    .filter((v) => Boolean(v && v.trim()))
    .map((u) => (u ?? '').replace(/^https?:\/\/(www\.)?/, ''))
    .join(' | ');

  const summary = trimText(tailored.summary || '', 260);
  const experiences = (tailored.selectedExperience || []).slice(0, 3);
  const projects = (tailored.selectedProjects || []).slice(0, 3);
  const langs = (tailored.prioritizedSkills?.languages || []).filter(Boolean);
  const frameworks = (tailored.prioritizedSkills?.frameworks || []).filter(Boolean);
  const tools = (tailored.prioritizedSkills?.tools || []).filter(Boolean);
  const certs = (certifications || []).slice(0, 4);
  const edu = (education || []).slice(0, 2);

  return (
    <Document
      title={`${basics.fullName || 'Candidate'} - Resume`}
      author={basics.fullName || 'FresherATS Candidate'}
      subject="ATS-Optimized 1-Page Fresher Resume"
      creator="FresherATS"
      producer="FresherATS (@react-pdf/renderer)"
    >
      <Page size="A4" style={styles.page} wrap={false}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.name}>{basics.fullName || 'Your Name'}</Text>
          {contactPrimary ? (
            <Text style={styles.contactLine}>{contactPrimary}</Text>
          ) : null}
          {contactLinks ? (
            <Text style={styles.contactLine}>{contactLinks}</Text>
          ) : null}
        </View>

        {/* SUMMARY */}
        {summary ? (
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>SUMMARY</Text>
            <Text style={styles.bodyText}>{summary}</Text>
          </View>
        ) : null}

        {/* EDUCATION */}
        {edu.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>EDUCATION</Text>
            {edu.map((item, idx) => (
              <View key={`edu-${idx}`} style={styles.entryBlock}>
                <View style={styles.entryTitleRow}>
                  <Text style={styles.entryTitle}>{item.institution}</Text>
                  <Text style={styles.entryMeta}>
                    {[item.startYear, item.endYear].filter(Boolean).join(' - ')}
                  </Text>
                </View>
                <View style={styles.entryTitleRow}>
                  <Text style={styles.entrySubtitle}>{item.degree}</Text>
                  {item.score ? (
                    <Text style={styles.entryMeta}>{item.score}</Text>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {/* EXPERIENCE */}
        {experiences.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>EXPERIENCE</Text>
            {experiences.map((exp, idx) => (
              <View key={`exp-${idx}`} style={styles.entryBlock}>
                <View style={styles.entryTitleRow}>
                  <Text style={styles.entryTitle}>
                    {exp.role} - {exp.company}
                  </Text>
                  <Text style={styles.entryMeta}>{exp.duration}</Text>
                </View>
                {exp.location ? (
                  <Text style={styles.entrySubtitle}>{exp.location}</Text>
                ) : null}
                {(exp.bullets || []).slice(0, 3).map((bullet, bIdx) => (
                  <View key={`exp-${idx}-b-${bIdx}`} style={styles.bulletRow}>
                    <Text style={styles.bulletMark}>-</Text>
                    <Text style={styles.bulletText}>
                      {trimText(bullet, 130)}
                    </Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        ) : null}

        {/* PROJECTS */}
        {projects.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>PROJECTS</Text>
            {projects.map((proj, idx) => (
              <View key={`proj-${idx}`} style={styles.entryBlock}>
                <View style={styles.entryTitleRow}>
                  <Text style={styles.entryTitle}>
                    {proj.name}
                    {proj.techStack && proj.techStack.length > 0
                      ? ` | ${proj.techStack.slice(0, 6).join(', ')}`
                      : ''}
                  </Text>
                  {proj.link ? (
                    <Text style={styles.entryMeta}>
                      {proj.link.replace(/^https?:\/\/(www\.)?/, '')}
                    </Text>
                  ) : null}
                </View>
                {(proj.bullets || []).slice(0, 3).map((bullet, bIdx) => (
                  <View key={`proj-${idx}-b-${bIdx}`} style={styles.bulletRow}>
                    <Text style={styles.bulletMark}>-</Text>
                    <Text style={styles.bulletText}>
                      {trimText(bullet, 130)}
                    </Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        ) : null}

        {/* TECHNICAL SKILLS */}
        {langs.length > 0 || frameworks.length > 0 || tools.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>TECHNICAL SKILLS</Text>
            {langs.length > 0 ? (
              <Text style={styles.skillLine}>
                <Text style={styles.skillLabel}>Languages: </Text>
                {langs.join(', ')}
              </Text>
            ) : null}
            {frameworks.length > 0 ? (
              <Text style={styles.skillLine}>
                <Text style={styles.skillLabel}>Frameworks & Libraries: </Text>
                {frameworks.join(', ')}
              </Text>
            ) : null}
            {tools.length > 0 ? (
              <Text style={styles.skillLine}>
                <Text style={styles.skillLabel}>Tools & Platforms: </Text>
                {tools.join(', ')}
              </Text>
            ) : null}
          </View>
        ) : null}

        {/* CERTIFICATIONS */}
        {certs.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>CERTIFICATIONS</Text>
            {certs.map((cert, idx) => (
              <Text key={`cert-${idx}`} style={styles.certLine}>
                - {cert.name}
                {cert.issuer ? ` — ${cert.issuer}` : ''}
                {cert.year ? ` (${cert.year})` : ''}
              </Text>
            ))}
          </View>
        ) : null}
      </Page>
    </Document>
  );
};

export default AtsResumePdf;
