// Restaurant opening hours are interpreted in the food court's local timezone.
const TIMEZONE = process.env.FOODCOURT_TZ || 'Asia/Kolkata';

const toMinutes = (hhmm) => {
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + m;
};

function minutesNow(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TIMEZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date);
  const get = (t) => Number(parts.find((p) => p.type === t).value);
  return get('hour') * 60 + get('minute');
}

// Supports overnight ranges (e.g. 18:00 -> 02:00). open === close means "open 24h".
function withinHours({ open, close }, now = minutesNow()) {
  const o = toMinutes(open);
  const c = toMinutes(close);
  if (o === c) return true;
  return o < c ? now >= o && now < c : now >= o || now < c;
}

module.exports = { TIMEZONE, minutesNow, withinHours };
