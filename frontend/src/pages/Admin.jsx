import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  Clipboard,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { api, timing, when } from "../core";
import {
  AuthForm,
  IdentityFields,
  roles,
  SessionWait,
  SignOut,
} from "./Account";

const editable = Object.entries(roles).filter(([key]) => key !== "admin");
function RoleChoices() {
  return editable.map(([key, title]) => (
    <option value={key} key={key}>
      {title}
    </option>
  ));
}
function userState(item) {
  if (!item.enabled) return "Disabled";
  if (item.valid_until)
    return item.valid_until < Date.now() ? "Expired" : "Invited";
  return "Active";
}
function EditUser({ edit, close, committed, expired }) {
  const modal = useRef(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [invitation, setInvitation] = useState(null),
    [copied, setCopied] = useState(false);
  const [action, setAction] = useState(edit.kind);
  const item = edit.item;
  const [role, setRole] = useState(item?.role || "volunteer");
  const [enabled, setEnabled] = useState(!!item?.enabled);
  const creating = action === "invite",
    retire = action === "retire",
    reset = action === "reset";
  useEffect(() => {
    const d = modal.current;
    d.showModal();
    return () => d.close();
  }, []);
  async function save(e) {
    e.preventDefault();
    if (busy) return;
    const data = Object.fromEntries(new FormData(e.currentTarget));
    setError("");
    setBusy(true);
    try {
      const result = await api(
        "admin/" + action,
        retire
          ? { confirm: true }
          : creating
            ? { ...data, role }
            : { id: item.id, revision: item.revision, enabled, role },
      );
      const message = retire
        ? "Shared keys retired. Staff can sign in with personal accounts."
        : reset
          ? "New invitation ready. Previous access has ended."
          : creating
            ? "Invitation ready."
            : "Account updated. Previous sessions have ended.";
      committed(message);
      if (result.code) setInvitation(result);
      else close();
    } catch (err) {
      if (err.status === 401 || err.status === 403) expired();
      else setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  const title = invitation
    ? "Invitation ready"
    : creating
      ? "Invite user"
      : retire
        ? "Retire shared keys?"
        : reset
          ? "Replace login?"
          : "Manage account";
  return (
    <dialog
      ref={modal}
      className="admin-dialog"
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="row">
        <h2 id="dialog-title">{title}</h2>
        <button
          type="button"
          aria-label="Close"
          className="link"
          disabled={busy}
          onClick={close}
        >
          <X size={19} />
        </button>
      </div>
      {invitation ? (
        <>
          <p>
            Send <strong>@{invitation.user.username}</strong> this private,
            single-use code. It expires {when(invitation.until)}. No email is
            sent.
          </p>
          <a
            href="/account?mode=accept"
            target="_blank"
            rel="noreferrer"
            className="link"
          >
            Open invitation page <ArrowUpRight size={15} />
          </a>
          <code className="key-value">{invitation.code}</code>
          <small>Save the code before closing. It won’t be shown again.</small>
          <div className="actions">
            <button
              className="primary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    "EventSphere · " +
                      roles[invitation.user.role] +
                      "\n" +
                      window.location.origin +
                      "/account?mode=accept\nUsername: " +
                      invitation.user.username +
                      "\nOne-time code: " +
                      invitation.code +
                      "\nExpires " +
                      when(invitation.until),
                  );
                  setCopied(true);
                  setError("");
                } catch {
                  setError("Select the code and copy it manually.");
                }
              }}
            >
              {copied ? <Check size={16} /> : <Clipboard size={16} />}
              {copied ? "Copied" : "Copy invitation"}
            </button>
            <button className="secondary" onClick={close}>
              Done
            </button>
          </div>
        </>
      ) : (
        <form className="fields d-grid" onSubmit={save}>
          {retire ? (
            <>
              <p>
                Both shared keys will stop working immediately, including in
                older staff sessions. Check that your organisers and volunteers
                can sign in individually first.
              </p>
              <label className="inline d-flex align-items-center">
                <input type="checkbox" required />
                I’m ready to retire both shared keys permanently.
              </label>
            </>
          ) : (
            <>
              {creating ? (
                <IdentityFields />
              ) : (
                <p>
                  <strong>{item.name}</strong> · @{item.username}
                </p>
              )}
              {reset ? (
                <p className="notice">
                  This immediately ends existing sessions and replaces the
                  current password or code. Verify the person’s identity before
                  giving them a new invitation.
                </p>
              ) : (
                <>
                  <label>
                    Account role
                    <select
                      name="role"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                    >
                      <RoleChoices />
                    </select>
                  </label>
                  <small className="under">
                    {role === "organiser"
                      ? "Can manage all events and view and export participant information."
                      : role === "volunteer"
                        ? "Can verify passes and check people in at all published events."
                        : "Can register, save and open personal passes."}
                  </small>
                  {!creating && (
                    <>
                      <label className="inline d-flex align-items-center">
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={(e) => setEnabled(e.target.checked)}
                        />
                        Account enabled
                      </label>
                      <small>
                        Saving a change ends all sessions for this user.
                        Registrations and passes stay valid.
                      </small>
                    </>
                  )}
                </>
              )}
            </>
          )}
          <div className="actions">
            <button
              className={reset || retire ? "primary warn" : "primary"}
              disabled={
                busy ||
                (!reset &&
                  item &&
                  enabled === !!item.enabled &&
                  role === item.role)
              }
            >
              {busy
                ? "Saving…"
                : creating
                  ? "Create invitation"
                  : retire
                    ? "Retire keys"
                    : reset
                      ? "Issue new code"
                      : "Save changes"}
            </button>
            <button
              className="secondary"
              type="button"
              onClick={reset ? () => setAction("update") : close}
              disabled={busy}
            >
              Cancel
            </button>
          </div>
          {item && !!item.enabled && !reset && (
            <button
              className="link reset-code"
              type="button"
              disabled={busy}
              onClick={() => {
                setAction("reset");
                setError("");
              }}
            >
              <KeyRound size={16} />
              Reset login or replace invitation
            </button>
          )}
        </form>
      )}
      {error && (
        <p role="alert" className="notice danger">
          {error}
        </p>
      )}
    </dialog>
  );
}
function Overview({ events }) {
  return (
    <section className="panel overview">
      <div className="row">
        <h2>Event overview</h2>
        <Link to="/staff" className="link">
          Manage events <ArrowUpRight size={16} />
        </Link>
      </div>
      {events.map((e) => (
        <Link key={e.id} className="event-line" to={"/staff?event=" + e.id}>
          <div>
            <strong>{e.title}</strong>
            <small>
              {e.location} · {timing(e)} ·{" "}
              {e.archived ? "Archived" : e.published ? "Published" : "Draft"}
            </small>
          </div>
          <div className="progress-block">
            <div className="row">
              <span>
                {e.booked} / {e.capacity} seats
              </span>
              <strong>{e.attended} checked in</strong>
            </div>
            <progress
              className="d-block w-100"
              value={e.booked}
              max={e.capacity}
              aria-label={e.title + " registrations"}
            />
          </div>
          <ArrowUpRight size={17} />
        </Link>
      ))}
      {!events.length && (
        <p>No events yet. Open Manage events to create one.</p>
      )}
    </section>
  );
}
function Dashboard({ session, onSession }) {
  const [users, setUsers] = useState(null),
    [events, setEvents] = useState([]),
    [tab, setTab] = useState("users");
  const [filter, setFilter] = useState(""),
    [search, setSearch] = useState(""),
    [page, setPage] = useState(0);
  const [revision, reload] = useState(0),
    [edit, setEdit] = useState(null),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  const expired = useCallback(() => {
    window.location.replace("/admin");
  }, []);
  useEffect(() => {
    const ac = new AbortController();
    setLoading(true);
    setError("");
    const timer = setTimeout(
      () => {
        Promise.all([
          api(
            "admin/users?" +
              new URLSearchParams({ page, q: search, role: filter }),
            undefined,
            ac.signal,
          ),
          api("staff/events?samples=1", undefined, ac.signal),
        ])
          .then(([people, list]) => {
            if (!ac.signal.aborted) {
              setUsers(people);
              setEvents(list);
            }
          })
          .catch((err) => {
            if (ac.signal.aborted) return;
            if ([401, 403].includes(err.status)) expired();
            else setError(err.message);
          })
          .finally(() => {
            if (!ac.signal.aborted) setLoading(false);
          });
      },
      search ? 200 : 0,
    );
    return () => {
      clearTimeout(timer);
      ac.abort();
    };
  }, [filter, page, search, revision, expired]);
  const stats = users?.stats;
  const refresh = () => reload((n) => n + 1);
  const totals = [
    ["Accounts", stats?.total],
    ["Events", events.filter((e) => !e.archived).length],
    ["Registrations", events.reduce((t, e) => t + e.booked, 0)],
    ["Checked in", events.reduce((t, e) => t + e.attended, 0)],
  ];
  return (
    <main className="wrap admin-space">
      <div className="row">
        <div>
          <span className="section-label">
            <ShieldCheck size={18} /> SYSTEM ADMINISTRATOR
          </span>
          <h1>Admin dashboard</h1>
          <small>
            {session.user.name} · @{session.user.username}
          </small>
        </div>
        <div className="actions">
          <button
            className="secondary"
            disabled={loading}
            onClick={() => {
              setMessage("");
              refresh();
            }}
          >
            <RefreshCw size={16} /> Refresh
          </button>
          <SignOut onSession={onSession} />
        </div>
      </div>
      <div className="metrics">
        {totals.map(([label, v]) => (
          <div key={label}>
            <span>{label}</span>
            <b>{users ? v : "–"}</b>
          </div>
        ))}
      </div>
      <div className="admin-tabs" aria-label="Dashboard sections">
        <button aria-pressed={tab === "users"} onClick={() => setTab("users")}>
          <Users size={17} />
          Users
        </button>
        <button
          aria-pressed={tab === "events"}
          onClick={() => setTab("events")}
        >
          <CalendarDays size={17} />
          Events
        </button>
        <button
          aria-pressed={tab === "settings"}
          onClick={() => setTab("settings")}
        >
          <KeyRound size={17} />
          Access
        </button>
      </div>
      {message && (
        <p role="status" className="notice verified">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="notice danger">
          {error}
        </p>
      )}
      {!users ? (
        loading && <p>Loading dashboard…</p>
      ) : tab === "users" ? (
        <section className="panel directory">
          <div className="row">
            <div>
              <h2>User accounts</h2>
              <small>
                {stats.active} active · {stats.invites} awaiting activation
              </small>
            </div>
            <button
              className="primary"
              onClick={() => {
                setMessage("");
                setEdit({ kind: "invite" });
              }}
            >
              <UserPlus size={17} /> Invite user
            </button>
          </div>
          <div className="filters">
            <input
              aria-label="Search accounts"
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              placeholder="Find a name or username"
            />
            <select
              aria-label="Filter by role"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setPage(0);
              }}
            >
              <option value="">All roles</option>
              <RoleChoices />
              <option value="admin">Administrator</option>
            </select>
          </div>
          <div aria-busy={loading} className="directory-list">
            {users.users.map((u) => (
              <div key={u.id} className="member">
                <div className="person">
                  <span className="avatar">
                    {u.name.slice(0, 1).toUpperCase()}
                  </span>
                  <div>
                    <strong>{u.name}</strong>
                    <small>@{u.username}</small>
                  </div>
                </div>
                <span className="member-role">{roles[u.role]}</span>
                <span className={"state-label " + userState(u).toLowerCase()}>
                  {userState(u)}
                </span>
                {u.id === session.user.id ? (
                  <Link className="link" to="/account">
                    My account
                  </Link>
                ) : (
                  <button
                    disabled={loading}
                    className="secondary"
                    aria-label={"Manage " + u.username}
                    onClick={() => {
                      setMessage("");
                      setEdit({ kind: "update", item: u });
                    }}
                  >
                    Manage
                  </button>
                )}
              </div>
            ))}
            {!users.users.length && <p>No matching accounts.</p>}
          </div>
          {users.count > 20 && (
            <div className="row pager">
              <button
                className="secondary"
                disabled={!page || loading}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </button>
              <small>
                Page {page + 1} of {Math.ceil(users.count / 20)}
              </small>
              <button
                className="secondary"
                disabled={(page + 1) * 20 >= users.count || loading}
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </div>
          )}
        </section>
      ) : tab === "events" ? (
        <Overview events={events} />
      ) : (
        <section className="panel">
          <h2>Shared staff keys</h2>
          {stats.shared ? (
            <>
              <p>
                Your existing organiser and volunteer keys still work. Invite
                each staff member to create their own login. Once everyone is
                ready, retire the two shared keys to make access individual.
              </p>
              <button
                className="secondary"
                onClick={() => setEdit({ kind: "retire" })}
              >
                Retire shared keys
              </button>
            </>
          ) : (
            <p>Shared keys are retired. Staff use individual accounts.</p>
          )}
          <h2 className="access-heading">Your account</h2>
          <Link className="link" to="/account">
            Manage your password →
          </Link>
        </section>
      )}
      {edit && (
        <EditUser
          edit={edit}
          close={() => setEdit(null)}
          committed={(text) => {
            setMessage(text);
            refresh();
          }}
          expired={expired}
        />
      )}
    </main>
  );
}
export default function Admin({ session, onSession, error }) {
  if (!session) return <SessionWait error={error} />;
  if (session.user?.role === "admin")
    return <Dashboard session={session} onSession={onSession} />;
  if (session.ownerPending)
    return (
      <main className="wrap narrow">
        <Link className="back-button" to="/">
          ← Back to events
        </Link>
        <AuthForm mode="setup" onSession={onSession} />
      </main>
    );
  if (!session.user)
    return (
      <main className="wrap narrow">
        <p>Administrator access requires your personal account.</p>
        <AuthForm onSession={onSession} />
      </main>
    );
  return (
    <main className="wrap narrow">
      <h1>Administrator access required</h1>
      <p>This account has the {roles[session.role]} role.</p>
      <Link to="/account" className="link">
        Back to my account →
      </Link>
    </main>
  );
}
