
import { onRequest } from "./waterpark-github-final/functions/api/analyze-roster.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/analyze-roster") {
      return onRequest({ request, env });
    }

    return env.ASSETS.fetch(request);
  }
};
