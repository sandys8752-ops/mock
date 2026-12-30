const base = (import.meta.env.VITE_API_URL || "").trim().replace(/\/+$/, "");
export async function request(path, signal, body) {
  if (
    !/^https:\/\/[^/?#]+$/.test(base) &&
    !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)
  )
    throw Error("Set VITE_API_URL to the HTTPS API origin and rebuild.");
  const response = await fetch(base + "/api/" + path, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(90000)]),
    credentials: "omit",
    cache: "no-store",
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw Error(data?.error || "API request failed (" + response.status + ")");
  if (body) {
    if (
      response.status !== 201 ||
      !data?.id ||
      data.event_id !== body.event_id ||
      data.user_id !== body.user_id
    )
      throw Error("Could not verify the saved registration.");
  } else if (path.startsWith("events/") && !path.endsWith("/registrations")) {
    if (!validEvent(data) || path !== "events/" + encodeURIComponent(data.id))
      throw Error("Invalid event details");
  } else {
    if (!Array.isArray(data)) throw Error("Expected a list from the API");
    if (
      path === "events"
        ? !data.every(validEvent)
        : !data.every((row) => row?.id && row.event_id && row.user_id)
    )
      throw Error("Invalid data returned by the API");
  }
  return data;
}
function validEvent(event) {
  return (
    typeof event?.id === "string" &&
    typeof event.title === "string" &&
    (event.status == null || typeof event.status === "string") &&
    (event.capacity == null ||
      (Number.isInteger(event.capacity) && event.capacity >= 0))
  );
}
export const roster = (id) =>
  "events/" + encodeURIComponent(id) + "/registrations";
export function status(event, count) {
  if (
    event.status &&
    !["active", "open", "published"].includes(event.status.toLowerCase())
  )
    return "Closed";
  if (event.capacity != null && count >= event.capacity) return "Full";
  return "Open";
}
