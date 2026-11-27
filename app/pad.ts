// app/pad.ts — a controller, and the keyboard standing in for one.
//
// The game is built for a stick. Everything below exists to turn a physical
// hand into the four things game/run.ts will accept — a direction with a
// magnitude, a grip, a burst, and a handful of one-shot presses — and to make a
// keyboard produce the same shape so nobody is locked out.
//
// WHY THE DEADZONE IS RADIAL. Treating the axes separately squares off the
// diagonals: a stick pushed to its corner reads 1.0 on both, which is a
// magnitude of 1.41, and since the magnitude here IS the trap offset, a player
// would get forty percent more reach on the diagonals than on the cardinals.
// The magnitude is taken from the vector, rescaled from the edge of the
// deadzone, and clamped once.
//
// WHY THERE IS A CURVE ON IT. The stick sets a distance, not a speed, and the
// interesting part of that distance is the first third — a small offset is a
// slow, precise approach to something you are trying not to shove. A mild
// exponential gives that back without costing anything at full deflection.
//
// Xbox / XInput button order, which is what the Gamepad API's "standard"
// mapping reports: A B X Y, LB RB, LT RT, Back Start.

const DEADZONE = 0.22;
const CURVE = 1.35;
/** A trigger past this counts as pulled. */
const TRIGGER = 0.35;
/** Glass-only guard for moving every plane in the channel at once. */
export const TOUCH_RETUNE_HOLD = 400;

export interface Intent {
  /** Direction and magnitude, 0..1. The trap offset, not a velocity. */
  move: { x: number; y: number };
  grip: boolean;
  /** One-shot: true only on the frame the button went down. */
  dash: boolean;
  place: boolean;
  /** Hold to grow an organelle; release a short press to place a cell. */
  placeDown: boolean;
  /** Take the building you are standing on back into your hand. One-shot. */
  lift: boolean;
  /** Held: lift on release, or leave a lure standing if held long enough. */
  liftDown: boolean;
  crown: boolean;
  /** The throne button, HELD rather than tapped. Tap it to feed, hold it to
   *  crown: an act you cannot undo should not be the same gesture as one you
   *  make sixty times a run. */
  crownDown: boolean;
  /** -1, 0 or +1: step the selected cell. One-shot. */
  cycle: number;
  /** Start / A / Space on a menu. One-shot. */
  confirm: boolean;
  /** Stop the world. One-shot. */
  pause: boolean;
  /** -1, 0 or +1: step the channel's harmonic. One-shot. Moves EVERY plane. */
  depth: number;
  /**
   * Antinode II. -1, 0 or +1: inflate a vesicle and change plane ALONE, toward
   * the floor or the ceiling. One-shot. The d-pad, the wheel, and the touch
   * RISE / SINK buttons; the whole-channel retune moved to [ and ].
   */
  rise: number;
  /**
   * Antinode II. Held: throw what you hold in this direction. The right stick
   * (twin-stick) or the arrow keys give a direction of their own; RB, L and the
   * touch FIRE button give `fireAlong`, and the game throws along your heading.
   */
  fire: { x: number; y: number } | null;
  fireAlong: boolean;
  /**
   * Antinode II. FOLD: tap to string the selected cell onto the chain in your
   * hand, hold to let the chain go into the water, where your grip folds it.
   * G on keys, L3 on a pad (outside an Expedition, where L3 is the forge).
   */
  fold: boolean;
  foldDown: boolean;
  /** Call on your companion: its one active, on a cooldown. One-shot. */
  call: boolean;
  /** Open the crystal forge (V or left-stick click). */
  forge?: boolean;
  /**
   * Cross-phase trim, -1..1, HELD: the right stick's horizontal, or Z / X.
   * The right stick was the one thing on the pad nothing used, and a phase
   * shifter is an analogue knob. Only an expedition reads it.
   */
  trim?: number;
  mute: boolean;
}

