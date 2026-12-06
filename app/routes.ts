import { type RouteConfig, index, layout, route } from "@react-router/dev/routes";

export default [
  route("login", "routes/login.tsx"),
  route("logout", "routes/logout.tsx"),

  route("api/events", "routes/api.events.ts"),
  route("api/tasks", "routes/api.tasks.ts"),
  route("api/calendars", "routes/api.calendars.ts"),
  route("api/ics/export", "routes/api.ics.export.ts"),
  route("api/ics/import", "routes/api.ics.import.ts"),
  route("api/test-email", "routes/api.test-email.ts"),

  layout("routes/calendar-layout.tsx", [
    index("routes/home.tsx"),
    route("week", "routes/week.tsx"),
    route("day", "routes/day.tsx"),
    route("month", "routes/month.tsx"),
    route("schedule", "routes/schedule.tsx"),
    route("year", "routes/year.tsx"),
    route("tasks", "routes/tasks.tsx"),
    route("settings", "routes/settings.tsx"),
  ]),
] satisfies RouteConfig;
