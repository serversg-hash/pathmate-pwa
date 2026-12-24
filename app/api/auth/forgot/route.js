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
    if(!user) return err('Is email se account nahi mila',404);
    const otp=makeOtp();
    user.otpHash=otp.hash;user.otpExpiresAt=otp.expiresAt;user.otpPurpose='reset';
    await user.save();
    await sendOtpEmail(user.email,otp.code,'reset');
    return json({ok:true,message:'Reset code email par bhej diya hai'});
  }catch(e){return err(e.message||'Forgot fail',500)}
}
