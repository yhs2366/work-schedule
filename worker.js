
import { onRequestPost } from "./waterpark-github-final/functions/api/analyze-roster.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/analyze-roster") {
      if (request.method !== "POST") {
        return new Response("Method Not Allowed", { status: 405 });
      }

      return onRequestPost({ request, env });
    }

    return env.ASSETS.fetch(request);
  }
};
