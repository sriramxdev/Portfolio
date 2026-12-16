import homeData from '../data/home.json';
import careerData from '../data/career.json';
import certificationsData from '../data/certifications.json';
import techData from '../data/tech.json';
import projectsData from '../data/projects.json';
import otherProjectsData from '../data/other-projects.json';

const SITE_URL = 'https://sriramxdev.me';
const PERSON_ID = `${SITE_URL}/#person`;
const WEBSITE_ID = `${SITE_URL}/#website`;

/**
 * Converts dates like "21 Aug 2026" to ISO "2026-08-21" for Schema.org validity fields.
 */
function toIsoDate(raw: string): string | undefined {
  const cleaned = raw.trim();
  if (!cleaned || /present|ongoing|current/i.test(cleaned)) return undefined;
  const parsed = new Date(`${cleaned} UTC`);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString().split('T')[0];
}

function parsePeriodRange(period?: string): { validFrom?: string; expires?: string } {
  if (!period) return {};
  const parts = period.split(/\s*-\s*/);
  if (parts.length !== 2) return {};
  return {
    validFrom: toIsoDate(parts[0]),
    expires: toIsoDate(parts[1]),
  };
}

/**
 * Aggregates unique skills from tech.json, career.json, and certifications.json.
 */
function buildKnowsAbout(): string[] {
  const skillSet = new Set<string>();

  // 1. tech.json -> categories[].skills[].name
  for (const category of techData.categories ?? []) {
    for (const skill of category.skills ?? []) {
      if (skill.name?.trim()) {
        skillSet.add(skill.name.trim());
      }
    }
  }

  // 2. career.json -> skills[]
  for (const item of careerData ?? []) {
    for (const skill of item.skills ?? []) {
      if (skill?.trim()) {
        skillSet.add(skill.trim());
      }
    }
  }

  // 3. certifications.json -> details[]
  for (const cert of certificationsData ?? []) {
    for (const detail of cert.details ?? []) {
      if (detail?.trim()) {
        skillSet.add(detail.trim());
      }
    }
  }

  return Array.from(skillSet);
}

/**
 * Separates educational entries ("type": "Student") from future work entries in career.json.
 */
function buildCareerEntities() {
  const alumniOf: Array<Record<string, unknown>> = [];
  const worksFor: Array<Record<string, unknown>> = [];

  for (const entry of careerData ?? []) {
    if (!entry.company?.trim()) continue;

    const isEducation =
      entry.type?.toLowerCase() === 'student' ||
      /b\.?tech|m\.?tech|b\.?sc|m\.?sc|university|college|institute/i.test(
        `${entry.company} ${entry.role ?? ''}`
      );

    if (isEducation) {
      alumniOf.push({
        '@type': 'CollegeOrUniversity',
        name: entry.company.trim(),
      });
    } else {
      worksFor.push({
        '@type': 'Organization',
        name: entry.company.trim(),
      });
    }
  }

  return { alumniOf, worksFor };
}

/**
 * Maps certifications.json to EducationalOccupationalCredential entities.
 */
function buildCredentials() {
  return (certificationsData ?? []).map((cert) => {
    const { validFrom, expires } = parsePeriodRange(cert.period);
    const hasValidLink =
      typeof cert.link === 'string' &&
      cert.link.trim() !== '' &&
      cert.link !== '#';

    return {
      '@type': 'EducationalOccupationalCredential',
      name: cert.title,
      description: cert.summary,
      credentialCategory: 'certification',
      recognizedBy: {
        '@type': 'Organization',
        name: cert.issuer,
      },
      ...(validFrom ? { validFrom } : {}),
      ...(expires ? { expires } : {}),
      ...(hasValidLink ? { url: cert.link } : {}),
      ...(Array.isArray(cert.details) && cert.details.length > 0
        ? { about: cert.details }
        : {}),
    };
  });
}

/**
 * Combines projects.json and other-projects.json into an ordered ItemList.
 */
function buildProjectList() {
  const allProjects = [
    ...(projectsData ?? []),
    ...(otherProjectsData ?? []),
  ];

  return allProjects.map((project, index) => {
    const rawLink = project.link?.trim() ?? '';
    const isValidUrl =
      rawLink !== '' &&
      rawLink !== '#' &&
      !rawLink.includes('your-username');

    const isGitRepo =
      isValidUrl && /github\.com|gitlab\.com|codeberg\.org/i.test(rawLink);

    return {
      '@type': 'ListItem',
      position: index + 1,
      item: {
        '@type': 'SoftwareSourceCode',
        name: project.title,
        description: project.description,
        applicationCategory: project.category || 'SoftwareApplication',
        ...(Array.isArray(project.platforms) && project.platforms.length > 0
          ? { operatingSystem: project.platforms.join(', ') }
          : {}),
        ...(Array.isArray(project.tech) && project.tech.length > 0
          ? { programmingLanguage: project.tech }
          : {}),
        author: { '@id': PERSON_ID },
        ...(isValidUrl ? { url: rawLink } : {}),
        ...(isGitRepo ? { codeRepository: rawLink } : {}),
      },
    };
  });
}

export function buildJsonLdGraph() {
  const socials = homeData.socials ?? [];

  const sameAs = socials
    .map((s) => s.url?.trim())
    .filter(
      (url): url is string =>
        Boolean(url) && url !== '#' && !url.startsWith('mailto:')
    );

  const emailEntry = socials.find((s) => s.url?.startsWith('mailto:'));
  const email = emailEntry
    ? emailEntry.url.replace(/^mailto:/i, '').trim()
    : undefined;

  const { alumniOf, worksFor } = buildCareerEntities();
  const knowsAbout = buildKnowsAbout();
  const hasCredential = buildCredentials();
  const itemListElement = buildProjectList();

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': WEBSITE_ID,
        url: SITE_URL,
        name: homeData.webpageTitle || `${homeData.name} - Portfolio`,
        description: homeData.intro,
        author: { '@id': PERSON_ID },
        inLanguage: 'en',
      },
      {
        '@type': 'ProfilePage',
        '@id': `${SITE_URL}/#profilepage`,
        url: SITE_URL,
        name: homeData.webpageTitle || `${homeData.name} - Portfolio`,
        isPartOf: { '@id': WEBSITE_ID },
        mainEntity: { '@id': PERSON_ID },
      },
      {
        '@type': 'Person',
        '@id': PERSON_ID,
        name: homeData.name,
        alternateName: 'sriramxdev',
        url: SITE_URL,
        image: `${SITE_URL}/og-image.png`,
        jobTitle: 'Software & AI/ML Engineer',
        description: homeData.intro,
        ...(email ? { email } : {}),
        ...(alumniOf.length > 0 ? { alumniOf } : {}),
        ...(worksFor.length > 0 ? { worksFor } : {}),
        ...(knowsAbout.length > 0 ? { knowsAbout } : {}),
        ...(hasCredential.length > 0 ? { hasCredential } : {}),
        ...(sameAs.length > 0 ? { sameAs } : {}),
      },
      ...(itemListElement.length > 0
        ? [
            {
              '@type': 'ItemList',
              '@id': `${SITE_URL}/#projects`,
              name: 'Engineering Projects & Open-Source Software',
              numberOfItems: itemListElement.length,
              itemListElement,
            },
          ]
        : []),
    ],
  };
}