const http = require("http");
const crypto = require("crypto");
const { net, shell } = require("electron");

const OAUTH_TIMEOUT_MS = 120000;

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
// Sign-in must use the Firebase project's Google *web* client: Firebase rejects
// ID tokens minted for any other audience. Deliberately separate from the
// calendar client, which belongs to a different Google Cloud project.
// The web client only accepts pre-registered redirect URIs, so the loopback
// port is fixed: register http://127.0.0.1:<port> on that client.
const GOOGLE_LOOPBACK_PORT = Number(process.env.GOOGLE_AUTH_LOOPBACK_PORT) || 53682;

function getGoogleAuthCredentials() {
  const clientId = process.env.FIREBASE_GOOGLE_CLIENT_ID;
  const clientSecret = process.env.FIREBASE_GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error(
      "Google sign-in is not configured: set FIREBASE_GOOGLE_CLIENT_ID and FIREBASE_GOOGLE_CLIENT_SECRET."
    );
  }
  return { clientId, clientSecret };
}

const MICROSOFT_AUTH_URL = "https://login.microsoftonline.com/common/oauth2/v2.0/authorize";
const MICROSOFT_TOKEN_URL = "https://login.microsoftonline.com/common/oauth2/v2.0/token";
const MICROSOFT_CLIENT_ID =
  process.env.MICROSOFT_CALENDAR_CLIENT_ID ||
  "812c62bc-32f0-4e6e-a945-0c1a084da43b";

