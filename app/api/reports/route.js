import { connectDb } from '@/lib/db';
import { ReportPin, SEED_PINS } from '@/lib/models';
import { requireUser, json, err } from '@/lib/auth';
export const runtime='nodejs';
export async function GET(){
  try{
    await connectDb();
    let pins=await ReportPin.find({}).sort({createdAt:-1}).limit(500).lean();
    if(!pins.length){
      await ReportPin.insertMany(SEED_PINS);
      pins=await ReportPin.find({}).lean();
    }
    return json({ok:true,pins:pins.map(p=>({type:p.type,label:p.label,lat:p.lat,lng:p.lng,seed:!!p.seed}))});
  }catch(e){return err(e.message||'Pins load fail',500)}
}
export async function POST(req){
  const user=await requireUser(req);
  if(!user) return err('Report ke liye login lazmi hai',401);
  const {type,label,lat,lng}=await req.json();
  if(!type||typeof lat!=='number'||typeof lng!=='number') return err('type, lat, lng lazmi hain');
  await connectDb();
  const pin=await ReportPin.create({type,label:label||type,lat,lng,reportedBy:user._id});
  return json({ok:true,pin:{type:pin.type,label:pin.label,lat:pin.lat,lng:pin.lng}},201);
}
