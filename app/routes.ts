import { type RouteConfig, index, layout, route } from "@react-router/dev/routes";

export default [
  route("login", "routes/login.tsx"),
  route("signup", "routes/signup.tsx"),
  route("logout", "routes/logout.tsx"),

  route("api/entries", "routes/api.entries.ts"),
  route("api/test-email", "routes/api.test-email.ts"),

  layout("routes/calendar-layout.tsx", [
    index("routes/home.tsx"),
    route("week", "routes/week.tsx"),
    route("month", "routes/month.tsx"),
    route("year", "routes/year.tsx"),
    route("settings", "routes/settings.tsx"),
  ]),
] satisfies RouteConfig;
