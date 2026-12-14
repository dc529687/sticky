export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    try {
      const response = await env.ASSETS.fetch(request);
      const headers = new Headers(response.headers);
      headers.set("X-Content-Type-Options", "nosniff");
      headers.set("Referrer-Policy", "no-referrer");

      console.log(
        JSON.stringify({
          message: "served asset",
          method: request.method,
          path: url.pathname,
          status: response.status,
        })
      );

      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    } catch (error) {
      console.error(
        JSON.stringify({
          message: "request failed",
          method: request.method,
          path: url.pathname,
          error: error instanceof Error ? error.message : String(error),
        })
      );

      return new Response("Internal Server Error", { status: 500 });
    }
  },
};
