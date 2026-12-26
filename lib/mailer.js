import nodemailer from 'nodemailer';

// Ek hi SMTP setup (info.pathmate wala maujooda env) — OTP aur relay
// location email dono yehi transporter use karte hain.
// SMTP env missing ho to saaf error, crash nahi (caller sambhalta hai).
function makeTransporter() {
  const { SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    throw new Error('SMTP env set nahi hai — email nahi bheja ja sakta');
  }
  const port = Number(SMTP_PORT || 465);
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number.isFinite(port) && port > 0 ? port : 465,
    secure: String(SMTP_SECURE || 'true') === 'true',
    auth: { user: SMTP_USER, pass: SMTP_PASS },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
}
const fromAddress = () => process.env.SMTP_FROM || process.env.SMTP_USER;

const esc = (v) =>
  String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// OTP sirf email se jata hai — screen par kabhi nahi dikhaya jata, demo fallback nahi hai.
export async function sendOtpEmail(to, code, purpose) {
  const transporter = makeTransporter();
  const subject = purpose === 'reset' ? 'PathMate password reset code' : 'PathMate verification code';
  await transporter.sendMail({
    from: fromAddress(),
    to,
    subject,
    text: `Aapka PathMate code hai: ${code}\nYe code 10 minute valid hai. Agar aap ne ye request nahi ki to is email ko ignore karein.`,
    html: `<div style="font-family:Arial,sans-serif;background:#0A1628;color:#fff;padding:32px;border-radius:12px;max-width:520px;margin:auto">
      <h2 style="color:#FFC400;margin:0 0 8px">PathMate</h2>
      <p style="color:#9FB3CC">Aapka verification code:</p>
      <div style="font-size:36px;font-weight:bold;letter-spacing:8px;color:#fff">${code}</div>
      <p style="color:#9FB3CC">Ye code 10 minute valid hai.</p></div>`,
  });
}

// Relay location email — family owner ko, jab location kisi relay phone se
// aaye (sender ke paas net nahi tha). Throttle caller (/api/relay) karta hai:
// SOS foran, normal max 1/15min/family, sirf nayi location par.
export async function sendRelayEmail(to, { name, lat, lng, battery, sos, hop, packetTs, liveUrl }) {
  const transporter = makeTransporter();
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  const who = name || 'Family member';
  const when = packetTs ? new Date(packetTs).toLocaleString('en-PK', { timeZone: 'Asia/Karachi' }) : '';
  const subject = sos
    ? `SOS — ${who} ki location relay se aayi hai`
    : `PathMate — ${who} ki location relay se aayi hai`;
  const lines = [
    sos ? `SOS! ${who} ko madad chahiye.` : `${who} ki nayi location relay phone se aayi hai (un ke paas net nahi tha, qareebi phone ne packet aage pohchaya).`,
    when ? `Location ka waqt: ${when}` : '',
    battery != null && battery >= 0 ? `Battery: ${battery}%` : '',
    hop != null ? `Relay hops: ${hop}` : '',
    `Map par dekhein: ${mapsUrl}`,
    liveUrl ? `Live link: ${liveUrl}` : '',
  ].filter(Boolean);
  await transporter.sendMail({
    from: fromAddress(),
    to,
    subject,
    text: lines.join('\n'),
    html: `<div style="font-family:Arial,sans-serif;background:#0A1628;color:#fff;padding:32px;border-radius:12px;max-width:520px;margin:auto">
      <h2 style="color:${sos ? '#FF5252' : '#FFC400'};margin:0 0 8px">${sos ? 'SOS — PathMate' : 'PathMate'}</h2>
      <p style="color:#E6EEF9;font-size:16px">${esc(lines[0])}</p>
      ${when ? `<p style="color:#9FB3CC">Location ka waqt: ${esc(when)}</p>` : ''}
      ${battery != null && battery >= 0 ? `<p style="color:#9FB3CC">Battery: ${esc(battery)}%</p>` : ''}
      ${hop != null ? `<p style="color:#9FB3CC">Relay hops: ${esc(hop)}</p>` : ''}
      <p style="margin:20px 0"><a href="${esc(mapsUrl)}" style="background:#FFC400;color:#0A1628;font-weight:bold;padding:12px 20px;border-radius:10px;text-decoration:none">Map par location kholein</a></p>
      ${liveUrl ? `<p style="color:#9FB3CC">Live link: <a href="${esc(liveUrl)}" style="color:#FFC400">${esc(liveUrl)}</a></p>` : ''}
      <p style="color:#9FB3CC;font-size:13px">Relay phone aap ki location parh nahi sakta — packet band (encrypted) tha, sirf family code se khulta hai.</p></div>`,
  });
}

// Web relay email — jab location bina app walay browser relay se aaye
// (/relay page: awaz sun kar ya QR scan karke kisi ne "Family ko bhejein"
// dabaa kar bheja). Throttle caller (/api/relay-web) karta hai:
// SOS foran, normal max 1/15min/family.
// Imaandari: awaz/QR packet encrypted nahi hota (qareeb wala receiver parh
// sakta hai) — email mein ye baat saaf likhi hai, encrypted ka dawa nahi.
export async function sendWebRelayEmail(to, { name, lat, lng, battery, sos, source, liveUrl }) {
  const transporter = makeTransporter();
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  const who = name || 'Family member';
  const via = source === 'qr' ? 'QR scan karke' : 'awaz (Sound Beacon) sun kar';
  const subject = sos
    ? `SOS — ${who} ki location web relay se aayi hai`
    : `PathMate — ${who} ki location web relay se aayi hai`;
  const lines = [
    sos
      ? `SOS! ${who} ko madad chahiye. Qareeb kharay kisi shakhs ne bina app, browser se ${via} un ki location family tak bheji hai.`
      : `${who} ki nayi location web relay se aayi hai — qareeb kharay kisi shakhs ne bina app install kiye, browser se ${via} location family tak pohchayi hai.`,
    battery != null && battery >= 0 ? `Battery: ${battery}%` : '',
    `Map par dekhein: ${mapsUrl}`,
    liveUrl ? `Live link: ${liveUrl}` : '',
    'Note: awaz/QR wala packet encrypted nahi hota — qareeb khara koi receiver woh location parh sakta hai. Ye feature mushkil ghari mein madad pohchane ke liye hai.',
  ].filter(Boolean);
  await transporter.sendMail({
    from: fromAddress(),
    to,
    subject,
    text: lines.join('\n'),
    html: `<div style="font-family:Arial,sans-serif;background:#0A1628;color:#fff;padding:32px;border-radius:12px;max-width:520px;margin:auto">
      <h2 style="color:${sos ? '#FF5252' : '#FFC400'};margin:0 0 8px">${sos ? 'SOS — PathMate' : 'PathMate'}</h2>
      <p style="color:#E6EEF9;font-size:16px">${esc(lines[0])}</p>
      ${battery != null && battery >= 0 ? `<p style="color:#9FB3CC">Battery: ${esc(battery)}%</p>` : ''}
      <p style="margin:20px 0"><a href="${esc(mapsUrl)}" style="background:#FFC400;color:#0A1628;font-weight:bold;padding:12px 20px;border-radius:10px;text-decoration:none">Map par location kholein</a></p>
      ${liveUrl ? `<p style="color:#9FB3CC">Live link: <a href="${esc(liveUrl)}" style="color:#FFC400">${esc(liveUrl)}</a></p>` : ''}
      <p style="color:#9FB3CC;font-size:13px">Note: awaz/QR wala packet encrypted nahi hota — qareeb khara koi receiver woh location parh sakta hai.</p></div>`,
  });
}
