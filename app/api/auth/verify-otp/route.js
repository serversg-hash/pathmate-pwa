import { connectDb } from '@/lib/db';
import { User } from '@/lib/models';
import { otpMatches, signToken, publicUser, json, err } from '@/lib/auth';
export const runtime='nodejs';
export async function POST(req){
  try{
    const {email,code}=await req.json();
    await connectDb();
    const user=await User.findOne({email:String(email||'').trim().toLowerCase()});
    if(!user) return err('Account nahi mila',404);
    if(user.otpPurpose!=='signup'||!user.otpExpiresAt||user.otpExpiresAt<new Date()) return err('Code expire ho gaya — dobara bhejein');
    if(!otpMatches(code,user.otpHash)) return err('Code ghalat hai');
    user.verified=true;user.otpHash=null;user.otpExpiresAt=null;user.otpPurpose=null;
    await user.save();
    return json({ok:true,token:signToken(user),user:publicUser(user)});
  }catch(e){return err(e.message||'Verify fail',500)}
}
