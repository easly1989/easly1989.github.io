// The owner's way in. The room's test switches (the address's ?light, ?pc, ?radio, ?weather, ?toys, ?odds, ?bench, ?ao, ?willy and the debug panel, which `?debug` asks for) work only for
// someone who has given the passphrase, so a reader who types one into the address bar gets the room as it is. The passphrase is never in the repo: gl/debug-key.js holds its
// PBKDF2 hash (tools/debug-key.py writes it, and the owner runs that), and none is a gate that stays shut. This keeps a reader from the switches; it is not security, since
// the page and its code are public and what a switch does touches only the browser that asks. A good answer is kept for the tab (`debug-ok`, sessionStorage).

import { KEY } from "./debug-key.js";

const NAME = "debug-ok";

export const unlocked = () => {
  try {
    return !!KEY.hash && sessionStorage.getItem(NAME) === KEY.hash;
  } catch (e) {
    return false;
  }
};

// the address's query as the room reads it: whole for the owner, empty for anyone else
export const search = () => (unlocked() ? location.search : "");
export const param = (name) => new URLSearchParams(search()).get(name);

const bytes = (hex) => Uint8Array.from(hex.match(/../g) || [], (h) => parseInt(h, 16));
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function right(pass) {
  if (!KEY.hash || !crypto.subtle) return false;
  try {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: bytes(KEY.salt), iterations: KEY.iterations, hash: "SHA-256" }, key, 256);
    return hex(bits) === KEY.hash;
  } catch (e) {
    return false; // (an engine that refuses a blank passphrase)
  }
}

// asks for the passphrase in a small dialog; true once it is right (and kept), false if the owner gives up
export function ask() {
  return new Promise((done) => {
    const d = document.createElement("dialog");
    d.style.cssText = "font:14px/1.5 system-ui,sans-serif;padding:16px 18px;border:1px solid #888;border-radius:6px";
    d.innerHTML = '<form method="dialog"><label>Passphrase<br><input type="password" autocomplete="off" style="width:16em"></label> <button>Open</button> <button value="cancel" formnovalidate>Cancel</button> <output style="color:#b3261e"></output></form>';
    const input = d.querySelector("input"),
      out = d.querySelector("output");
    d.querySelector("form").addEventListener("submit", async (e) => {
      if (e.submitter && e.submitter.value === "cancel") return;
      e.preventDefault();
      if (await right(input.value)) {
        try {
          sessionStorage.setItem(NAME, KEY.hash);
        } catch (err) {}
        d.close("ok");
      } else {
        out.textContent = !KEY.hash ? "No key is set." : !crypto.subtle ? "Needs a secure address (https or localhost)." : "No.";
        input.value = "";
      }
    });
    d.addEventListener("close", () => {
      d.remove();
      done(d.returnValue === "ok");
    });
    document.body.append(d);
    d.showModal();
  });
}
