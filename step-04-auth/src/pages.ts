/**
 * The two pages the OAuth flow sends a person to while they connect the server
 * from Claude or ChatGPT. Better Auth redirects here with a signed query
 * (client_id, scope, ..., sig). Each page posts that query back as
 * `oauth_query`, so Better Auth can check the signature and continue the flow.
 * Plain HTML and a little script: no framework, no external assets.
 */
const shell = (title: string, body: string, script: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<style>
  :root { color-scheme: light dark; --fg:#111; --bg:#f7f7f8; --card:#fff; --line:#d4d4d8; --accent:#f38020; }
  @media (prefers-color-scheme: dark) { :root { --fg:#eee; --bg:#0b1028; --card:#151b3a; --line:#2e3768; } }
  body { margin:0; min-height:100vh; display:grid; place-items:center; background:var(--bg); color:var(--fg); font:16px/1.5 system-ui, sans-serif; }
  main { box-sizing:border-box; width:min(380px, calc(100vw - 32px)); background:var(--card); border:1px solid var(--line); border-radius:12px; padding:24px; }
  h1 { font-size:20px; margin:0 0 4px; } p { margin:0 0 16px; opacity:.8; }
  label { display:block; font-size:14px; margin:12px 0 4px; }
  input { width:100%; box-sizing:border-box; padding:10px; border:1px solid var(--line); border-radius:8px; background:transparent; color:inherit; font:inherit; }
  button { margin-top:16px; width:100%; padding:10px; border:0; border-radius:8px; background:var(--accent); color:#111; font-weight:600; font:inherit; cursor:pointer; }
  button.secondary { background:transparent; color:inherit; border:1px solid var(--line); }
  .error { color:#e5484d; min-height:1.5em; margin-top:12px; font-size:14px; }
  .toggle { margin-top:12px; font-size:14px; text-align:center; }
  a { color:var(--accent); }
</style></head>
<body><main>${body}</main>
<script>
const oauthQuery = location.search.slice(1);
async function post(path, body) {
  const res = await fetch("/api/auth" + path, {
    method: "POST", credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...body, oauth_query: oauthQuery }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || data.error_description || "Something went wrong (" + res.status + ")");
  if (data.url) location.href = data.url; else if (data.redirect && data.uri) location.href = data.uri;
  return data;
}
${script}
</script></body></html>`;

export const loginPage = () =>
  shell(
    "Sign in · Stockroom notes",
    `<h1 id="title">Sign in to Stockroom notes</h1>
<p>to connect your notes to your AI assistant.</p>
<form id="form">
  <div id="name-row" hidden><label for="name">Your name</label><input id="name" autocomplete="name"></div>
  <label for="email">Email</label><input id="email" type="email" autocomplete="email" required>
  <label for="password">Password (10+ characters)</label><input id="password" type="password" minlength="10" autocomplete="current-password" required>
  <button id="submit">Sign in</button>
  <div class="error" id="error" role="alert"></div>
</form>
<div class="toggle"><a href="#" id="toggle">New here? Create an account</a></div>`,
    `let signUp = false;
document.getElementById("toggle").onclick = (e) => {
  e.preventDefault(); signUp = !signUp;
  document.getElementById("name-row").hidden = !signUp;
  document.getElementById("title").textContent = signUp ? "Create your account" : "Sign in to Stockroom notes";
  document.getElementById("submit").textContent = signUp ? "Create account" : "Sign in";
  e.target.textContent = signUp ? "Have an account? Sign in" : "New here? Create an account";
};
document.getElementById("form").onsubmit = async (e) => {
  e.preventDefault();
  const err = document.getElementById("error"); err.textContent = "";
  const email = document.getElementById("email").value, password = document.getElementById("password").value;
  try {
    if (signUp) await post("/sign-up/email", { email, password, name: document.getElementById("name").value || email.split("@")[0] });
    else await post("/sign-in/email", { email, password });
  } catch (x) { err.textContent = x.message; }
};`,
  );

export const consentPage = () =>
  shell(
    "Allow access · Stockroom notes",
    `<h1>Allow access?</h1>
<p><strong id="client">An app</strong> wants to use your Stockroom notes in your current company: read, create and delete your notes, and (for admins) list members.</p>
<button id="allow">Allow</button>
<button id="deny" class="secondary">Deny</button>
<div class="error" id="error" role="alert"></div>`,
    `const id = new URLSearchParams(location.search).get("client_id") || "";
try { document.getElementById("client").textContent = new URL(id).hostname; } catch {}
const decide = (accept) => post("/oauth2/consent", { accept }).catch((x) => (document.getElementById("error").textContent = x.message));
document.getElementById("allow").onclick = () => decide(true);
document.getElementById("deny").onclick = () => decide(false);`,
  );
