import { connectDb } from '@/lib/db';
import { Journey } from '@/lib/models';
import { requireUser, json, err } from '@/lib/auth';
export const runtime='nodejs';
// Journey shuru — Android/PWA dono yehi call karte hain
export async function POST(req){
  const user=await requireUser(req);
  if(!user) return err('Login lazmi hai',401);
  const b=await req.json().catch(()=>({}));
  await connectDb();
  await Journey.updateMany({owner:user._id,status:'active'},{status:'ended'});
  const j=await Journey.create({owner:user._id,shareCode:b.shareCode||'',destination:b.destination||'',destLat:b.destLat,destLng:b.destLng,mode:b.mode||'walk',dayNight:b.dayNight||'night',routeType:b.routeType||'recommended',distanceMeters:b.distanceMeters,etaMinutes:b.etaMinutes,remainingMeters:b.distanceMeters,lastLat:b.lat,lastLng:b.lng,battery:b.battery??-1});
  return json({ok:true,journeyId:String(j._id),status:j.status,startedAt:j.startedAt},201);
}
