import { connectDb } from '@/lib/db';
import { Journey, ShareSession } from '@/lib/models';
import { requireUser, json, err } from '@/lib/auth';
export const runtime='nodejs';
// Journey progress + live location ek saath (ETA, remaining, battery)
export async function POST(req){
  const user=await requireUser(req);
  if(!user) return err('Login lazmi hai',401);
  const b=await req.json();
  await connectDb();
  const j=await Journey.findOne({_id:b.journeyId,owner:user._id,status:'active'}).catch(()=>null)
    || await Journey.findOne({owner:user._id,status:'active'}).sort({createdAt:-1});
  if(!j) return err('Active journey nahi mili',404);
  if(typeof b.lat==='number') j.lastLat=b.lat;
  if(typeof b.lng==='number') j.lastLng=b.lng;
  if(b.etaMinutes!=null) j.etaMinutes=b.etaMinutes;
  if(b.remainingMeters!=null) j.remainingMeters=b.remainingMeters;
  if(b.battery!=null) j.battery=b.battery;
  await j.save();
  if(j.shareCode&&typeof b.lat==='number'){
    await ShareSession.updateOne({code:j.shareCode,owner:user._id,active:true},
      {'lastLocation.lat':b.lat,'lastLocation.lng':b.lng,'lastLocation.battery':b.battery??-1,'lastLocation.etaMinutes':b.etaMinutes??null,'lastLocation.mode':j.mode,'lastLocation.destination':j.destination,'lastLocation.updatedAt':new Date()});
  }
  return json({ok:true,status:j.status,etaMinutes:j.etaMinutes,remainingMeters:j.remainingMeters});
}
