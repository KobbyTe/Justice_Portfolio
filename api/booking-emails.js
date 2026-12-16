// Booking emails through Resend.
//
// Called by the booking page only after a booking has been saved. Sends:
//   1. "New Booking Received" to ADMIN_EMAIL
//   2. "Your Booking is Confirmed" to the client
//
// Configuration (Vercel → Project → Settings → Environment Variables):
//   RESEND_API_KEY  secret, sending access for send.justiceansah.com
//   EMAIL_FROM      e.g. Justice Ansah <bookings@send.justiceansah.com>
//   ADMIN_EMAIL     e.g. kwabsstudios@gmail.com
//
// Safety:
//   - Every Resend call carries an Idempotency-Key built from the booking
//     reference, so a retried request never sends the same email twice.
//   - The appointment must sit inside a published availability window and its
//     length must equal end − start (never a whole availability window).
//   - Logs carry the booking reference and Resend's status only: no API key,
//     no client email address, phone number or message.

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || "https://gedyuhvplhezskysdacv.supabase.co";
const OPEN_SLOTS_URL = `${SUPABASE_URL}/storage/v1/object/public/portfolio-assets/booking/open-slots.json`;
const RESEND_URL = "https://api.resend.com/emails";
const TIME_ZONE = "Africa/Accra";
const SITE = "https://justiceansah.com";
const LOGO = `${SITE}/android-chrome-192x192.png`; // profile picture, shown at 56px (sharp on high-density screens)
const WHATSAPP = "+233 59 998 4880";
const WHATSAPP_LINK = "https://wa.me/233599984880";

const ALLOWED_ORIGINS = [/^https:\/\/(www\.)?justiceansah\.com$/, /^https:\/\/[a-z0-9-]+\.vercel\.app$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
const REF_RE = /^JA-[A-Z2-9]{6}$/;
const EMAIL_RE = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[a-z]{2,}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const LINK_RE = /(https?:|www\.|:\/\/|\.[a-z]{2,}\/)/i;

// Best-effort per-instance rate limit (the booking page also limits itself).
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 10 * 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 8;
}

const toMin = (t) => {
  const [h, m] = String(t).slice(0, 5).split(":").map(Number);
  return h * 60 + m;
};
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const clean = (s, max) => String(s ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, max);

