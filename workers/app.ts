import { createRequestHandler } from "react-router";
import { UserCalendarDO } from "./calendar-do";
import { handleScheduled } from "./cron";

export { UserCalendarDO };

const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE,
);

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(request.url);

    // Route WebSocket sync connections directly to the owner's Durable Object
    if (url.pathname === "/ws") {
      const stub = env.USER_CALENDAR_DO.getByName("owner");
      return stub.fetch(request);
    }

    return requestHandler(request);
  },

  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(handleScheduled(controller, env));
  },
} satisfies ExportedHandler<Env>;
