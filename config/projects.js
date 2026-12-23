export const DEFAULT_PROJECT = "bhoramdev";

export const PROJECTS = [
  {
    slug: "bhoramdev",
    name: "Bhoramdev Vidyapeeth Coaching Project",
    shortName: "Bhoramdev Vidyapeeth",
    tabLabel: "Bhoramdev"
  },
  {
    slug: "maniyari",
    name: "Maniyari Vidyapeeth Coaching Project",
    shortName: "Maniyari Vidyapeeth",
    tabLabel: "Maniyari"
  },
  {
    slug: "korba",
    name: "Korba Coaching Project",
    shortName: "Korba Coaching",
    tabLabel: "Korba"
  }
];

export const PROJECT_SLUGS = PROJECTS.map((p) => p.slug);

export function isValidProject(slug) {
  return PROJECT_SLUGS.includes(String(slug || "").toLowerCase());
}

export function getProject(slug) {
  const normalized = String(slug || "").toLowerCase();
  return PROJECTS.find((p) => p.slug === normalized) || PROJECTS[0];
}

export function buildProjectFilter(slug) {
  const normalized = isValidProject(slug) ? String(slug).toLowerCase() : DEFAULT_PROJECT;
  if (normalized === DEFAULT_PROJECT) {
    return {
      $or: [
        { project: DEFAULT_PROJECT },
        { project: { $exists: false } },
        { project: null }
      ]
    };
  }
  return { project: normalized };
}
