// The old computer's state in the scene (issue #160, ticket 11): off, starting up, ready at its prompt; the picture on its screen (a CRT's: green letters, scan lines;
// at the start the power-on self test of an old DOS or early Unix machine, memory counting up, the floppy read, the system's name, then the prompt, as the former CSS room's boot
// had it); its power light (green, flickering while it starts, yellow while the disk is read, at random now and then when it is ready, red for an error, out when it
// is off); and its speaker, which silences every sound of the site, the room's (crt.js) and the radio's. gl/lighting.js draws what it says; what it
// types at its prompt on the way into the console (`type`, gl/moves.js `enterConsole`, ticket 14), and the session's `pc:on`, which the console asks for. The machine that breaks is gl/broken.js's: `halt` is what its switch does when it is fried, and `error` is the light's red.

import { THREE } from "./kit.js";
import { search } from "./gate.js";

const READY = 3300; // ms from the switch to the prompt
const HALT = 2400; // ms a fried machine burns red
// what the console shows, at its foot, when it opens (terminal.html): the end of its list of commands, the way to complete a word, the uptime
const CONSOLE = ["sound [on|off]     the computer's noises", "clear              wipe the screen", "exit               back to the bench", "Tab completes a word; Tab again", "offers the next; Enter takes it.", "", "Uptime: 37 days. The cat's: 41."];
const HEX = ["7C00 EA 05 7C 00 00", "7C05 31 C0 8E D8 8E", "7C0A D0 BC 00 7C FB"];
const PROMPT = "carlo@bench:~$ ";
const WILLY = "pc:willy"; // sessionStorage: the letters Willy has typed, for the console
const ON = "pc:on"; // sessionStorage: the computer is on and waits at its prompt (the console, terminal.html, shows its red FATAL screen without it)
const noLetters = () => {
  try {
    sessionStorage.removeItem(WILLY);
  } catch (e) {}
};
const flag = (on) => {
  try {
    if (on) sessionStorage.setItem(ON, "1");
    else sessionStorage.removeItem(ON);
  } catch (e) {}
};
const reduced = () => (window.reducedMotion ? window.reducedMotion() : matchMedia("(prefers-reduced-motion: reduce)").matches);

// what is on the screen t ms after the switch
function bootLines(t) {
  const out = [];
  out.push("BENCH BIOS 1.07  (C) 1989");
  if (t >= 250) out.push("CPU 80286  12 MHZ");
  if (t >= 450) out.push("MEMORY TEST " + String(t >= 1150 ? 640 : Math.floor(((t - 450) / 700) * 10) * 64).padStart(3, " ") + "K" + (t >= 1150 ? " OK" : ""));
  if (t >= 1250) out.push("FLOPPY A: 360K OK");
  if (t >= 1400) out.push("FIXED DISK 0: NONE");
  if (t >= 1700) out.push("BOOT FROM A:");
  HEX.forEach((h, i) => t >= 2000 + i * 90 && out.push(h));
  if (t >= 2600) out.push("BENCH/OS 1.07");
  if (t >= 3100) out.push("");
  return out;
}

