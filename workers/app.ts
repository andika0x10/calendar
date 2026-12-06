import { createRequestHandler } from "react-router";
import { UserCalendarDO } from "./calendar-do";
import { handleScheduled } from "./cron";

export { UserCalendarDO };

const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE,
);

export default {
  async fetch(request: Request) {
    return requestHandler(request);
  },

  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(handleScheduled(controller, env));
  },
} satisfies ExportedHandler<Env>;
