// Asks the site's /api/booking-emails function (Resend) to send the admin
// notification and the client confirmation for a booking that is already saved.
// The server uses the booking reference as an idempotency key, so the single
// retry below can never send the same email twice.

export interface BookingEmailDetails {
  ref: string;
  name: string;
  email: string;
  phone: string;
  service: string;
  date: string; // YYYY-MM-DD (Africa/Accra)
  start: string; // HH:MM
  end: string; // HH:MM
  duration: number; // minutes, always end - start
  message: string;
}

export async function sendBookingEmails(details: BookingEmailDetails): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch('/api/booking-emails', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(details),
        keepalive: true,
      });
      if (r.ok) return true;
      // Bad input or missing configuration will not fix itself: don't retry.
      if (r.status < 500 || r.status === 503) return false;
    } catch {
      // network error: retry once
    }
    await new Promise((res) => setTimeout(res, 1500));
  }
  return false;
}
