export const DEFAULT_PROJECT = "bhoramdev";

export const PROJECTS = [
  {
    slug: "bhoramdev",
    name: "Bhoramdev Vidyapeeth Coaching Project",
    shortName: "Bhoramdev Vidyapeeth",
    tabLabel: "Bhoramdev",
    overviewText: "The BALCO Connect Bhoramdev Vidyapeeth Coaching Program, is a transformative educational initiative focused on empowering underprivileged youth, focusing on tribal and rural youth of Kawardha district through quality academic support, expert mentorship, competitive exam preparation, and holistic career guidance. The program strives to create equal learning opportunities while nurturing confidence, discipline, leadership, and aspirations among young learners, preparing them to contribute meaningfully to society and lead the state through public service careers, including various state government services and administrative roles.",
    location: "Kawardha",
    contactPhone: "+91 9243827757",
    contactEmail: "bhoramdev76@gmail.com",
    mapUrl: "https://maps.app.goo.gl/GFmR1dKkAMgv7jNf7"
  },
  {
    slug: "maniyari",
    name: "Maniyari Vidyapeeth Coaching Project",
    shortName: "Maniyari Vidyapeeth",
    tabLabel: "Maniyari",
    location: "Maniyari"
  },
  {
    slug: "korba",
    name: "Korba Coaching Project",
    shortName: "Korba Coaching",
    tabLabel: "Korba",
    location: "Korba"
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
