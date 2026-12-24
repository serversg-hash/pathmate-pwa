import { connectDb } from '@/lib/db';
import { ShareSession } from '@/lib/models';
import { requireUser, json, err } from '@/lib/auth';
export const runtime='nodejs';
// Location update — app/PWA se, login lazmi (owner hi update kar sakta hai)
export async function POST(req){
  const user=await requireUser(req);
  if(!user) return err('Login lazmi hai',401);
  const {code,lat,lng,battery,etaMinutes,mode,destination}=await req.json();
  if(typeof lat!=='number'||typeof lng!=='number') return err('lat/lng lazmi hain');
  await connectDb();
  const session=await ShareSession.findOne({code:String(code||'').toUpperCase(),owner:user._id,active:true});
  if(!session) return err('Share code nahi mila ya band hai',404);
  if(session.expiresAt<new Date()) return err('Share code expire ho gaya',410);
  session.lastLocation={lat,lng,battery:battery??-1,etaMinutes:etaMinutes??null,mode:mode||'walk',destination:destination||'',updatedAt:new Date()};
  await session.save();
  return json({ok:true,updatedAt:session.lastLocation.updatedAt});
}
// PUBLIC read — koi login nahi, sirf code chahiye
export async function GET(req){
 try{
  const code=(new URL(req.url).searchParams.get('code')||'').toUpperCase();
  if(!code) return err('code lazmi hai');
  await connectDb();
  const s=await ShareSession.findOne({code}).lean();
  if(!s||!s.active) return err('Ye live link band hai ya code ghalat hai',404);
  if(new Date(s.expiresAt)<new Date()) return err('Ye live link expire ho gaya hai',410);
  return json({ok:true,code:s.code,name:s.ownerName,expiresAt:s.expiresAt,location:s.lastLocation||null});
 }catch(e){return err(e.message||'Server error',500)}
}