function getSuccessHtml(providerTitle) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Void - Signed In</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: radial-gradient(circle at top, #1a0f3c 0%, #0d091a 100%);
      color: #f0eaff;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      padding: 20px;
    }
    .card {
      background: rgba(30, 20, 60, 0.7);
      backdrop-filter: blur(16px);
      border: 1px solid rgba(167, 139, 250, 0.2);
      border-radius: 24px;
      padding: 48px 36px;
      text-align: center;
      max-width: 420px;
      width: 100%;
      box-shadow: 0 20px 60px rgba(0,0,0,0.6);
    }
    .icon {
      width: 64px;
      height: 64px;
      margin: 0 auto 24px;
      background: linear-gradient(135deg, #8b5cf6, #6366f1);
      border-radius: 18px;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 8px 24px rgba(139, 92, 246, 0.4);
    }
    .icon svg {
      width: 32px;
      height: 32px;
      fill: none;
      stroke: #ffffff;
      stroke-width: 2.5;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    h1 {
      font-size: 24px;
      font-weight: 600;
      color: #ffffff;
      margin-bottom: 10px;
      letter-spacing: -0.02em;
    }
    p {
      font-size: 14px;
      line-height: 1.6;
      color: #c4b5fd;
    }
    .note {
      margin-top: 24px;
      font-size: 12px;
      color: #8b5cf6;
      opacity: 0.8;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">
      <svg viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"/></svg>
    </div>
    <h1>Signed in to Void</h1>
    <p>Authentication with ${providerTitle} was successful. You can close this tab and return to the Void desktop app.</p>
    <p class="note">This window will close automatically.</p>
  </div>
  <script>setTimeout(() => window.close(), 3000);</script>
</body>
</html>`;
}

function getErrorHtml(errorMessage) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Void - Sign In Failed</title>
  <style>
    body {
      background: #0d091a;
      color: #fca5a5;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      margin: 0;
    }
    .card {
      background: #1e1122;
      border: 1px solid rgba(239, 68, 68, 0.3);
      border-radius: 20px;
      padding: 36px;
      text-align: center;
      max-width: 400px;
    }
    h1 { font-size: 20px; color: #f87171; margin-bottom: 8px; }
    p { font-size: 14px; color: #fca5a5; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Sign In Failed</h1>
    <p>${errorMessage || "An error occurred during authentication."}</p>
  </div>
</body>
</html>`;
}

// Fixed loopback port means only one Google attempt can listen at a time;
// a new attempt supersedes any still waiting on the previous one.
let cancelActiveGoogleAuth = null;

function startGoogleAuth({ loginHint } = {}) {
  if (cancelActiveGoogleAuth) cancelActiveGoogleAuth();
  return new Promise((resolve, reject) => {
    let credentials;
    try {
      credentials = getGoogleAuthCredentials();
    } catch (err) {
      reject(err);
      return;
    }
    const { clientId, clientSecret } = credentials;
    const codeVerifier = crypto.randomBytes(32).toString("base64url").slice(0, 43);
    const codeChallenge = crypto.createHash("sha256").update(codeVerifier).digest("base64url");
    const state = crypto.randomBytes(32).toString("hex");
    let handled = false;

    const server = http.createServer(async (req, res) => {
      if (handled) {
        res.writeHead(400, { "Content-Type": "text/html" });
        res.end(getErrorHtml("Request already processed."));
        return;
      }

      try {
        const url = new URL(req.url, "http://127.0.0.1");
        const returnedState = url.searchParams.get("state");
        const code = url.searchParams.get("code");
        const error = url.searchParams.get("error");

        if (error) {
          handled = true;
          res.writeHead(400, { "Content-Type": "text/html" });
          res.end(getErrorHtml(`Google Sign-In canceled or failed: ${error}`));
          cleanup();
          reject(new Error(`OAuth error: ${error}`));
          return;
        }

        if (!code || returnedState !== state) {
          if (code) {
            handled = true;
            res.writeHead(400, { "Content-Type": "text/html" });
            res.end(getErrorHtml("OAuth state mismatch. Please try signing in again."));
            cleanup();
            reject(new Error("OAuth state mismatch"));
          } else {
            // Ignore requests without code (like favicon.ico)
            res.writeHead(404);
            res.end();
          }
          return;
        }

        handled = true;
        const redirectUri = `http://127.0.0.1:${server.address().port}`;

        // Exchange code for tokens
        const body = new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: "authorization_code",
          code_verifier: codeVerifier,
        }).toString();

        const tokenRes = await net.fetch(GOOGLE_TOKEN_URL, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body,
          signal: AbortSignal.timeout(10000),
          useSessionCookies: false,
        });

        const tokenData = await tokenRes.json();
        if (tokenData.error) {
          res.writeHead(400, { "Content-Type": "text/html" });
          res.end(getErrorHtml(`Token exchange failed: ${tokenData.error_description || tokenData.error}`));
          cleanup();
          reject(new Error(tokenData.error_description || tokenData.error));
          return;
        }

        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(getSuccessHtml("Google"));
        cleanup();

        resolve({
          success: true,
          idToken: tokenData.id_token,
          accessToken: tokenData.access_token,
        });
      } catch (err) {
        handled = true;
        res.writeHead(500, { "Content-Type": "text/html" });
        res.end(getErrorHtml(err.message));
        cleanup();
        reject(err);
      }
    });

    let timeoutId;
    const closeServer = () => {
      try { server.close(); } catch {}
      // Free the fixed port even if the browser holds a keep-alive connection
      try { server.closeAllConnections(); } catch {}
    };
    const cleanup = () => {
      clearTimeout(timeoutId);
      setTimeout(() => {
        closeServer();
        if (cancelActiveGoogleAuth === cancel) cancelActiveGoogleAuth = null;
      }, 1000);
    };
    const cancel = () => {
      handled = true;
      clearTimeout(timeoutId);
      closeServer();
      cancelActiveGoogleAuth = null;
      reject(new Error("Google sign-in was superseded by a new attempt"));
    };
    cancelActiveGoogleAuth = cancel;

    server.listen(GOOGLE_LOOPBACK_PORT, "127.0.0.1", () => {
      const port = server.address().port;
      const redirectUri = `http://127.0.0.1:${port}`;
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: "code",
        scope: "openid email profile",
        access_type: "offline",
        prompt: "select_account",
        state,
        code_challenge: codeChallenge,
        code_challenge_method: "S256",
      });
      if (loginHint) {
        params.set("login_hint", loginHint);
      }
      shell.openExternal(`${GOOGLE_AUTH_URL}?${params.toString()}`);
    });

    timeoutId = setTimeout(() => {
      handled = true;
      closeServer();
      if (cancelActiveGoogleAuth === cancel) cancelActiveGoogleAuth = null;
      reject(new Error("Google sign-in timed out"));
    }, OAUTH_TIMEOUT_MS);

    server.on("error", (err) => {
      cleanup();
      reject(err);
    });
  });
}

