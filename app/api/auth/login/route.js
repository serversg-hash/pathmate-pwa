import bcrypt from 'bcryptjs';
import { connectDb } from '@/lib/db';
import { User } from '@/lib/models';
import { signToken, publicUser, json, err } from '@/lib/auth';
export const runtime='nodejs';
export async function POST(req){
  try{
    const {email,password}=await req.json();
    await connectDb();
    const user=await User.findOne({email:String(email||'').trim().toLowerCase()});
    if(!user||!(await bcrypt.compare(String(password||''),user.passwordHash))) return err('Email ya password ghalat hai',401);
    if(!user.verified) return err('Email verify nahi hai — OTP se verify karein',403);
    return json({ok:true,token:signToken(user),user:publicUser(user)});
  }catch(e){return err(e.message||'Login fail',500)}
}
