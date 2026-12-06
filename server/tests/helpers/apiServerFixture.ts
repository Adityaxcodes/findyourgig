import path from "node:path";
import { spawn, type ChildProcess } from "node:child_process";

export interface ApiServerHandle {
  baseUrl: string;
  stop: () => Promise<void>;
}

export async function startTestApiServer(port = 5101): Promise<ApiServerHandle> {
  const serverDir = path.resolve(__dirname, "..", "..");
  const baseUrl = `http://127.0.0.1:${port}`;

  const child: ChildProcess = spawn("npx", ["tsx", "src/index.ts"], {
    cwd: serverDir,
    env: {
      ...process.env,
      PORT: String(port),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  const start = Date.now();
  const timeoutMs = 15000;
  let ready = false;

  while (Date.now() - start < timeoutMs) {
    if (child.exitCode !== null) {
      throw new Error(`Test API server exited prematurely with code ${child.exitCode}`);
    }
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) {
        ready = true;
        break;
      }
    } catch {
      // Server not listening yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }

  if (!ready) {
    child.kill("SIGKILL");
    throw new Error(`Test API server did not become healthy within ${timeoutMs}ms`);
  }

  return {
    baseUrl,
    stop: async () => {
      if (child.exitCode === null) {
        child.kill("SIGTERM");
        await new Promise<void>((resolve) => {
          const t = setTimeout(() => {
            if (child.exitCode === null) child.kill("SIGKILL");
            resolve();
          }, 3000);
          child.once("exit", () => {
            clearTimeout(t);
            resolve();
          });
        });
      }
    },
  };
}

export async function apiFetch(
  baseUrl: string,
  routePath: string,
  init: RequestInit = {},
  token?: string
): Promise<{ status: number; json: Record<string, unknown> }> {
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${baseUrl}${routePath}`, {
    ...init,
    headers,
  });

  let json: Record<string, unknown> = {};
  try {
    json = (await res.json()) as Record<string, unknown>;
  } catch {
    json = {};
  }

  return { status: res.status, json };
}
