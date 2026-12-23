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

  next();
}