/** How far the right stick must be pushed before it fires. Past the deadzone,
 *  so resting a thumb on it does not empty your hand. */
const FIRE_STICK = 0.35;

const NOTHING: Intent = {
  move: { x: 0, y: 0 }, grip: false, dash: false, place: false, placeDown: false,
  lift: false, liftDown: false,
  crown: false, crownDown: false, cycle: 0, confirm: false, pause: false,
  depth: 0, rise: 0, fire: null, fireAlong: false, fold: false, foldDown: false, call: false, mute: false,
};

/** Buttons in the standard mapping, by the name written on an Xbox pad. */
const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7, BACK = 8, START = 9;
/** The right stick pressed in, and the d-pad's sideways pair. */
const R3 = 11, LEFT = 14, RIGHT = 15;

interface Layout {
  grip: number[]; dash: number[]; place: number[]; lift: number[]; crown: number[];
  prev: number[]; next: number[]; confirm: number[]; pause: number[];
  up: number[]; down: number[]; call: number[]; mute: number[];
  /** Antinode II: throw along your heading. */
  fire: number[];
}

// NOTHING THAT WAS ALREADY BOUND MOVED. The call went on the right stick's
// click, which nothing used, and the d-pad's sideways pair steps the rack both
// ways — a rack that reaches a hundred cells cannot be walked one way only.
//
// ANTINODE II took RB off grip (RT still grips) and made it FIRE, and the
// d-pad's up and down change plane instead of retuning the whole channel. The
// right stick aims and fires, twin-stick, except on an Expedition, where it
// is still the cross-phase trim and RB is how you shoot.
const STANDARD: Layout = {
  grip: [RT], dash: [A, LT], place: [X], lift: [LB], crown: [Y],
  prev: [LEFT], next: [B, RIGHT], confirm: [START, A], pause: [START],
  up: [12], down: [13], call: [R3], mute: [BACK], fire: [RB],
};

/**
 * For a pad the browser did not recognise.
 *
 * The spec only promises the order above for pads it has a mapping for;
 * everything else arrives as mapping "" with the axes and buttons in whatever
 * order the driver felt like, and then index 9 is not Start and index 0 is not
 * A. The page does not throw, does not log, and simply ignores you.
 *
 * So the fallback is deliberately forgiving rather than another guess at one
 * layout: every shoulder and trigger grips, either of the first two buttons
 * bursts, and any face or menu button gets you off the title screen. It will
 * not be comfortable, but nobody is locked out of their own game while we work
 * out what their controller actually is — and the title screen prints the id
 * and the live axes so that can be worked out at all.
 */
const LOOSE: Layout = {
  grip: [4, 5, 6, 7], dash: [0, 1], place: [2], lift: [4], crown: [3],
  prev: [14], next: [5, 15], confirm: [0, 1, 2, 3, 8, 9], pause: [9, 8],
  up: [12], down: [13], call: [10, 11], mute: [8], fire: [],
};

export class Pad {
  /** True while a gamepad is actually reporting. Drives which glyphs the HUD
   *  prints — telling somebody to press A when they are on a keyboard is worse
   *  than saying nothing. */
  connected = false;

  private readonly keys = new Set<string>();
  private prev: boolean[] = [];
  private prevKeys = new Set<string>();
  private index = -1;
  /**
   * The on-screen stick, -1..1 per axis, set by app/touch.ts.
   *
   * A phone has neither a pad nor a keyboard, so the touch layer does the same
   * thing the keyboard does: it holds virtual keys (see `press`) and offers a
   * stick. Nothing downstream can tell them apart, which is the point — a verb
   * reached by touch obeys every hold and tap rule a key does.
   */
  private touchStick = { x: 0, y: 0 };
  /** True once a finger has touched the controls. Switches the glyphs. */
  touched = false;
  /** The game says when trim means something, so its buttons appear only then. */
  trimShown = false;
  /** What the trim buttons are called: TRIM on an Expedition, TUNE inside the matter. */
  trimLabel: "TRIM" | "TUNE" = "TRIM";

