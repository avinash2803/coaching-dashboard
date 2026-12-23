import {
  DEFAULT_PROJECT,
  PROJECTS,
  getProject,
  isValidProject,
  buildProjectFilter
} from "../config/projects.js";

export default function projectContext(req, res, next) {
  let slug = DEFAULT_PROJECT;

  const user = req.session?.user;
  const queryProject = req.query?.project;
  const pathSegment = (req.path || "").split("/").filter(Boolean)[0];

  if (queryProject && isValidProject(queryProject)) {
    if (user && user.role === "admin" && user.project && user.project !== "all") {
      slug = isValidProject(user.project) ? user.project : DEFAULT_PROJECT;
    } else {
      slug = String(queryProject).toLowerCase();
      if (req.session) req.session.activeProject = slug;
    }
  } else if (pathSegment && isValidProject(pathSegment)) {
    slug = pathSegment.toLowerCase();
    if (req.session) req.session.activeProject = slug;
  } else if (req.session?.activeProject && isValidProject(req.session.activeProject)) {
    slug = req.session.activeProject;
  } else if (user?.project && isValidProject(user.project)) {
    slug = user.project;
  }

  req.project = getProject(slug);
  req.projectSlug = req.project.slug;
  req.projectFilter = buildProjectFilter(req.project.slug);

  res.locals.projects = PROJECTS;
  res.locals.currentProject = req.project;
  res.locals.currentProjectSlug = req.project.slug;
  res.locals.isSuperAdmin = Boolean(user && user.role === "superadmin");
  const ACADEMIC_YEARS = [
    { value: "2025-26", label: "2025-26 (Year 1)" },
    { value: "2026-27", label: "2026-27 (Year 2)" },
    { value: "2027-28", label: "2027-28 (Year 3)" },
    { value: "2028-29", label: "2028-29 (Year 4)" },
    { value: "all", label: "All Years" }
  ];
  const VALID_YEARS = ACADEMIC_YEARS.map((y) => y.value);
  let activeYear = "2025-26";
  const queryYear = req.query?.year ? String(req.query.year).trim() : "";
  if (queryYear && VALID_YEARS.includes(queryYear)) {
    activeYear = queryYear;
    if (req.session) req.session.activeYear = activeYear;
  } else if (req.session?.activeYear && VALID_YEARS.includes(req.session.activeYear)) {
    activeYear = req.session.activeYear;
  }
  req.selectedYear = activeYear;
  res.locals.selectedYear = activeYear;
  res.locals.academicYears = ACADEMIC_YEARS;

  next();
}
