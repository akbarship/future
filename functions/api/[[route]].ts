import { app, type Env } from "../../server/app";

// Hono 5 has no Pages adapter; pass the Pages context through as an ExecutionContext.
export const onRequest: PagesFunction<Env> = (ctx) =>
  app.fetch(ctx.request, ctx.env, {
    waitUntil: ctx.waitUntil.bind(ctx),
    passThroughOnException: ctx.passThroughOnException.bind(ctx),
    props: {},
  } as unknown as ExecutionContext);
