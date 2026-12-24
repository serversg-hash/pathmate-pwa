import { connectDb } from '@/lib/db';
import { User } from '@/lib/models';
import { makeOtp, json, err } from '@/lib/auth';
import { sendOtpEmail } from '@/lib/mailer';
export const runtime='nodejs';
export async function POST(req){
  try{
    const {email}=await req.json();
    await connectDb();
    const user=await User.findOne({email:String(email||'').trim().toLowerCase()});
    if(!user) return err('Account nahi mila',404);
    const purpose=user.otpPurpose||'signup';
    const otp=makeOtp();
    user.otpHash=otp.hash;user.otpExpiresAt=otp.expiresAt;user.otpPurpose=purpose;
    await user.save();
    await sendOtpEmail(user.email,otp.code,purpose);
    return json({ok:true,message:'OTP dobara bhej diya hai'});
  }catch(e){return err(e.message||'Resend fail',500)}
}
