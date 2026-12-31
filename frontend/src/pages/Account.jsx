import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  BadgeCheck,
  Ticket,
  Settings2,
  UserRound,
  KeyRound,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import { api } from "../core";
import { credential, newSalt } from "../credentials";

export const roles = {
  participant: "Participant",
  volunteer: "Volunteer",
  organiser: "Organiser",
  admin: "System administrator",
};
export const workspace = (role) =>
  role === "admin" ? "/admin" : role === "participant" ? "/account" : "/staff";
export function SessionWait({ error }) {
  return (
    <main className="wrap narrow">
      {error ? (
        <p className="notice danger" role="alert">
          {error}{" "}
          <button className="link" onClick={() => window.location.reload()}>
            Retry
          </button>
        </p>
      ) : (
        "Opening your account…"
      )}
    </main>
  );
}
export function SignOut({ onSession }) {
  const go = useNavigate();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function logout() {
    setBusy(true);
    try {
      await api("logout", {});
      onSession({ role: null, user: null });
      go("/account", { replace: true });
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <>
      <button className="secondary" onClick={logout} disabled={busy}>
        <LogOut size={16} /> Sign out
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
export function IdentityFields() {
  return (
    <>
      <label>
        Full name
        <input
          className="form-control"
          name="name"
          required
          autoComplete="name"
          maxLength={80}
        />
      </label>
      <label>
        Username
        <input
          className="form-control"
          name="username"
          required
          minLength={3}
          maxLength={32}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          pattern="[a-zA-Z0-9][a-zA-Z0-9_.\-]{2,31}"
        />
      </label>
      <small className="under">
        Use 3–32 letters, numbers, dots, hyphens or underscores. Start with a
        letter or number.
      </small>
    </>
  );
}
const titles = {
  login: "Sign in",
  join: "Create account",
  accept: "Accept invitation",
  setup: "Set up administrator",
  password: "Change password",
};
const info = {
  login:
    "Use your personal username and password. Your role determines which tools you can open.",
  join: "Create a participant account to keep your passes across devices. You can also register for events as a guest.",
  accept:
    "Enter your username and the one-time code from the administrator. Choose a private password to finish setup or reset your login.",
  setup:
    "Enter the one-time code from your private Cloudflare D1 console. For account recovery, use your existing administrator username.",
  password: "Changing your password signs you out on other devices.",
};
export function AuthForm({ mode = "login", onSession, user, after }) {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [visible, show] = useState(false);
  const go = useNavigate();
  const login = mode === "login",
    change = mode === "password",
    setup = mode === "setup",
    accept = mode === "accept";
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const data = Object.fromEntries(new FormData(e.currentTarget));
    setMessage("");
    if (
      !login &&
      (data.password.trim().length < 15 || data.password !== data.confirm)
    ) {
      setMessage(
        data.password !== data.confirm
          ? "Your passwords don’t match."
          : "Choose a password with at least 15 characters.",
      );
      return;
    }
    setBusy(true);
    try {
      const username = user?.username || data.username.trim().toLowerCase();
      const oldSalt =
        login || change ? (await api("account/salt", { username })).salt : null;
      const salt = login ? oldSalt : newSalt();
      const proof = await credential(data.password, salt);
      const payload = {
        username,
        name: data.name,
        code: data.code,
        salt,
        proof,
      };
      if (change) {
        payload.previous = await credential(data.current, oldSalt);
        payload.oldSalt = oldSalt;
      }
      const result = await api("account/" + mode, payload);
      onSession(result);
      if (change) {
        after();
        return;
      }
      go(workspace(result.role), { replace: true });
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel form-panel auth-box">
      {!change && (
        <span className="section-label">
          <ShieldCheck size={17} />
          {setup ? "SITE OWNER" : "PERSONAL ACCOUNT"}
        </span>
      )}
      {change ? <h2>{titles[mode]}</h2> : <h1>{titles[mode]}</h1>}
      <p>{info[mode]}</p>
      {setup && (
        <details>
          <summary>Where is the setup code?</summary>
          <p>
            In the D1 database bound to this site, open Console and run this
            query. Keep the result private.
          </p>
          <code className="snippet">
            SELECT owner_code FROM es_account_settings WHERE id = 1;
          </code>
        </details>
      )}
      <form className="fields d-grid" onSubmit={submit}>
        {(accept || setup) && (
          <label>
            {setup ? "Owner setup code" : "Invitation code"}
            <input
              className="form-control"
              type="password"
              name="code"
              autoComplete="off"
              required
              maxLength={128}
              spellCheck={false}
            />
          </label>
        )}
        {login || accept ? (
          <label>
            Username
            <input
              className="form-control"
              name="username"
              autoComplete="username"
              required
              autoCapitalize="none"
              spellCheck={false}
              maxLength={32}
            />
          </label>
        ) : change ? (
          <>
            <input
              name="username"
              autoComplete="username"
              type="hidden"
              value={user.username}
            />
            <label>
              Current password
              <input
                className="form-control"
                name="current"
                type="password"
                autoComplete="current-password"
                required
              />
            </label>
          </>
        ) : (
          <IdentityFields />
        )}
        <label>
          {login ? "Password" : "New password"}
          <input
            className="form-control"
            type={visible ? "text" : "password"}
            name="password"
            autoComplete={login ? "current-password" : "new-password"}
            required
            minLength={login ? 1 : 15}
            maxLength={256}
          />
        </label>
        {!login && (
          <>
            <small className="under">
              At least 15 characters. A few unrelated words work well.
            </small>
            <label>
              Confirm password
              <input
                className="form-control"
                type={visible ? "text" : "password"}
                name="confirm"
                autoComplete="new-password"
                required
                maxLength={256}
              />
            </label>
          </>
        )}
        <label className="inline d-flex align-items-center">
          <input
            type="checkbox"
            checked={visible}
            onChange={(e) => show(e.target.checked)}
          />
          Show password
        </label>
        {message && (
          <p className="notice danger" role="alert">
            {message}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {busy ? "Please wait…" : titles[mode]} <ArrowRight size={16} />
        </button>
      </form>
      {login && (
        <details>
          <summary>Forgot your password?</summary>
          <p>
            Ask your administrator to check your identity and give you a new
            invitation code. The site owner can recover administrator access
            from the private database.
          </p>
        </details>
      )}
      {!change && (
        <div className="auth-more">
          {login ? (
            <>
              <Link className="link" to="/account?mode=join">
                Create participant account
              </Link>
              <Link className="link" to="/account?mode=accept">
                Use invitation code
              </Link>
            </>
          ) : (
            <Link className="link" to="/account">
              Back to sign in
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
export default function Account({ session, onSession, error }) {
  const [params] = useSearchParams(),
    [change, setChange] = useState(false),
    [changed, setChanged] = useState(false);
  const mode = ["accept", "join"].includes(params.get("mode"))
    ? params.get("mode")
    : "login";
  if (!session) return <SessionWait error={error} />;
  const u = session.user;
  if (!u)
    return (
      <main className="wrap narrow">
        <Link className="back-button" to="/">
          ← Back to events
        </Link>
        {session.role && (
          <p className="notice">
            Using a shared {session.role} key. A personal sign-in will replace
            this session.
          </p>
        )}
        <AuthForm key={mode} mode={mode} onSession={onSession} />
        <div className="actions auth-foot">
          {session.shared && (
            <Link to="/staff" className="link">
              <KeyRound size={16} /> Use a staff key
            </Link>
          )}
          <Link to="/admin" className="link">
            <Settings2 size={16} /> Administrator
          </Link>
        </div>
      </main>
    );
  return (
    <main className="wrap narrow">
      <div className="row">
        <h1>My account</h1>
        <SignOut onSession={onSession} />
      </div>
      <section className="panel account-card">
        <div className="person">
          <span className="avatar">
            <UserRound size={23} />
          </span>
          <div>
            <h2>{u.name}</h2>
            <small>
              @{u.username} · {roles[u.role]}
            </small>
          </div>
        </div>
        {u.role !== "participant" && (
          <Link className="account-action" to={workspace(u.role)}>
            <ShieldCheck />
            {u.role === "admin"
              ? "Administrator dashboard"
              : u.role === "organiser"
                ? "Organiser dashboard"
                : "Volunteer check-in"}
            <ArrowRight />
          </Link>
        )}
        <Link className="account-action" to="/passes">
          <Ticket /> My passes
          <ArrowRight />
        </Link>
        <button
          className="account-action"
          onClick={() => {
            setChanged(false);
            setChange(!change);
          }}
        >
          <KeyRound /> {change ? "Cancel password change" : "Change password"}
          <ArrowRight />
        </button>
        {changed && (
          <p role="status" className="notice verified">
            <BadgeCheck size={16} /> Password changed. Other sessions have
            ended.
          </p>
        )}
      </section>
      {change && (
        <AuthForm
          mode="password"
          user={u}
          onSession={onSession}
          after={() => {
            setChange(false);
            setChanged(true);
          }}
        />
      )}
      <Link to="/#events" className="link">
        Explore events →
      </Link>
    </main>
  );
}
