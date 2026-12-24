import { connectDb } from '@/lib/db';
import { Journey, ShareSession } from '@/lib/models';
import { requireUser, json, err } from '@/lib/auth';
export const runtime='nodejs';
// SOS — journey SOS status mein, public live link par laal warning ke liye data
export async function POST(req){
  const user=await requireUser(req);
  if(!user) return err('Login lazmi hai',401);
  const b=await req.json().catch(()=>({}));
  await connectDb();
  let j=await Journey.findOne({owner:user._id,status:{$in:['active','sos']}}).sort({createdAt:-1});
  if(!j) j=await Journey.create({owner:user._id,shareCode:b.shareCode||'',destination:b.destination||''});
  j.status='sos';j.sosAt=new Date();
  if(typeof b.lat==='number')j.lastLat=b.lat;
  if(typeof b.lng==='number')j.lastLng=b.lng;
  if(b.battery!=null)j.battery=b.battery;
  await j.save();
  if(j.shareCode&&typeof b.lat==='number'){
    await ShareSession.updateOne({code:j.shareCode,owner:user._id,active:true},
      {'lastLocation.lat':b.lat,'lastLocation.lng':b.lng,'lastLocation.battery':b.battery??-1,'lastLocation.updatedAt':new Date()});
  }
  return json({ok:true,status:'sos',sosAt:j.sosAt,trusted:user.trustedNumber||'',message:'SOS record ho gaya — public live link par warning dikhegi'});
}