  /** Pressed by a finger since the last `read`, and let go of before it. */
  private unread = new Set<string>();
  private letGo = new Set<string>();
  private touchDepth: { dir: number; since: number; fired: boolean } | null = null;

  /** Hold a key down on behalf of an on-screen button. */
  press(code: string): void {
    this.keys.add(code);
    this.unread.add(code);
    this.letGo.delete(code);
    this.touched = true;
  }
  /**
   * Let it go — but not before one frame has seen it. A quick tap on glass can
   * go down and up between two frames, and a press no frame ever read is a
   * button that did nothing. Found by the phone test: every tap on II missed.
   */
  release(code: string): void {
    if (this.unread.has(code)) this.letGo.add(code);
    else this.keys.delete(code);
  }
  /** Where the on-screen stick is, as a raw vector inside the unit circle. */
  setStick(x: number, y: number): void { this.touchStick = { x, y }; this.touched = true; }
  /**
   * Whether any pad input has EVER arrived.
   *
   * A browser will not update gamepad state for a page that does not have
   * focus: getGamepads keeps returning the snapshot it had, so a pad that
   * enumerated perfectly at connect time delivers nothing but zeroes forever,
   * with no error anywhere. It is indistinguishable from a broken mapping
   * unless you ask this question, and the answer changes the advice entirely.
   */
  private everMoved = false;

