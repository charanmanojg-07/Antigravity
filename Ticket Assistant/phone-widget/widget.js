const M = Modifier, { Normal, Medium, SemiBold, Bold } = FontWeight, middle = Alignment.CenterVertically;
const K = { ground: ColorProvider("#2456CC", "#1C2F78"), ink: ColorProvider("#FFFFFF", "#FFFFFF"), soft: ColorProvider("#F1F4FF", "#DDE3FA"), box: ColorProvider("#1D3FA0", "#17265F"), accent: ColorProvider("#FFD54A", "#FFD54A"), onAccent: ColorProvider("#2B1D00", "#2B1D00"), track: ColorProvider("#4A6AC8", "#3A4C94") };
// The shaded ground: teal to blue to violet to magenta. Each stop holds white words.
const GROUND = Brush.linearGradient([ColorProvider("#00707E", "#07404A"), ColorProvider("#2456CC", "#1C2F78"), ColorProvider("#7A32C4", "#46217A"), ColorProvider("#B3246F", "#6B1C48")]);
const BRIGHT = ["#FFD54A", "#7DE3C3", "#FF9EC4", "#8FD3FF"], DARK = "#1B1B33";   // yellow, mint, pink, sky, with dark words on them
const HUB = "https://ticket-hub.vedantu.com/", LATE = 3 * 3600000;   // the list is old when no check came for 3 hours
const edge = ctx => (ctx.width < 150 || ctx.height < 130 ? 16 : 20);
const say = (text, size, weight, color, m = M, more) => Text(String(text), m, { fontSize: size, fontWeight: weight, color, letterSpacing: 0, maxLines: 1, overflow: TextOverflow.Ellipsis, ...(more?.maxLines > 1 && size < 20 ? { lineHeight: size * 1.3 } : {}), ...more });
const well = (K, m, ...kids) => Column(m.background(K.box, RoundedCornerShape(16)).padding({ horizontal: 14, vertical: 12 }), ...kids);
// How many lines a text takes in a width, words whole. A little wide, for phones with a wider font.
const linesOf = (text, width, F) => { let n = 1, x = 0; for (const w of text.split(" ")) { const l = w.length * 7.3 * F; if (x && x + l > width) { n++; x = 0; } x += l + 3.6 * F; } return n; };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });
const str = v => (typeof v === "string" ? v : "");
const agesOf = (t, ctx) => Math.max(0, dayOf(ctx.now, ctx.timeZone) - dayOf(t.made, ctx.timeZone)) || 0;

// The stub of a ticket: how many days it has been open. A ticket of today is lit and says "New".
const tag = (K, text, width, lit = true, size = 15) => Box(M.width(width).heightIn({ min: size > 13 ? 36 : 30 }).background(lit ? K.accent : K.box, RoundedCornerShape(10)), { contentAlignment: Alignment.Center }, say(text, size, FontWeight.Bold, lit ? K.onAccent : K.ink));
// Its color says how long: yellow today, mint in the first week, sky in the first month, pink after that.
const stub = (days, ctx) => tag({ ...K, accent: BRIGHT[days === 0 ? 0 : days <= 7 ? 1 : days <= 30 ? 3 : 2], onAccent: DARK }, days === 0 ? "New" : days + "d", 44 * ctx.fontScale, true, 15);

// The Vedantu symbol, a V as a pencil, measured from the firm's own icon (192 units wide).
const V = [["M", 48.5, 47], ["L", 59.5, 43], ["L", 84, 102], ["L", 90, 106], ["L", 95.5, 102], ["L", 101, 106], ["L", 107, 102], ["L", 131.5, 43], ["L", 142.5, 47], ["L", 101, 148], ["Q", 95.5, 156, 90, 148], ["Z"]];
// A ticket (100 x 56): its body and its stub, with a notch at the tear line.
const TICKET = [["M", 6, 0], ["L", 58, 0], ["Q", 60, 7, 66, 7], ["L", 66, 49], ["Q", 60, 49, 58, 56], ["L", 6, 56], ["Q", 0, 56, 0, 50], ["L", 0, 6], ["Q", 0, 0, 6, 0], ["Z"],
  ["M", 70, 7], ["Q", 76, 7, 78, 0], ["L", 94, 0], ["Q", 100, 0, 100, 6], ["L", 100, 50], ["Q", 100, 56, 94, 56], ["L", 78, 56], ["Q", 76, 49, 70, 49], ["Z"]];