function fmtDate(date) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  });
}
function fmtTime(t) {
  const m = toMin(t);
  const h = Math.floor(m / 60);
  return `${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

function validate(body) {
  const b = body && typeof body === "object" ? body : {};
  const d = {
    ref: clean(b.ref, 12),
    name: clean(b.name, 100),
    email: clean(b.email, 254).toLowerCase(),
    phone: clean(b.phone, 30),
    service: clean(b.service, 120),
    date: clean(b.date, 10),
    start: clean(b.start, 5),
    end: clean(b.end, 5),
    duration: Number(b.duration),
    message: clean(b.message, 2000),
  };
  if (!REF_RE.test(d.ref)) return { error: "Invalid booking reference" };
  if (!d.name || LINK_RE.test(d.name) || d.name.includes("@")) return { error: "Invalid name" };
  if (!EMAIL_RE.test(d.email)) return { error: "Invalid email" };
  if (!d.service || LINK_RE.test(d.service)) return { error: "Invalid service" };
  if (!DATE_RE.test(d.date) || !TIME_RE.test(d.start) || !TIME_RE.test(d.end)) return { error: "Invalid date or time" };
  const length = toMin(d.end) - toMin(d.start);
  if (!Number.isInteger(d.duration) || d.duration < 5 || d.duration > 600 || length !== d.duration)
    return { error: "Duration does not match the appointment times" };
  const startsAt = Date.parse(`${d.date}T${d.start}:00Z`); // Africa/Accra is UTC+0 all year
  if (!(startsAt > Date.now() - 3600_000 && startsAt < Date.now() + 180 * 86400_000)) return { error: "Date out of range" };
  return { data: d };
}

/** The appointment must lie inside an availability window that the site has published. */
async function insidePublishedWindow(d) {
  try {
    const r = await fetch(`${OPEN_SLOTS_URL}?v=${Date.now()}`, { cache: "no-store" });
    if (!r.ok) return true; // availability file unreachable: don't block emails for a saved booking
    const json = await r.json();
    const windows = Array.isArray(json.windows) ? json.windows : Array.isArray(json.slots) ? json.slots : [];
    return windows.some(
      (w) => w.slot_date === d.date && toMin(w.start_time) <= toMin(d.start) && toMin(d.end) <= toMin(w.end_time)
    );
  } catch {
    return true;
  }
}

// ---------- email templates ----------

function layout({ preheader, heading, intro, rows, extra = "", footerNote }) {
  const rowHtml = rows
    .filter(([, v]) => v)
    .map(
      ([k, v]) => `<tr>
        <td style="padding:10px 0;border-bottom:1px solid #e6ebf1;color:#5b6573;font-size:14px;width:38%;vertical-align:top;">${esc(k)}</td>
        <td style="padding:10px 0;border-bottom:1px solid #e6ebf1;color:#171d26;font-size:14px;font-weight:600;vertical-align:top;">${v}</td>
      </tr>`
    )
    .join("");
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><title>${esc(heading)}</title></head>
<body style="margin:0;padding:0;background:#f4f7fa;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f7fa;padding:24px 12px;">
<tr><td align="center">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e6ebf1;">
    <tr><td style="background:#171d26;padding:20px 28px;">
      <table role="presentation" cellspacing="0" cellpadding="0"><tr>
        <td style="width:56px;padding-right:14px;vertical-align:middle;">
          <a href="${SITE}"><img src="${LOGO}" width="56" height="56" alt="Justice Ansah" style="display:block;width:56px;height:56px;border:0;border-radius:50%;"></a>
        </td>
        <td style="vertical-align:middle;">
          <a href="${SITE}" style="text-decoration:none;font-family:Montserrat,Segoe UI,Helvetica,Arial,sans-serif;font-size:20px;font-weight:800;color:#ffffff;letter-spacing:.3px;">Justice <span style="color:#0087e0;">Ansah</span></a>
          <div style="color:#9aa6b5;font-size:12px;margin-top:4px;">Creative Technologist &amp; Innovation Specialist</div>
        </td>
      </tr></table>
    </td></tr>
    <tr><td style="height:4px;background:#0087e0;line-height:4px;font-size:0;">&nbsp;</td></tr>
    <tr><td style="padding:28px;">
      <h1 style="margin:0 0 12px;font-family:Montserrat,Segoe UI,Helvetica,Arial,sans-serif;font-size:22px;line-height:1.3;color:#171d26;">${esc(heading)}</h1>
      <div style="color:#38424f;font-size:15px;line-height:1.6;margin:0 0 18px;">${intro}</div>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0">${rowHtml}</table>
      ${extra}
    </td></tr>
    <tr><td style="padding:20px 28px;background:#f8fafc;border-top:1px solid #e6ebf1;color:#5b6573;font-size:12px;line-height:1.6;">
      ${footerNote}<br>
      <a href="${SITE}" style="color:#0087e0;text-decoration:none;">justiceansah.com</a>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

function adminEmail(d) {
  const when = `${fmtTime(d.start)} – ${fmtTime(d.end)} GMT`;
  const html = layout({
    preheader: `${d.name} booked ${d.service} on ${fmtDate(d.date)}, ${when}`,
    heading: "New booking received",
    intro: `A new booking was made on justiceansah.com. Reply to this email to contact the client directly.`,
    rows: [
      ["Booking reference", esc(d.ref)],
      ["Client name", esc(d.name)],
      ["Client email", `<a href="mailto:${esc(d.email)}" style="color:#0087e0;">${esc(d.email)}</a>`],
      ["WhatsApp", d.phone ? `<a href="https://wa.me/${esc(d.phone.replace(/\D/g, ""))}" style="color:#0087e0;">${esc(d.phone)}</a>` : "Not given"],
      ["Service", esc(d.service)],
      ["Date", esc(fmtDate(d.date))],
      ["Start time", `${esc(fmtTime(d.start))} GMT`],
      ["End time", `${esc(fmtTime(d.end))} GMT`],
      ["Duration", `${d.duration} minutes`],
      ["Time zone", TIME_ZONE],
    ],
    extra: d.message
      ? `<h2 style="font-family:Montserrat,Segoe UI,Helvetica,Arial,sans-serif;font-size:15px;color:#171d26;margin:24px 0 8px;">Project details / message</h2>
         <div style="white-space:pre-wrap;background:#f4f7fa;border-radius:10px;padding:14px;color:#38424f;font-size:14px;line-height:1.6;">${esc(d.message)}</div>`
      : "",
    footerNote: `Manage this booking in your admin dashboard.`,
  });
  const text = [
    "New booking received",
    "",
    `Reference: ${d.ref}`,
    `Client: ${d.name}`,
    `Email: ${d.email}`,
    `WhatsApp: ${d.phone || "Not given"}`,
    `Service: ${d.service}`,
    `Date: ${fmtDate(d.date)}`,
    `Start: ${fmtTime(d.start)} GMT`,
    `End: ${fmtTime(d.end)} GMT`,
    `Duration: ${d.duration} minutes`,
    `Time zone: ${TIME_ZONE}`,
    ...(d.message ? ["", "Message:", d.message] : []),
  ].join("\n");
  return { subject: "New Booking Received – Justice Ansah", html, text };
}

function clientEmail(d, adminAddress) {
  const first = d.name.split(/\s+/)[0].replace(/[^\p{L}\p{M}'’\-]/gu, "").slice(0, 40) || "there";
  const when = `${fmtTime(d.start)} – ${fmtTime(d.end)} GMT`;
  const html = layout({
    preheader: `${d.service} · ${fmtDate(d.date)} · ${when} · Ref ${d.ref}`,
    heading: "Your booking is confirmed",
    intro: `Hi ${esc(first)},<br><br>Thank you for booking with me. Here are the details of your appointment. Please keep your booking reference for any questions or changes.`,
    rows: [
      ["Service", esc(d.service)],
      ["Date", esc(fmtDate(d.date))],
      ["Time", esc(when)],
      ["Duration", `${d.duration} minutes`],
      ["Time zone", `${TIME_ZONE} (GMT)`],
      ["Booking reference", `<span style="font-family:Consolas,Menlo,monospace;letter-spacing:1px;">${esc(d.ref)}</span>`],
    ],
    extra: `
      <h2 style="font-family:Montserrat,Segoe UI,Helvetica,Arial,sans-serif;font-size:15px;color:#171d26;margin:26px 0 8px;">Need to reschedule or cancel?</h2>
      <p style="margin:0 0 16px;color:#38424f;font-size:14px;line-height:1.6;">Simply reply to this email or send a WhatsApp message with your booking reference <strong>${esc(d.ref)}</strong> and your preferred new time. Please let me know as early as possible so the time can be offered to someone else.</p>
      <table role="presentation" cellspacing="0" cellpadding="0" style="margin:6px 0 4px;"><tr>
        <td style="border-radius:8px;background:#0087e0;"><a href="${WHATSAPP_LINK}" style="display:inline-block;padding:11px 18px;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;">Message on WhatsApp</a></td>
        <td style="width:10px;"></td>
        <td style="border-radius:8px;border:1px solid #0087e0;"><a href="mailto:${esc(adminAddress)}?subject=${encodeURIComponent(`Booking ${d.ref}`)}" style="display:inline-block;padding:10px 18px;color:#0087e0;font-size:14px;font-weight:600;text-decoration:none;">Email me</a></td>
      </tr></table>
      <p style="margin:22px 0 0;color:#38424f;font-size:14px;line-height:1.6;">I look forward to speaking with you.<br><strong>Justice Ansah</strong></p>`,
    footerNote: `Justice Ansah · Creative Technologist &amp; Innovation Specialist<br>Email: <a href="mailto:${esc(adminAddress)}" style="color:#0087e0;text-decoration:none;">${esc(adminAddress)}</a> · WhatsApp: <a href="${WHATSAPP_LINK}" style="color:#0087e0;text-decoration:none;">${WHATSAPP}</a><br>You received this email because you booked an appointment on justiceansah.com.`,
  });
  const text = [
    `Hi ${first},`,
    "",
    "Your booking is confirmed.",
    "",
    `Service: ${d.service}`,
    `Date: ${fmtDate(d.date)}`,
    `Time: ${when}`,
    `Duration: ${d.duration} minutes`,
    `Time zone: ${TIME_ZONE} (GMT)`,
    `Booking reference: ${d.ref}`,
    "",
    "Need to reschedule or cancel? Reply to this email or WhatsApp " + WHATSAPP + " with your booking reference and preferred new time, as early as possible.",
    "",
    "Justice Ansah",
    `Email: ${adminAddress} · WhatsApp: ${WHATSAPP}`,
    SITE,
  ].join("\n");
  return { subject: "Your Booking is Confirmed – Justice Ansah", html, text };
}

// ---------- Resend ----------

async function send(kind, ref, payload, key) {
  try {
    const r = await fetch(RESEND_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `booking-${ref}-${kind}`,
      },
      body: JSON.stringify(payload),
    });
    const json = await r.json().catch(() => ({}));
    if (!r.ok) {
      console.error(`[booking-emails] ${kind} email failed for ${ref}: HTTP ${r.status} ${json?.name || ""} ${String(json?.message || "").slice(0, 200)}`);
      return { status: "failed", code: r.status };
    }
    console.log(`[booking-emails] ${kind} email accepted for ${ref}: id ${json.id}`);
    return { status: "sent", id: json.id };
  } catch (e) {
    console.error(`[booking-emails] ${kind} email error for ${ref}: ${e?.name || "Error"} ${String(e?.message || "").slice(0, 200)}`);
    return { status: "failed" };
  }
}

export default async function handler(req, res) {
  const origin = req.headers.origin || "";
  if (ALLOWED_ORIGINS.some((re) => re.test(origin))) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  }
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (origin && !ALLOWED_ORIGINS.some((re) => re.test(origin))) return res.status(403).json({ error: "Forbidden" });

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  if (rateLimited(ip)) return res.status(429).json({ error: "Too many requests" });

  const key = process.env.RESEND_API_KEY;
  // Accept "Justice Ansah <bookings@…>" or "Justice Ansah bookings@…".
  const rawFrom = String(process.env.EMAIL_FROM || "").trim().replace(/^["']|["']$/g, "");
  const from = /<[^>]+>/.test(rawFrom) ? rawFrom : rawFrom.replace(/^(.*?)\s*([^\s<>]+@[^\s<>]+)$/, (_, n, e) => (n ? `${n.trim()} <${e}>` : e));
  const admin = process.env.ADMIN_EMAIL;
  if (!key || !from || !admin) {
    console.error(`[booking-emails] not configured: missing ${[!key && "RESEND_API_KEY", !from && "EMAIL_FROM", !admin && "ADMIN_EMAIL"].filter(Boolean).join(", ")}`);
    return res.status(503).json({ error: "Email is not configured" });
  }

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  const { data: d, error } = validate(body);
  if (error) return res.status(400).json({ error });
  if (!(await insidePublishedWindow(d))) {
    console.error(`[booking-emails] ${d.ref}: appointment is outside the published availability`);
    return res.status(422).json({ error: "Appointment is outside the published availability" });
  }

  const a = adminEmail(d);
  const c = clientEmail(d, admin);
  const [adminResult, clientResult] = await Promise.all([
    send("admin", d.ref, { from, to: [admin], reply_to: d.email, subject: a.subject, html: a.html, text: a.text, tags: [{ name: "type", value: "booking_admin" }] }, key),
    send("client", d.ref, { from, to: [d.email], reply_to: admin, subject: c.subject, html: c.html, text: c.text, tags: [{ name: "type", value: "booking_client" }] }, key),
  ]);
  const ok = adminResult.status === "sent" && clientResult.status === "sent";
  return res.status(ok ? 200 : 502).json({ admin: adminResult.status, client: clientResult.status });
}