  constructor(private readonly now: () => number = () => performance.now()) {
    window.addEventListener("keydown", (e) => {
      if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
      this.keys.add(e.code);
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    window.addEventListener("blur", () => this.keys.clear());
    // The console is the only place a controller problem can be seen from
    // somewhere else, and a pad that does not work is otherwise completely
    // silent: nothing throws, nothing logs, the page just ignores you.
    window.addEventListener("gamepadconnected", (e) => {
      const gp = (e as GamepadEvent).gamepad;
      this.index = gp.index;
      console.log(`[pad] connected: "${gp.id}" mapping="${gp.mapping}" `
        + `axes=${gp.axes.length} buttons=${gp.buttons.length}`);
    });
    window.addEventListener("gamepaddisconnected", () => {
      console.log("[pad] disconnected");
      this.index = -1;
      this.connected = false;
    });
  }

  private gamepad(): Gamepad | null {
    const pads = navigator.getGamepads?.() ?? [];
    if (this.index >= 0 && pads[this.index]) return pads[this.index];
    for (const p of pads) if (p && p.connected) { this.index = p.index; return p; }
    return null;
  }

  /**
   * Which axes are the left stick, and which button is which.
   *
   * The spec's "standard" mapping is a promise the browser only makes for pads
   * it recognises; everything else arrives as mapping "" with the axes and
   * buttons in whatever order the driver felt like. Rather than trust it, the
   * indices are read through here, so a pad that reports something else can be
   * corrected in one place.
   */
  private layout(gp: Gamepad): Layout {
    return gp.mapping === "standard" ? STANDARD : LOOSE;
  }

  /** Radial deadzone with a curve, applied to the vector rather than the axes. */
  private stick(ax: number, ay: number): { x: number; y: number } {
    const r = Math.hypot(ax, ay);
    if (r < DEADZONE) return { x: 0, y: 0 };
    const scaled = Math.min(1, (r - DEADZONE) / (1 - DEADZONE)) ** CURVE;
    return { x: (ax / r) * scaled, y: (ay / r) * scaled };
  }

  /** Read one frame of intent. Call exactly once per frame: it consumes edges. */
  read(): Intent {
    const out: Intent = { ...NOTHING, move: { x: 0, y: 0 } };
    const gp = this.gamepad();
    this.connected = gp !== null;

    if (gp) {
      const down = (i: number): boolean => {
        const b = gp.buttons[i];
        return b ? b.pressed || b.value > TRIGGER : false;
      };
      const anyDown = (list: number[]): boolean => list.some(down);
      const anyHit = (list: number[]): boolean =>
        list.some((i) => down(i) && !this.prev[i]);

      const m = this.layout(gp);
      out.move = this.stick(gp.axes[0] ?? 0, gp.axes[1] ?? 0);
      out.grip = anyDown(m.grip);
      out.dash = anyHit(m.dash);
      out.place = anyHit(m.place);
      out.placeDown = anyDown(m.place);
      out.lift = anyHit(m.lift);
      out.liftDown = anyDown(m.lift);
      out.crown = anyHit(m.crown);
      out.crownDown = anyDown(m.crown);
      out.cycle = (anyHit(m.prev) ? -1 : 0) + (anyHit(m.next) ? 1 : 0);
      out.confirm = anyHit(m.confirm);
      out.pause = anyHit(m.pause);
      const padDepth = (anyHit(m.up) ? 1 : 0) + (anyHit(m.down) ? -1 : 0);
      // Every standard button is occupied. RT is the safe modifier: it is an
      // ordinary held grip with no release action, unlike LB (tap to lift,
      // hold for a lure). Plain D-pad remains rise/sink.
      if (gp.mapping === "standard" && down(RT)) out.depth += padDepth;
      else out.rise += padDepth;
      out.fireAlong = anyDown(m.fire);
      out.call = anyHit(m.call);
      if (this.trimShown) out.forge = gp.mapping === "standard" && anyHit([10]);
      else if (gp.mapping === "standard") { out.fold = anyHit([10]); out.foldDown = anyDown([10]); }
      // Only the standard mapping promises axis 2 is the right stick; a loose
      // pad's axis 2 is often a trigger resting at -1, which would hold a full
      // trim forever and drain the bank without anybody touching anything.
      if (gp.mapping === "standard") {
        const rs = this.stick(gp.axes[2] ?? 0, gp.axes[3] ?? 0);
        if (this.trimShown) out.trim = rs.x;
        else if (Math.hypot(rs.x, rs.y) > FIRE_STICK) out.fire = rs;
      }
      out.mute = anyHit(m.mute);

      this.prev = [...gp.buttons].map((_, i) => down(i));
      if (!this.everMoved
        && (out.grip || out.dash || out.place || out.crownDown || out.confirm
          || Math.hypot(gp.axes[0] ?? 0, gp.axes[1] ?? 0) > DEADZONE)) {
        this.everMoved = true;
        console.log("[pad] first input received");
      }
    } else {
      this.prev = [];
    }

    // The keyboard is not a fallback that does less — it is the same intent,
    // and both are read every frame so a stick and a hand on the keys can be
    // used together without either taking a mode away from the other.
    const k = (code: string): boolean => this.keys.has(code);
    const tap = (code: string): boolean => this.keys.has(code) && !this.prevKeys.has(code);

    // The on-screen stick goes through the same radial deadzone and curve as a
    // real one, because the magnitude is the trap offset either way.
    const ts = this.stick(this.touchStick.x, this.touchStick.y);
    if (ts.x !== 0 || ts.y !== 0) out.move = ts;

    let kx = 0, ky = 0;
    if (k("KeyA")) kx -= 1;
    if (k("KeyD")) kx += 1;
    if (k("KeyW")) ky -= 1;
    if (k("KeyS")) ky += 1;
    if (kx !== 0 || ky !== 0) {
      const r = Math.hypot(kx, ky);
      out.move = { x: kx / r, y: ky / r };
    }
    // ANTINODE II: the arrows are the second stick. WASD moves, arrows throw.
    let fx = 0, fy = 0;
    if (k("ArrowLeft")) fx -= 1;
    if (k("ArrowRight")) fx += 1;
    if (k("ArrowUp")) fy -= 1;
    if (k("ArrowDown")) fy += 1;
    if (fx !== 0 || fy !== 0) out.fire = { x: fx, y: fy };
    if (k("KeyL") || k("TouchFire")) out.fireAlong = true;
    // Changing plane: the wheel (in drifter.ts), Page Up / Down, and the touch pair.
    if (tap("TouchRise") || tap("PageUp")) out.rise += 1;
    if (tap("TouchSink") || tap("PageDown")) out.rise -= 1;
    // The whole-channel retune, which moves every plane at once.
    if (tap("BracketRight")) out.depth += 1;
    if (tap("BracketLeft")) out.depth -= 1;
    const heldDepth = (k("TouchRetuneUp") ? 1 : 0) - (k("TouchRetuneDown") ? 1 : 0);
    if (heldDepth === 0) {
      this.touchDepth = null;
    } else if (!this.touchDepth || this.touchDepth.dir !== heldDepth) {
      this.touchDepth = { dir: heldDepth, since: this.now(), fired: false };
    } else if (!this.touchDepth.fired && this.now() - this.touchDepth.since >= TOUCH_RETUNE_HOLD) {
      out.depth += heldDepth;
      this.touchDepth.fired = true;
    }

    if (k("Space") || k("ShiftLeft") || k("ShiftRight")) out.grip = true;
    if (tap("KeyK") || tap("KeyJ") || tap("ControlLeft")) out.dash = true;
    if (tap("KeyE") || tap("Enter")) out.place = true;
    if (k("KeyE") || k("Enter")) out.placeDown = true;
    if (tap("KeyF")) out.lift = true;
    if (k("KeyF")) out.liftDown = true;
    if (tap("KeyC")) out.crown = true;
    if (k("KeyC")) out.crownDown = true;
    if (tap("KeyQ")) out.cycle = -1;
    if (tap("KeyR")) out.call = true;
    if (tap("KeyV")) out.forge = true;
    if (tap("KeyG") || tap("TouchFold")) out.fold = true;
    if (k("KeyG") || k("TouchFold")) out.foldDown = true;
    const kt = (k("KeyX") ? 1 : 0) - (k("KeyZ") ? 1 : 0);
    if (kt !== 0) out.trim = kt;
    // NO RESTART KEY. It threw away a good long run on a single unconfirmed
    // keypress, in a game whose runs are ten minutes. Beginning again lives on
    // the screen you reach by dying, where it cannot be reached by accident.
    if (tap("KeyM")) out.mute = true;
    if (tap("Space") || tap("Enter")) out.confirm = true;
    if (tap("Escape") || tap("KeyP")) out.pause = true;

    this.prevKeys = new Set(this.keys);
    // Every finger press has now been seen once; the ones already let go go.
    for (const code of this.letGo) this.keys.delete(code);
    this.letGo.clear();
    this.unread.clear();
    return out;
  }

  /**
   * What the browser is actually reporting, in one line.
   *
   * A controller that does not work is the least debuggable thing there is:
   * nothing throws, nothing logs, the page simply ignores you. The Gamepad API
   * only promises a "standard" button and axis order for pads it recognises,
   * and for anything it does not, index 9 is not Start and index 0 is not A.
   * This is printed on the title screen so the failure is a thing you can read
   * rather than a thing you have to bisect.
   */
  describe(): string {
    // NOTHING IN HERE MAY THROW. It is drawn every frame on the title screen,
    // so a diagnostic that dies on a device reporting something unexpected —
    // a pad with no id, no mapping, no axes — takes the whole page with it, and
    // does so precisely on the machines it exists to describe.
    try {
      return this.describeUnsafe();
    } catch (err) {
      return `CONTROLLER READ FAILED: ${String(err).slice(0, 60)}`;
    }
  }

  private describeUnsafe(): string {
    const raw = navigator.getGamepads?.() ?? [];
    const found = [...raw].filter((p) => p);
    if (found.length === 0) return "NO CONTROLLER SEEN - PRESS A BUTTON ON IT";

    const gp = found[0] as Gamepad;
    const id = String(gp.id ?? "UNNAMED PAD");
    const focused = typeof document === "undefined" ? true : (document.hasFocus?.() ?? true);

    // THE QUESTION THAT DECIDES EVERYTHING, AND IT IS THE SECOND ONE. A pad
    // that enumerated fine and delivers nothing but zeroes is, nine times in
    // ten, a page that does not have focus — the browser stops updating gamepad
    // state, silently and forever. Saying "no mapping" or "press a button"
    // there sends somebody chasing the wrong thing.
    //
    // But it was asked FIRST, and this string is read in two places that are
    // not alike. On the title screen it is live and focus is the answer. In
    // `report()` it is read from the BROWSER CONSOLE — which is the only way a
    // report is ever produced, and which is exactly when the page does not have
    // focus. So the one line in a pasted report that describes the controller
    // was guaranteed to accuse the player of not clicking the game. All three
    // reports of 2026-09-06 carried it, from a player using the pad.
    //
    // A pad that has ever delivered input has answered the focus question by
    // demonstration. Say what it IS, and note the focus as a footnote rather
    // than as a verdict.
    if (this.everMoved) {
      const ax = [...(gp.axes ?? [])].slice(0, 4).map((v) => (v ?? 0).toFixed(2)).join(" ");
      const pressed = [...(gp.buttons ?? [])]
        .map((b, i) => (b && (b.pressed || b.value > TRIGGER) ? i : -1))
        .filter((i) => i >= 0);
      return `${id.slice(0, 30)} | ${gp.mapping || "(none)"} `
        + `| AXES ${ax} | DOWN ${pressed.length ? pressed.join(",") : "-"}`
        + `${focused ? "" : " | READ WHILE UNFOCUSED - THE AXES ABOVE ARE STALE"}`;
    }
    if (!focused) return "CLICK THE GAME - A PAGE WITHOUT FOCUS GETS NO PAD INPUT";
    return `${id.slice(0, 30)} SEEN, NOTHING RECEIVED YET - CLICK HERE, THEN PRESS A BUTTON`;
  }

  /** True on the frame a key goes down, once per press. For settings, which
   *  must not toggle sixty times a second while a finger is resting on them. */
  tapped(code: string): boolean {
    return this.keys.has(code) && !this.prevKeys.has(code);
  }

  /** A number key held this frame, 1..9, or zero. Placing a specific cell is
   *  the one thing a keyboard does better than a pad. */
  slotKey(): number {
    for (let i = 1; i <= 9; i++) if (this.keys.has(`Digit${i}`)) return i;
    return 0;
  }
}

/** What to print on screen for each verb. */
export const GLYPH = {
  pad: {
    move: "L STICK", grip: "RT", dash: "A", place: "X", crown: "Y",
    lift: "LB", cycle: "B", confirm: "START", pause: "START", depth: "RT + D-PAD", call: "R3",
    mute: "BACK", rise: "D-PAD", fire: "R STICK / RB", fold: "L3",
  },
  // Mouse first, because the movement this game wants is a direction WITH a
  // magnitude and a pointer gives both continuously, where WASD gives eight
  // directions at full deflection.
  keys: {
    move: "MOUSE / WASD", grip: "L-CLICK", dash: "R-CLICK", place: "E / 1-9", crown: "C",
    lift: "F", cycle: "Q", confirm: "SPACE", pause: "ESC / P", depth: "[ ]", call: "R",
    mute: "M", rise: "WHEEL / PGUP PGDN", fire: "ARROWS / L / M-CLICK", fold: "G",
  },
  // The names printed on app/touch.ts's own buttons, so a prompt names the
  // thing under your thumb.
  touch: {
    move: "STICK", grip: "GRIP", dash: "BURST", place: "BUILD", crown: "THRONE",
    lift: "LIFT", cycle: "NEXT", confirm: "TAP", pause: "II", depth: "RETUNE − / +", call: "CALL",
    mute: "♪", rise: "RISE / SINK", fire: "FIRE", fold: "FOLD",
  },
} as const;