export function createPc(light) {
  const cv = document.createElement("canvas"),
    K = 2,
    W = 248 * K,
    H = 184 * K;
  cv.width = W;
  cv.height = H;
  const g = cv.getContext("2d");
  const texture = new THREE.CanvasTexture(cv);
  texture.colorSpace = THREE.SRGBColorSpace;
  const crt = () => window.CRT;
  // (someone reached the console without the computer on, and it was fried: it does not start again, as the CSS room's did not; its broken look is the second part of ticket 14)
  const fried = () => {
    try {
      return !!localStorage.getItem("pc:fried");
    } catch (e) {
      return false;
    }
  };
  const stored = () => {
    try {
      // (an address that says on or off, ?pc=, is the visit's own word: the session's does not beat it)
      return !fried() && !new URLSearchParams(search()).has("pc") && !!sessionStorage.getItem(ON);
    } catch (e) {
      return false;
    }
  };
  // the console's red FATAL screen (terminal.html), on the same tube: five flickers, then steady
  function paintFatal(now) {
    const t = now - pc.haltAt,
      dim = !reduced() && t < 600 && Math.floor(t / 60) % 2 === 1,
      key = "fatal" + dim;
    if (key === pc.key) return false;
    pc.key = key;
    g.setTransform(1, 0, 0, 1, 0, 0);
    const bg = g.createRadialGradient(W / 2, H * 0.48, 0, W / 2, H * 0.48, W * 0.7);
    bg.addColorStop(0, "#2a0604");
    bg.addColorStop(0.62, "#100201");
    bg.addColorStop(1, "#000");
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    g.globalAlpha = dim ? 0.35 : 1;
    g.font = '26px "VT323", monospace';
    g.fillStyle = "#ff5a4e";
    g.shadowColor = "rgba(255,90,78,0.8)";
    g.shadowBlur = 8;
    g.fillText("FATAL ERROR 0x0000DEAD", 22, 70);
    g.fillText("SYSTEM HALTED.", 22, 99);
    g.shadowBlur = 0;
    g.globalAlpha = 1;
    g.fillStyle = "rgba(0,0,0,0.32)";
    for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
    g.fillStyle = "rgba(0,0,0,0.18)";
    for (let x = 0; x < W; x += 3) g.fillRect(x, 0, 1, H);
    const vig = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.62);
    vig.addColorStop(0.58, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(0,0,0,0.55)");
    g.fillStyle = vig;
    g.fillRect(0, 0, W, H);
    texture.needsUpdate = true;
    return true;
  }
  const pc = {
    canvas: cv, // (what is on the screen: the console's picture is taken of it)
    typed: "", // (what has been typed at the prompt: the keys that go down before the console opens)
    state: !fried() && (light.sources.screen || stored()) ? "ready" : "off", // off, booting, ready (the address can set it ready: ?pc=1; a visit that left it on finds it on)
    at: 0,
    error: false,
    texture,
    nextDisk: 0,
    diskUntil: 0,
    key: "",
    flick: { at: 0, v: 1 },
    halted: false, // (the fried machine, switched on: its screen burns red a moment and dies)
    get on() {
      return pc.state !== "off" || pc.halted;
    },
    power(on) {
      if (on && fried()) return pc.halt(); // (each press starts it again, as the CSS room's did)
      if (on === pc.on || pc.halted) return;
      const now = performance.now();
      crt()?.clack?.();
      pc.state = on ? (reduced() ? "ready" : "booting") : "off";
      pc.at = now;
      pc.key = "";
      pc.typed = "";
      noLetters();
      flag(pc.state === "ready");
      pc.nextDisk = now + 4000 + Math.random() * 6000;
      if (on && !reduced()) setTimeout(() => pc.state === "booting" && now === pc.at && crt()?.floppy?.(1.1), 1750); // (it boots from drive A:)
      light.source("screen", on);
    },
    // a fried machine, switched on: the glass is dark, the tube burns red behind the cracks with the console's FATAL, five flickers and then steady, the light blinks red, a crackle, a few puffs of smoke; after
    // 2.4 s it is dead again. Under reduced motion it is the same, with no flicker, no crackle of motion and no smoke.
    halt() {
      const now = performance.now();
      pc.halted = true;
      pc.haltAt = now;
      clearTimeout(pc.haltTimer);
      pc.haltTimer = setTimeout(() => pc.step(performance.now() + 1), HALT + 20); // (its own clock: under reduced motion the screen is not ticked)
      pc.key = "";
      light.source("screen", true);
      crt()?.fizz?.();
      window.ROOMGL?.broken?.puff?.();
      window.dispatchEvent(new Event("gl-redraw"));
    },
    // the state's own changes, at `now`
    step(now) {
      if (pc.halted && now - pc.haltAt >= HALT) {
        pc.halted = false;
        pc.key = "";
        light.source("screen", false);
        window.dispatchEvent(new Event("gl-redraw"));
      }
      if (pc.state === "booting" && now - pc.at >= READY) (pc.state = "ready"), flag(true);
      if (pc.state === "ready" && now >= pc.nextDisk) {
        pc.diskUntil = now + 60 + Math.random() * 240; // (the disk is read, now and then)
        pc.nextDisk = now + 3000 + Math.random() * 11000;
      }
    },
    // the power light now: its colour and how lit it is, 0 to 1
    led(now) {
      if (!pc.on) return { color: "#3dff6a", k: 0 };
      if (pc.halted) return now - pc.haltAt < 1000 || reduced() ? { color: "#ff3b2a", k: 1 } : { color: "#3dff6a", k: 0.15 }; // (red for a second: the CSS room's two blinks)
      if (pc.error) return { color: "#ff3b2a", k: 1 };
      const t = now - pc.at;
      if (pc.state === "booting" && !reduced()) {
        // (flickering as it starts; yellow while the floppy is read, flickering too)
        if (now - pc.flick.at > 70) pc.flick = { at: now, v: 0.35 + 0.65 * Math.random() };
        return t > 1700 && t < 2600 ? { color: "#ffd23d", k: pc.flick.v } : { color: "#3dff6a", k: pc.flick.v };
      }
      return now < pc.diskUntil && !reduced() ? { color: "#ffd23d", k: 1 } : { color: "#3dff6a", k: 1 };
    },
    // the picture, drawn again when it has changed: the lines so far, the cursor blinking at the prompt
    paint(now) {
      if (pc.halted) return paintFatal(now);
      const t = pc.state === "ready" ? READY + 1 : now - pc.at,
        lines = bootLines(t);
      const ready = t >= READY,
        cursor = reduced() || Math.floor(now / 500) % 2 === 0;
      const key = lines.join("|") + ready + (ready || t > 0 ? cursor : "") + pc.typed;
      if (key === pc.key) return false;
      pc.key = key;
      g.setTransform(1, 0, 0, 1, 0, 0);
      // the console's own tube (terminal.html): one green phosphor on black, in its pixel font, under scan lines and the grille of the phosphor, the picture curving away at its edges
      const bg = g.createRadialGradient(W / 2, H * 0.48, 0, W / 2, H * 0.48, W * 0.7);
      bg.addColorStop(0, "#062a12");
      bg.addColorStop(0.62, "#021007");
      bg.addColorStop(1, "#000");
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);
      g.font = '26px "VT323", monospace';
      g.fillStyle = "#52ff7d";
      g.shadowColor = "rgba(82,255,125,0.5)";
      g.shadowBlur = 8;
      // (starting up, the self test; waiting, the end of what the console shows when it opens, so that the screen goes on into it: the last of its commands, the uptime, the prompt)
      const shown = ready ? [...CONSOLE, PROMPT + pc.typed] : lines;
      shown.slice(-12).forEach((l, i) => g.fillText(l, 22, 40 + i * 29));
      if (cursor) {
        const n = Math.min(12, shown.length),
          x = 22 + g.measureText(shown[shown.length - 1] || "").width;
        g.fillRect(x + 2, 40 + (n - 1) * 29 - 20, 12, 22);
      }
      g.shadowBlur = 0;
      g.fillStyle = "rgba(0,0,0,0.32)";
      for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
      g.fillStyle = "rgba(0,0,0,0.18)";
      for (let x = 0; x < W; x += 3) g.fillRect(x, 0, 1, H);
      const vig = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.62);
      vig.addColorStop(0.58, "rgba(0,0,0,0)");
      vig.addColorStop(1, "rgba(0,0,0,0.55)");
      g.fillStyle = vig;
      g.fillRect(0, 0, W, H);
      texture.needsUpdate = true;
      return true;
    },
    fried, // (whether the console was reached without the computer on: it is broken, and does not start)
    // the room back from the console (the back/forward cache): what the console did is what the room is: a fried machine is off, the flag is as the state is, and the sound is as the console left it
    resync() {
      pc.typed = "";
      pc.key = "";
      if (fried() && pc.on && !pc.halted) {
        pc.state = "off";
        light.source("screen", false);
      }
      if (fried()) {
        window.ROOMGL?.broken?.refresh?.();
        window.ROOMGL?.broken?.puff?.(); // (it smokes, coming back from the console where it was fried)
      }
      flag(pc.state === "ready");
      try {
        window.CRT?.mute?.(localStorage.getItem("pc:mute") === "1");
        window.ROOMGL?.hifi?.sync?.(localStorage.getItem("pc:mute") === "1");
        window.RADIO?.mute?.(localStorage.getItem("pc:mute") === "1");
      } catch (e) {}
    },
    // a key at the prompt (a character): it shows after it
    type(c) {
      if (pc.state === "ready") pc.typed += c;
    },
    // a key Willy's paw presses (a lowercase letter, softly): it shows at the prompt, and is kept for the console, which shows it when it opens (sessionStorage `pc:willy`, at most
    // `max` of them, and only while the computer is on at its prompt); false once there are enough or the computer is not waiting
    pawKey(c, max = 24) {
      if (pc.state !== "ready" || !/^[a-z]$/.test(c)) return false;
      let kept = "";
      try {
        kept = sessionStorage.getItem(WILLY) || "";
      } catch (e) {}
      if (kept.length >= max || pc.typed.length >= max) return false; // (the screen's line too, where storage does not answer)
      try {
        sessionStorage.setItem(WILLY, kept + c);
      } catch (e) {}
      pc.typed = kept + c; // (the prompt shows what the console will: his letters, and none of an earlier line)
      crt()?.key?.(0.5);
      return true;
    },
    // the speaker: every sound of the site, the room's and the radio's, on or off
    soundOn: () => !(window.CRT && window.CRT.muted()),
    // the speaker hung in the corner (gl/hifi.js) is told first: its cable is cut, with a crackle, and then the sound goes; or it is mended, and then the sound is back. Under reduced
    // motion at once.
    toggleSound() {
      const c = crt();
      if (!c || pc.soundBusy) return;
      const mute = !c.muted();
      const still = window.reducedMotion ? window.reducedMotion() : matchMedia("(prefers-reduced-motion: reduce)").matches;
      const apply = () => {
        try {
          c.mute(mute);
          window.RADIO?.mute?.(mute);
          window.ROOMGL?.hifi?.sync(mute); // (the cable is as the sound is, whatever happened to the event: it was not there yet, or the sound was changed from elsewhere)
          if (!mute) setTimeout(c.clack, 120); // (once its volume has come up)
        } finally {
          pc.pendingMute = null;
          pc.soundBusy = false;
          window.dispatchEvent(new Event("gl-redraw")); // (what shows the state of the sound: the link layer)
        }
      };
      // (kept at once, so that a page left during the crackle or the mending is the one the reader chose; only the sound waits)
      try {
        localStorage.setItem("pc:mute", mute ? "1" : "0");
      } catch (e) {}
      pc.pendingMute = mute;
      if (!still) pc.soundBusy = true; // (before it is told: a second press waits while the cable is cut or mended)
      window.dispatchEvent(new CustomEvent("gl-sound", { detail: { mute } }));
      window.dispatchEvent(new Event("gl-redraw")); // (the button already says what it will be)
      if (still) return apply();
      try {
        if (mute) c.crackle?.();
      } catch (e) {
        console.warn("[pc] no crackle", e);
      }
      setTimeout(apply, mute ? 420 : 1150); // (the crackle, or the mending)
    },
    soundBusy: false,
    pendingMute: null, // (what the sound is going to be, while the cable is cut or mended: null when it is not)
  };
  // (the light's screen source can be set by others, the debug panel: the computer follows it)
  light.onChange(() => {
    const on = !!light.sources.screen;
    if (on !== pc.on) {
      pc.state = on ? "ready" : "off";
      pc.key = "";
      pc.typed = "";
      if (!on) noLetters();
      flag(on);
    }
  });
  if (fried() && light.sources.screen) light.source("screen", false);
  if (pc.state === "ready" && !light.sources.screen) light.source("screen", true); // (left on by the visit: its light is on too)
  flag(pc.state === "ready");
  // the console's pixel font, the same one it takes (terminal.html), asked for and the screen drawn again once it is there
  if (!document.querySelector('link[href*="VT323"]')) {
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=VT323&display=swap";
    document.head.append(l);
  }
  document.fonts.load('26px "VT323"').then(() => (pc.key = ""), () => {});
  document.fonts.ready.then(() => (pc.key = "")); // (drawn again in the site's fonts once they are there)
  return pc;
}
