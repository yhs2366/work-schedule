export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname === "/api/check-key") {
      return Response.json({
        keyExists: Boolean(env.GEMINI_API_KEY),
        keyLength: env.GEMINI_API_KEY?.length || 0
      });
    }

    return env.ASSETS.fetch(request);
  }
};
