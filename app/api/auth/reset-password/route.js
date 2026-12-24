import bcrypt from 'bcryptjs';
import { connectDb } from '@/lib/db';
import { User } from '@/lib/models';
import { otpMatches, json, err } from '@/lib/auth';
export const runtime='nodejs';
export async function POST(req){
  try{
    const {email,code,newPassword}=await req.json();
    if(!newPassword||String(newPassword).length<6) return err('Naya password kam az kam 6 characters ka ho');
    await connectDb();
    const user=await User.findOne({email:String(email||'').trim().toLowerCase()});
    if(!user) return err('Account nahi mila',404);
    if(user.otpPurpose!=='reset'||!user.otpExpiresAt||user.otpExpiresAt<new Date()) return err('Code expire ho gaya');
    if(!otpMatches(code,user.otpHash)) return err('Code ghalat hai');
    user.passwordHash=await bcrypt.hash(String(newPassword),10);
    user.otpHash=null;user.otpExpiresAt=null;user.otpPurpose=null;
    await user.save();
    return json({ok:true,message:'Password reset ho gaya'});
  }catch(e){return err(e.message||'Reset fail',500)}
}