const put = (steps, x, y, scale, deg = 0) => { const c = Math.cos(deg * Math.PI / 180) * scale, n = Math.sin(deg * Math.PI / 180) * scale;
  return steps.map(([k, ...v]) => k + v.map((_, i) => i % 2 ? null : [x + v[i] * c - v[i + 1] * n, y + v[i] * n + v[i + 1] * c].map(q => q.toFixed(1)).join(" ")).filter(Boolean).join(" ")).join(""); };
// The faded ground behind the words: the symbol, large, in the bottom corner, and tickets around it. One path, so it stays calm.
const backdrop = (w, h) => { const v = Math.min(w * 0.75, h * 0.72, 270) / 110, t = Math.min(w, h) / 230, high = h > w * 1.2;
  const path = [put(V, w - 152 * v, h - 163 * v, v), put(TICKET, w - 84 * t, -20 * t, t, 16), ...(w > 300 || high ? [put(TICKET, -22 * t, h - 66 * t, t, -14)] : []), ...(high && h > 380 ? [put(TICKET, w * 0.06, h * 0.36, t, 12)] : [])].join("");
  return Canvas(M.size(w, h), d => d.drawPath({ path: Path(path), color: Color("#FFFFFF").copy({ alpha: 0.06 }) })); };
const badge = size => Canvas(M.size(size).semantics({ contentDescription: "Vedantu" }), { viewport: [192, 192] }, d => { d.drawRoundRect({ color: "#FF693D", topLeft: Offset(0, 0), size: Size(192, 192), cornerRadius: CornerRadius(44) }); d.drawPath({ path: Path(put(V, 0, 0, 1)), color: "#FFFFFF" }); });

