import crypto from 'crypto';
import { connectDb } from '@/lib/db';
import { ShareSession } from '@/lib/models';
import { requireUser, json, err } from '@/lib/auth';
export const runtime='nodejs';
const CHARS='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function genCode(){let c='';for(let i=0;i<6;i++)c+=CHARS[crypto.randomInt(CHARS.length)];return c}
// Share session banao — code + public link. Viewer ko app/login ki zaroorat nahi.
export async function POST(req){
  const user=await requireUser(req);
  if(!user) return err('Share karne ke liye login lazmi hai',401);
  const body=await req.json().catch(()=>({}));
  const hours=Math.min(Math.max(Number(body.hours||24),1),24*7);
  await connectDb();
  // Client apna family code bhej sakta hai — screen par dikhne wala code
  // hi public link ka code bane (ek source of truth, mismatch na ho).
  const wanted=String(body.code||'').toUpperCase();
  const expiresAt=new Date(Date.now()+hours*3600*1000);
  let session=null;
  if(/^[A-Z0-9]{6}$/.test(wanted)){
    const existing=await ShareSession.findOne({code:wanted});
    if(existing && String(existing.owner)===String(user._id)){
      existing.active=true; existing.expiresAt=expiresAt; existing.ownerName=user.name;
      await existing.save(); session=existing;
    }else if(!existing){
      session=await ShareSession.create({code:wanted,owner:user._id,ownerName:user.name,expiresAt});
    }
    // Code kisi aur ka hai to neeche naya code banta hai; client screen
    // par wohi naya code sync kar deta hai.
  }
  if(!session){
    let code=genCode();
    while(await ShareSession.findOne({code})) code=genCode();
    session=await ShareSession.create({code,owner:user._id,ownerName:user.name,expiresAt});
  }
  const code=session.code;
  const origin=process.env.NEXT_PUBLIC_SITE_URL||new URL(req.url).origin;
  return json({ok:true,code,publicUrl:origin+'/live/'+code,expiresAt:session.expiresAt},201);
}
// Apni share sessions band karo
export async function DELETE(req){
  const user=await requireUser(req);
  if(!user) return err('Login lazmi hai',401);
  const {code}=await req.json().catch(()=>({}));
  await connectDb();
  await ShareSession.updateOne({code:String(code||'').toUpperCase(),owner:user._id},{active:false});
  return json({ok:true});
}
