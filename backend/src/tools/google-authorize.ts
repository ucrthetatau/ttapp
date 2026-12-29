// One-time sign-in for the chapter's Gmail, so the app can make tracker sheets in its Drive.
//
//   npm run google:authorize -w backend
//
// It needs GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET in backend/.env (an OAuth client
// of type "Desktop app"). It opens a Google sign-in on this computer; sign in as the CHAPTER
// Gmail (not a personal account), allow Drive access, and it prints a refresh token to paste into
// backend/.env (and Render) as GOOGLE_OAUTH_REFRESH_TOKEN. The token is a password for that
// Gmail's Drive: it is printed once here and nowhere else.
//
//   npm.cmd run google:authorize -w backend -- --backups     (Mac: npm)
//
// Same steps, but for the database backups (tools/backup/). That token goes in GitHub as
// BACKUP_DRIVE_REFRESH_TOKEN and is much weaker on purpose: it only reaches files the backup
// job made itself, not the rest of the chapter's Drive.
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { OAuth2Client } from "google-auth-library";

const id = process.env.GOOGLE_OAUTH_CLIENT_ID;
const secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
if (!id || !secret) {
  console.error(
    "Set GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET in backend/.env first.",
  );
  process.exit(1);
}

const forBackups = process.argv.includes("--backups");
const PORT = 53682;
const redirect = `http://127.0.0.1:${PORT}/`;
const client = new OAuth2Client(id, secret, redirect);
const state = randomBytes(16).toString("hex");
const url = client.generateAuthUrl({
  access_type: "offline",
  prompt: "consent", // makes Google hand back a refresh token every time
  scope: [
    forBackups
      ? "https://www.googleapis.com/auth/drive.file"
      : "https://www.googleapis.com/auth/drive",
  ],
  state,
});

const server = createServer(async (req, res) => {
  const parsed = new URL(req.url ?? "/", redirect);
  if (parsed.pathname === "/start") {
    // A short address to open, so nothing gets lost copying a long line out of the terminal.
    res.writeHead(302, { Location: url }).end();
    return;
  }
  const params = parsed.searchParams;
  const code = params.get("code");
  if (!code) {
    res.writeHead(404).end();
    return;
  }
  if (params.get("state") !== state) {
    res.writeHead(400).end("State did not match. Start again.");
    return;
  }
  try {
    const { tokens } = await client.getToken(code);
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("Done. You can close this tab and go back to the terminal.");
    if (!tokens.refresh_token) {
      console.error(
        "Google did not return a refresh token. Remove the app at https://myaccount.google.com/permissions and run this again.",
      );
    } else if (forBackups) {
      console.log("\nSave this in GitHub as BACKUP_DRIVE_REFRESH_TOKEN:\n");
      console.log(`${tokens.refresh_token}\n`);
    } else {
      console.log("\nPaste this line into backend/.env (and Render):\n");
      console.log(`GOOGLE_OAUTH_REFRESH_TOKEN=${tokens.refresh_token}\n`);
    }
  } catch {
    res.writeHead(500).end("Google refused the code. Start again.");
    console.error("Google refused the sign-in code.");
  }
  server.close();
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(
    "Open this short address in a PRIVATE window, and sign in as the CHAPTER Gmail:\n",
  );
  console.log(`http://127.0.0.1:${PORT}/start\n`);
  console.log(`Waiting for Google to send you back to ${redirect} ...`);
});
