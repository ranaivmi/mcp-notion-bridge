import express from "express";
import bodyParser from "body-parser";
import { spawn } from "child_process";

const app = express();
app.use(bodyParser.json({ limit: "2mb" }));

let nextId = 1;
const pending = new Map();

// On prépare les headers pour le serveur MCP Notion
const headers =
  process.env.OPENAPI_MCP_HEADERS ||
  JSON.stringify({
    Authorization: `Bearer ${process.env.INTERNAL_INTEGRATION_TOKEN}`,
    "Notion-Version": "2022-06-28",
  });

// On démarre le serveur MCP Notion en STDIO via le VRAI package officiel
function startNotionProc() {
  console.log("Starting Notion MCP server...");
  const notionProc = spawn("npx", ["-y", "@notionhq/notion-mcp-server"], {
    stdio: ["pipe", "pipe", "inherit"],
    env: {
      ...process.env,
      OPENAPI_MCP_HEADERS: headers,
    },
  });

  notionProc.on("exit", (code) => {
    console.error("Notion MCP server exited with code", code);
    // Tu peux choisir ici de redémarrer ou non automatiquement
    // Pour l'instant on arrête tout si ça plante
    process.exit(1);
  });

  let buffer = "";
  notionProc.stdout.on("data", (chunk) => {
    buffer += chunk.toString("utf8");
    let index;
    while ((index = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, index).trim();
      buffer = buffer.slice(index + 1);
      if (!line) continue;
      try {
        const msg = JSON.parse(line);
        if (msg.id && pending.has(msg.id)) {
          const res = pending.get(msg.id);
          pending.delete(msg.id);
          res.json(msg);
        } else {
          console.log("Unmatched MCP message:", msg);
        }
      } catch (e) {
        console.error("Error parsing MCP response:", e, line);
      }
    }
  });

  return notionProc;
}

const notionProc = startNotionProc();

// Endpoint HTTP pour envoyer une requête MCP brute
app.post("/mcp", (req, res) => {
  const id = nextId++;
  const mcpMessage = {
    ...req.body,
    id,
  };

  pending.set(id, res);
  notionProc.stdin.write(JSON.stringify(mcpMessage) + "\n");
});

const port = process.env.PORT || 8001;
app.listen(port, () => {
  console.log(`MCP HTTP bridge listening on port ${port}`);
});

