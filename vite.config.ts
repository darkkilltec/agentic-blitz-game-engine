import { defineConfig, loadEnv, type Plugin } from "vite";

// POST /api/edit — the AI editing loop. Runs inside the dev server so the
// API key never reaches the client bundle. See server/edit.mjs for the flow.
function editApiPlugin(env: Record<string, string>): Plugin {
  return {
    name: "blitz-edit-api",
    configureServer(server) {
      server.middlewares.use("/api/edit", (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end(JSON.stringify({ ok: false, errors: ["POST only"] }));
          return;
        }
        let body = "";
        req.on("data", (chunk) => (body += chunk));
        req.on("end", async () => {
          res.setHeader("content-type", "application/json");
          try {
            const { world, intent } = JSON.parse(body || "{}");
            const { performEdit } = await import("./server/edit.mjs");
            const result = await performEdit({
              root: server.config.root,
              world,
              intent,
              apiKey: env.ANTHROPIC_API_KEY,
            });
            res.statusCode = 200;
            res.end(JSON.stringify(result));
          } catch (exc) {
            res.statusCode = 200;
            res.end(
              JSON.stringify({ ok: false, errors: [`Edit failed: ${(exc as Error).message}`] })
            );
          }
        });
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  for (const key of ["EDIT_MODEL", "EDIT_PROVIDER", "OLLAMA_URL"]) {
    if (env[key]) process.env[key] = env[key];
  }
  return {
    plugins: [editApiPlugin(env)],
  };
});