function startMicrosoftAuth({ loginHint } = {}) {
  return new Promise((resolve, reject) => {
    const codeVerifier = crypto.randomBytes(32).toString("base64url").slice(0, 43);
    const codeChallenge = crypto.createHash("sha256").update(codeVerifier).digest("base64url");
    const state = crypto.randomBytes(32).toString("hex");
    let handled = false;

    const server = http.createServer(async (req, res) => {
      if (handled) {
        res.writeHead(400, { "Content-Type": "text/html" });
        res.end(getErrorHtml("Request already processed."));
        return;
      }

      try {
        const url = new URL(req.url, "http://127.0.0.1");
        const returnedState = url.searchParams.get("state");
        const code = url.searchParams.get("code");
        const error = url.searchParams.get("error");

        if (error) {
          handled = true;
          res.writeHead(400, { "Content-Type": "text/html" });
          res.end(getErrorHtml(`Microsoft Sign-In canceled or failed: ${error}`));
          cleanup();
          reject(new Error(`OAuth error: ${error}`));
          return;
        }

        if (!code || returnedState !== state) {
          if (code) {
            handled = true;
            res.writeHead(400, { "Content-Type": "text/html" });
            res.end(getErrorHtml("OAuth state mismatch. Please try signing in again."));
            cleanup();
            reject(new Error("OAuth state mismatch"));
          } else {
            res.writeHead(404);
            res.end();
          }
          return;
        }

        handled = true;
        const redirectUri = `http://127.0.0.1:${server.address().port}`;

        const body = new URLSearchParams({
          code,
          client_id: MICROSOFT_CLIENT_ID,
          redirect_uri: redirectUri,
          grant_type: "authorization_code",
          code_verifier: codeVerifier,
        }).toString();

        const tokenRes = await net.fetch(MICROSOFT_TOKEN_URL, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body,
          signal: AbortSignal.timeout(10000),
          useSessionCookies: false,
        });

        const tokenData = await tokenRes.json();
        if (tokenData.error) {
          res.writeHead(400, { "Content-Type": "text/html" });
          res.end(getErrorHtml(`Token exchange failed: ${tokenData.error_description || tokenData.error}`));
          cleanup();
          reject(new Error(tokenData.error_description || tokenData.error));
          return;
        }

        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(getSuccessHtml("Microsoft"));
        cleanup();

        resolve({
          success: true,
          idToken: tokenData.id_token,
          accessToken: tokenData.access_token,
        });
      } catch (err) {
        handled = true;
        res.writeHead(500, { "Content-Type": "text/html" });
        res.end(getErrorHtml(err.message));
        cleanup();
        reject(err);
      }
    });

    let timeoutId;
    const cleanup = () => {
      clearTimeout(timeoutId);
      setTimeout(() => {
        try { server.close(); } catch {}
      }, 1000);
    };

    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      const redirectUri = `http://127.0.0.1:${port}`;
      const params = new URLSearchParams({
        client_id: MICROSOFT_CLIENT_ID,
        redirect_uri: redirectUri,
        response_type: "code",
        scope: "openid profile email offline_access",
        prompt: "select_account",
        state,
        code_challenge: codeChallenge,
        code_challenge_method: "S256",
      });
      if (loginHint) {
        params.set("login_hint", loginHint);
      }
      shell.openExternal(`${MICROSOFT_AUTH_URL}?${params.toString()}`);
    });

    timeoutId = setTimeout(() => {
      handled = true;
      try { server.close(); } catch {}
      reject(new Error("Microsoft sign-in timed out"));
    }, OAUTH_TIMEOUT_MS);

    server.on("error", (err) => {
      cleanup();
      reject(err);
    });
  });
}

module.exports = {
  startGoogleAuth,
  startMicrosoftAuth,
};
