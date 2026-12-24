import bcrypt from 'bcryptjs';
import { connectDb } from '@/lib/db';
import { User } from '@/lib/models';
import { makeOtp, json, err } from '@/lib/auth';
import { sendOtpEmail } from '@/lib/mailer';
export const runtime='nodejs';
export async function POST(req){
  try{
    const {name,email,phone,password}=await req.json();
    if(!name||!email||!password) return err('Name, email aur password lazmi hain');
    if(String(password).length<6) return err('Password kam az kam 6 characters ka ho');
    await connectDb();
    const em=String(email).trim().toLowerCase();
    let user=await User.findOne({email:em});
    if(user&&user.verified) return err('Is email se account pehle se hai — login karein',409);
    const otp=makeOtp();
    const passwordHash=await bcrypt.hash(String(password),10);
    if(!user) user=new User({email:em});
    Object.assign(user,{name:String(name).trim(),phone:phone||'',passwordHash,verified:false,otpHash:otp.hash,otpExpiresAt:otp.expiresAt,otpPurpose:'signup'});
    await user.save();
    await sendOtpEmail(em,otp.code,'signup');
    return json({ok:true,message:'OTP email par bhej diya hai',email:em});
  }catch(e){return err(e.message||'Signup fail ho gaya',500)}
}
