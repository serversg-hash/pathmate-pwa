import { connectDb } from '@/lib/db';
import { Journey } from '@/lib/models';
import { requireUser, json, err } from '@/lib/auth';
export const runtime='nodejs';
// Manzil pohnch gaya — family ko reached status public link par bhi dikhega
export async function POST(req){
  const user=await requireUser(req);
  if(!user) return err('Login lazmi hai',401);
  const b=await req.json().catch(()=>({}));
  await connectDb();
  const j=await Journey.findOne({owner:user._id,status:{$in:['active','sos']}}).sort({createdAt:-1});
  if(!j) return err('Active journey nahi mili',404);
  j.status='reached';j.reachedAt=new Date();j.remainingMeters=0;j.etaMinutes=0;
  if(typeof b.lat==='number')j.lastLat=b.lat;
  if(typeof b.lng==='number')j.lastLng=b.lng;
  await j.save();
  return json({ok:true,status:j.status,reachedAt:j.reachedAt,message:'Manzil aa gayi — family ko khabar mil gayi'});
}
