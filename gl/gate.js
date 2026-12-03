// Where the room's test switches and the debug panel work: on the owner's own machine only. The address's ?light, ?pc, ?radio, ?weather, ?wind, ?toys, ?review, ?odds, ?bench, ?ao, ?willy and ?shell, and `room-shell` and `room-willy` in storage, and the
// debug panel (`?debug`), are read when the page is served from localhost, 127.0.0.1, [::1] or *.localhost (the owner's `python checks/serve.py`; a LAN address is not) and are ignored on the live site, so a reader who types one gets the room as it is.
// Nothing to give and nothing to keep: the host is the key. It is not security (the code is public, and a switch only touches the browser that asks), only a way not to show the owner's tools.

export const unlocked = () => {
  const h = location.hostname;
  return h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h.endsWith(".localhost");
};

// the address's query as the room reads it: whole on the owner's machine, empty anywhere else
export const search = () => (unlocked() ? location.search : "");
export const param = (name) => new URLSearchParams(search()).get(name);