widget = {
  initialState: { tickets: [], at: 0 }, refreshMinutes: 60,
  async load(ctx) {
    const d = storage.get("data", null);
    if (!d || typeof d !== "object") return;
    ctx.state.at = Date.parse(str(d.at)) || 0;
    ctx.state.tickets = (Array.isArray(d.tickets) ? d.tickets : []).filter(t => t && str(t.id)).slice(0, 90)
      .map(t => ({ id: t.id, student: str(t.student) || "No name", subject: str(t.subject) || "No subject", who: str(t.who), status: str(t.status), made: str(t.made), safety: t.safety === true }));
  },
  timeline(ctx) { const old = ctx.state.at + LATE + 1000;
    return [...(ctx.state.at && old > ctx.now ? [{ at: old, state: {} }] : []), ...midnights(ctx.now)].sort((a, b) => a.at - b.at); },
  render(ctx) {
    const W = ctx.width, H = ctx.height, E = edge(ctx), s = ctx.state, list = s.tickets, size = ctx.size, F = ctx.fontScale;
    const small = size === "small", beside = size === "wide", large = size === "large", flat = H < 160, old = s.at > 0 && ctx.now - s.at > LATE;
    const fresh = list.filter(t => agesOf(t, ctx) === 0).length, none = list.filter(t => !t.who).length, safe = list.filter(t => t.safety).length;
    const since = () => "Old: " + formatOf(ctx.locale, { timeZone: ctx.timeZone, day: "numeric", month: "short" }).format(new Date(s.at));
    const side = Math.min(200, W * 0.32);
    // The facts under the count. An old list says so here first.
    const all = [fresh + " new today", none + " unassigned", safe + " safety"];
    const facts = !s.at ? ["Not checked yet"] : old ? [since()] : large ? [all.join(" · ")] : flat ? [fresh + " new"] : beside ? all : [fresh ? fresh + " new" : none ? none + " unassigned" : "All assigned"];
    // The name stands on top in every size: whole beside the symbol, or short where there is no room.
    const inner = beside ? side : W - 2 * E, roomy = !flat && H / F >= 190 && inner / F >= 118, countTop = large && W / F >= 240;
    // As in Ticket Hub's own header: the symbol, "Ticket Hub", and "by Vedantu" under it. In small an old list says so in that second line.
    const name = roomy ? Row(M.fillMaxWidth(), { horizontalArrangement: Arrangement.spacedBy(8), verticalAlignment: middle }, badge(inner / F >= 130 ? 36 : 30),
        Column(M.weight(1), say("Ticket Hub", inner / F >= 130 ? 17 : 13, Bold, K.ink), small && old ? say(since(), 13, SemiBold, K.accent) : say("by Vedantu", 13, Medium, K.soft)), countTop ? say(list.length + " open", 20, Bold, K.ink) : null)
      : small && old ? say(since(), 13, SemiBold, K.accent)
      : Row({ horizontalArrangement: Arrangement.spacedBy(4), verticalAlignment: middle }, inner / F >= 95 ? badge(18) : null, say("Ticket Hub", 13, Bold, K.ink));
    const shown = small ? [] : facts, countSize = small && !roomy ? 15 : beside || small || W / F < 200 ? 20 : 28;
    const head = Column(beside ? M.width(side) : M.fillMaxWidth(), { verticalArrangement: Arrangement.spacedBy(small && !roomy ? 2 : 4) }, name,
      countTop && roomy ? null : say(s.at ? list.length + " open" : "No list", countSize, Bold, K.ink), shown.map(f => say(f, beside || W < 250 ? 13 : 15, old ? SemiBold : Normal, old ? K.accent : K.soft, M, { maxLines: 2 })));
    const headH = (roomy ? Math.max(36, 38 * F) : 17 * F) + (countTop && roomy ? 0 : 4 + countSize * 1.2 * F) + shown.length * (4 + 19 * F);
    let body;
    if (!list.length) {
      const [a, note] = s.at ? ["All clear", "No open tickets"] : ["No list yet", "Waiting for a check"];
      body = well(K, beside ? M.weight(1).fillMaxHeight() : M.fillMaxWidth().weight(1), { verticalArrangement: Arrangement.spacedBy(4, middle), horizontalAlignment: Alignment.CenterHorizontally },
        beside || small ? null : Icon("ticket", M.size(48), { tint: K.accent }), say(a, 15, SemiBold, K.ink, M, { maxLines: 2 }), small || flat ? null : say(note, 13, Normal, K.soft, M, { maxLines: 2 }));
    } else {
      const marks = !flat && W / F >= 230, chart = large && H >= 480, stubs = W / F >= (beside ? 440 : 230), end = W >= 500;
      const room = beside ? H - (flat ? 24 : 2 * E) : H - 2 * E - headH - 12 - (chart ? 124 * F + 12 : 0);
      const text = W - 2 * E - (beside ? side + 12 : 0) - (stubs ? 44 * F + 10 : 0) - (end ? 150 * F + 10 : 0) - (marks ? 30 : 0);
      const need = Math.max(...list.map(t => (linesOf(t.student, text, F) + linesOf(t.subject, text, F)) * 17 * F + 4)) + (large && !end ? 16 * F + 4 : 0) + 13;
      const k = Math.min(list.length, Math.max(1, Math.floor(room / need)));
      const row = (i, t) => { const who = t.who || "Unassigned";
        return Row(M.fillMaxWidth().fillParentMaxHeight(1 / k).clickable(openUrl(HUB + "tickets/" + encodeURIComponent(t.id) + "?tab=open")), { horizontalArrangement: Arrangement.spacedBy(10), verticalAlignment: middle },
          stubs ? stub(agesOf(t, ctx), ctx) : null,
          Column(M.weight(1), { verticalArrangement: Arrangement.spacedBy(4) }, say(t.student, 13, SemiBold, K.ink, M, { maxLines: 3 }), say(t.subject, 13, Normal, K.soft, M, { maxLines: 6 }), large && !end ? say(who, 13, Normal, t.who ? K.soft : K.accent) : null),
          end ? say(who, 13, Normal, t.who ? K.soft : K.accent, M.width(150 * F)) : null,
          t.safety && marks ? Icon("warning", M.size(20), { tint: K.accent, contentDescription: "Safety" }) : null); };
      const rows = LazyColumn(beside ? M.weight(1).fillMaxHeight() : M.fillMaxWidth().weight(1), itemsIndexed(list, { key: (i, t) => t.id }, row));
      if (chart) {
        const n = {}; for (const t of list) { const w = t.who || "Unassigned"; n[w] = (n[w] || 0) + 1; }
        const top = Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 4), most = top[0][1];
        body = [well(K, M.fillMaxWidth(), { verticalArrangement: Arrangement.spacedBy(8) }, top.map(([name, c], i) => Row(M.fillMaxWidth(), { horizontalArrangement: Arrangement.spacedBy(12), verticalAlignment: middle },
          say(name, 13, Normal, K.ink, M.weight(1.4), { maxLines: 2 }), W / F < 320 ? null : LinearProgressIndicator(M.weight(1).height(8), { progress: c / most, color: BRIGHT[i], trackColor: K.track }), say(c, 13, Bold, K.ink, M.width(24 * F), { textAlign: TextAlign.End, fontFeatureSettings: "tnum" })))), rows];
      } else body = rows;
    }
    return Surface({ color: GROUND, contentColor: K.ink }, Box(M.fillMaxSize(), backdrop(W, H), beside ? Row(M.fillMaxSize().padding({ horizontal: E, vertical: flat ? 12 : E }), { horizontalArrangement: Arrangement.spacedBy(12) }, head, body)
      : Column(M.fillMaxSize().padding(E), { verticalArrangement: Arrangement.spacedBy(12) }, head, body)));
  },
};
