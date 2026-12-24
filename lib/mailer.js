import nodemailer from 'nodemailer';

// OTP sirf email se jata hai — screen par kabhi nahi dikhaya jata, demo fallback nahi hai.
export async function sendOtpEmail(to, code, purpose) {
  const { SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    throw new Error('SMTP env set nahi hai — OTP email nahi bheja ja sakta');
  }
  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT || 465),
    secure: String(SMTP_SECURE || 'true') === 'true',
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
  const subject = purpose === 'reset' ? 'PathMate password reset code' : 'PathMate verification code';
  await transporter.sendMail({
    from: SMTP_FROM || SMTP_USER,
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
