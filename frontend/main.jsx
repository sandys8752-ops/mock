import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  GraduationCap,
  LayoutDashboard,
  Compass,
  Ticket,
  Users,
  CalendarDays,
  RefreshCw,
  CodeXml,
  Cpu,
  Cloud,
  Layers,
  UserRound,
} from "lucide-react";
import "@fontsource/alata";
import "@fontsource-variable/instrument-sans";
import "./style.css";
import { request, roster, status } from "./api";

const student = [
  ["Dashboard", LayoutDashboard],
  ["Explore Events", Compass],
  ["My Registrations", Ticket],
  ["Profile", UserRound],
];
const organizer = [
  ["Dashboard", LayoutDashboard],
  ["My Events", CalendarDays],
  ["Participants", Users],
];
const demo = "de000000-0000-4000-8000-000000000003";
const size = 6;
function App() {
  const [org, setOrg] = useState(/^\/organizer\/?$/.test(location.pathname));
  const [view, navigate] = useState(0);
  const [user, setUser] = useState(localStorage.studentId || demo);
  const [students, setStudents] = useState({
    [demo]: "Asha (demo)",
    "de000000-0000-4000-8000-000000000004": "Rahul (demo)",
  });
  function chooseStudent(id) {
    localStorage.studentId = id;
    setUser(id);
    go(view === 3 ? 0 : view);
  }
  const [owner, setOwner] = useState("");
  const [events, setEvents] = useState([]);
  const [mine, setMine] = useState(new Map());
  const [query, search] = useState("");
  const [filter, setFilter] = useState("");
  const [requestedPage, setPage] = useState(0);
  const [selected, select] = useState("");
  const [version, refresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, fail] = useState("");
  const [message, notify] = useState("");
  const [busy, setBusy] = useState(false);
  const nav = org ? organizer : student;
  const owners = [
    ...new Set(events.map((e) => e.organizer_id).filter(Boolean)),
  ];
  const current = owners.includes(owner) ? owner : owners[0];
  const owned = org ? events.filter((e) => e.organizer_id === current) : events;
  const list = view === 2 && !org ? owned.filter((e) => mine.has(e.id)) : owned;
  const filtered = list.filter(
    (e) =>
      e.title.toLowerCase().includes(query.toLowerCase()) &&
      (!filter || e.status?.toLowerCase() === filter),
  );
  const page = Math.max(
    0,
    Math.min(requestedPage, Math.ceil(filtered.length / size) - 1),
  );
  const shown = filtered.slice(page * size, (page + 1) * size);
  const detail = owned.some((e) => e.id === selected)
    ? selected
    : org && view === 2
      ? owned[0]?.id
      : null;
  const reload = () => refresh((n) => n + 1);
  function go(index) {
    navigate(index);
    search("");
    setFilter("");
    setPage(0);
    select("");
    notify("");
  }
  useEffect(() => {
    const focus = () => {
      if (!document.hidden && view !== 3 && !busy) reload();
    };
    window.addEventListener("focus", focus);
    return () => window.removeEventListener("focus", focus);
  }, [view, busy]);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    fail("");
    Promise.all([
      request("events", signal),
      org
        ? []
        : request(
            "me/registrations?user_id=" + encodeURIComponent(user),
            signal,
          ),
    ])
      .then(([rows, registrations]) => {
        if (!signal.aborted) {
          setEvents(rows);
          setMine(new Map(registrations.map((r) => [r.event_id, r.id])));
        }
      })
      .catch((e) => {
        if (!signal.aborted) fail(e.message);
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [version, user, org]);
  async function register(id) {
    const cancelId = mine.get(id);
    setBusy(true);
    notify("");
    try {
      await request(
        cancelId
          ? "registrations/" + encodeURIComponent(cancelId)
          : "registrations",
        new AbortController().signal,
        {
          user_id: user,
          event_id: id,
        },
        cancelId,
      );
      notify(cancelId ? "Registration cancelled." : "Registration confirmed.");
      reload();
    } catch (e) {
      if (cancelId) return e.message;
      notify(e.message + " Check My Registrations before retrying.");
      reload();
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="shell">
      <aside>
        <strong>
          <GraduationCap /> CampusConnect
        </strong>
        <nav>
          {nav.map(([label, Icon], i) => (
            <button
              key={label}
              disabled={busy}
              className={view === i ? "active" : ""}
              onClick={() => go(i)}
            >
              <Icon />
              {label}
            </button>
          ))}
        </nav>
      </aside>
      <div>
        <header>
          <b>
            {org ? "Organizer" : "Student"} {nav[view][0]}
          </b>
          <button aria-label="Refresh" disabled={busy} onClick={reload}>
            <RefreshCw />
          </button>
          <select
            aria-label="Role"
            disabled={busy}
            value={org ? "Organizer" : "Student"}
            onChange={(e) => {
              const role = e.target.value === "Organizer";
              history.replaceState(null, "", role ? "/organizer" : "/");
              setOrg(role);
              go(0);
            }}
          >
            <option>Student</option>
            <option>Organizer</option>
          </select>
        </header>
        <main>
          {message && <p role="status">{message}</p>}
          {org ? (
            <label>
              Organizer ID · Read only{" "}
              <select
                aria-label="Organizer ID"
                value={current || ""}
                onChange={(e) => {
                  setOwner(e.target.value);
                  go(view);
                }}
              >
                {owners.map((id) => (
                  <option key={id}>{id}</option>
                ))}
              </select>
            </label>
          ) : (
            <label>
              Student{" "}
              <select
                aria-label="Choose student"
                disabled={busy}
                value={user}
                onChange={(e) =>
                  e.target.value === "manual"
                    ? go(3)
                    : chooseStudent(e.target.value)
                }
              >
                {Object.entries(students).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
                {!students[user] && <option value={user}>{user}</option>}
                <option value="manual">Enter another student ID…</option>
              </select>
            </label>
          )}
          {loading && view !== 3 ? (
            <p>Loading campus events…</p>
          ) : error && view !== 3 ? (
            <p role="alert">
              {error} <button onClick={reload}>Retry</button>
            </p>
          ) : view === 3 ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const id = e.target.elements.student.value.trim().toLowerCase();
                chooseStudent(id);
              }}
            >
              <h1>Student Profile</h1>
              <p>
                Use an existing attendee UUID. This public demo has no sign-in.
              </p>
              <input
                name="student"
                defaultValue={user}
                required
                pattern="[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}"
              />
              <button className="primary">Use student ID</button>
            </form>
          ) : (
            <>
              {detail ? (
                <>
                  <div className="row">
                    <h1>{org ? "Participants" : "Event details"}</h1>
                    <button disabled={busy} onClick={() => go(org ? 1 : view)}>
                      Back to events
                    </button>
                  </div>
                  {org && (
                    <select
                      aria-label="Event"
                      value={detail}
                      onChange={(e) => select(e.target.value)}
                    >
                      {owned.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.title}
                        </option>
                      ))}
                    </select>
                  )}
                  <Event
                    setStudents={setStudents}
                    key={detail}
                    id={detail}
                    org={org}
                    registered={mine.has(detail)}
                    register={register}
                    busy={busy}
                  />
                </>
              ) : (
                <>
                  {view === 0 ? (
                    <>
                      <div className="row">
                        <h1>{org ? "Organizer overview" : "Welcome back"}</h1>
                        <button className="primary" onClick={() => go(1)}>
                          {nav[1][0]}
                        </button>
                      </div>
                      <div className="grid">
                        {[
                          [org ? "Your events" : "Campus events", owned.length],
                          [
                            "Open status (includes full)",
                            owned.filter((e) => status(e, 0) === "Open").length,
                          ],
                          [
                            org ? "Closed events" : "My registrations",
                            org
                              ? owned.filter((e) => status(e, 0) === "Closed")
                                  .length
                              : mine.size,
                          ],
                        ].map(([label, n]) => (
                          <section key={label}>
                            {label}
                            <h1>{n}</h1>
                          </section>
                        ))}
                      </div>
                      <h2>{org ? "Your events" : "Campus events"}</h2>
                    </>
                  ) : (
                    <>
                      <h1>{nav[view][0]}</h1>
                      <div className="row">
                        <input
                          type="search"
                          placeholder="Search events"
                          value={query}
                          onChange={(e) => {
                            search(e.target.value);
                            setPage(0);
                          }}
                        />
                        <select
                          aria-label="Event status"
                          value={filter}
                          onChange={(e) => {
                            setFilter(e.target.value);
                            setPage(0);
                          }}
                        >
                          <option value="">All statuses</option>
                          {[
                            ...new Set(
                              list
                                .map((e) => e.status?.toLowerCase())
                                .filter(Boolean),
                            ),
                          ].map((s) => (
                            <option key={s}>{s}</option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}
                  <div className="grid">
                    {shown.map((e) => (
                      <Event
                        setStudents={setStudents}
                        key={e.id}
                        event={e}
                        org={org}
                        registered={mine.has(e.id)}
                        register={register}
                        busy={busy}
                        open={() => {
                          if (org) navigate(2);
                          select(e.id);
                        }}
                      />
                    ))}
                  </div>
                  {!shown.length && <p>No events to display.</p>}
                  {view !== 0 && (page > 0 || filtered.length > size) && (
                    <div className="row">
                      <button
                        disabled={!page}
                        onClick={() => setPage(page - 1)}
                      >
                        Previous
                      </button>
                      Page {page + 1}
                      <button
                        disabled={(page + 1) * size >= filtered.length}
                        onClick={() => setPage(page + 1)}
                      >
                        Next
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
function exportRoster(rows) {
  const quote = (value) => {
    const text = String(value ?? "");
    return (
      '"' +
      (/^\s*[=+@-]/.test(text) ? "'" : "") +
      text.replaceAll('"', '""') +
      '"'
    );
  };
  const data = [
    ["Email", "User ID", "Role", "Registered"],
    ...rows.map((r) => [r.user?.email, r.user_id, r.user?.role, r.created_at]),
  ];
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([data.map((row) => row.map(quote).join(",")).join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }),
  );
  link.download = "participants.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function Event({
  setStudents,
  event,
  id = event?.id,
  org,
  registered,
  register,
  busy,
  open,
}) {
  const [item, setItem] = useState(event);
  const [confirming, setConfirming] = useState(false);
  const [cancelError, setCancelError] = useState("");
  const [rows, setRows] = useState(null);
  const [count, setCount] = useState(null);
  const [error, setError] = useState("");
  const [q, search] = useState("");
  useEffect(() => {
    const c = new AbortController();
    Promise.all([
      event || request("events/" + encodeURIComponent(id), c.signal),
      request(roster(id), c.signal),
    ])
      .then(([data, { people, count }]) => {
        if (c.signal.aborted) return;
        setItem(data);
        setRows(people);
        setCount(count);
        // Reuse roster data because Flask has no student directory endpoint.
        setStudents((previous) => {
          const next = { ...previous };
          for (const { user_id, user } of people) {
            if (["attendee", "student"].includes(user?.role?.toLowerCase()))
              next[user_id] ??= user.email || user_id;
          }
          return next;
        });
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      });
    return () => c.abort();
  }, [id, event, setStudents]);
  if (!item) return <p>{error || "Loading details…"}</p>;

  const state = error ? "Unavailable" : rows ? status(item, count) : "Checking";
  const label = registered
    ? "Cancel registration"
    : state === "Open"
      ? "Register"
      : state;
  const index = [...id].reduce((sum, v) => sum + v.charCodeAt(0), 0) % 4;
  const Icon = [CodeXml, Cpu, Cloud, Layers][index];
  const people = rows?.filter((r) =>
    (r.user?.email + " " + r.user_id).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <article>
      <div className={"banner b" + index}>
        <Icon />
        <span className={state}>{state}</span>
      </div>
      <section>
        <h3>{item.title}</h3>
        {!open && <p>Organizer · {item.organizer_id}</p>}
        {error ? (
          <p role="alert">{error}</p>
        ) : (
          rows && (
            <>
              <p>
                {count} registered ·{" "}
                {item.capacity == null
                  ? "Unlimited seats"
                  : Math.max(0, item.capacity - count) +
                    " of " +
                    item.capacity +
                    " seats left"}
              </p>
              {item.capacity > 0 && (
                <progress
                  max={item.capacity}
                  value={Math.max(0, item.capacity - count)}
                  aria-label="Remaining seats"
                />
              )}
            </>
          )
        )}
        {cancelError && <p role="alert">{cancelError}</p>}
        <div className="row">
          {!org && registered && confirming ? (
            <>
              <button
                className="primary"
                disabled={busy}
                onClick={async () => {
                  setCancelError("");
                  const failure = await register(id);
                  if (failure) {
                    setCancelError(failure);
                    setConfirming(false);
                  }
                }}
              >
                {busy ? "Cancelling…" : "Confirm cancellation"}
              </button>
              <button disabled={busy} onClick={() => setConfirming(false)}>
                Keep registration
              </button>
            </>
          ) : (
            !org && (
              <button
                className="primary"
                disabled={busy || (!registered && state !== "Open")}
                onClick={() =>
                  registered ? setConfirming(true) : register(id)
                }
              >
                {label}
              </button>
            )
          )}
          {open && !confirming && (
            <button disabled={busy} onClick={open}>
              {org ? "View participants" : "Details"}
            </button>
          )}
        </div>
        {org && !open && people && (
          <>
            <button
              disabled={!people.length}
              onClick={() => exportRoster(people)}
            >
              Export CSV
            </button>
            <input
              type="search"
              placeholder="Search participants"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            {people.map((r) => (
              <p key={r.id}>
                {r.user?.email || r.user_id} · {r.user?.role || "Attendee"}
              </p>
            ))}
            {!people.length && <p>No matching participants</p>}
          </>
        )}
      </section>
    </article>
  );
}
createRoot(document.getElementById("root")).render(<App />);
