import { requireUser, publicUser, json, err } from '@/lib/auth';
export const runtime='nodejs';
export async function GET(req){
  const user=await requireUser(req);
  if(!user) return err('Login lazmi hai',401);
  return json({ok:true,user:publicUser(user)});
}
export async function PATCH(req){
  const user=await requireUser(req);
  if(!user) return err('Login lazmi hai',401);
  const body=await req.json().catch(()=>({}));
  if(body.name) user.name=String(body.name).trim();
  if(body.phone!==undefined) user.phone=String(body.phone);
  if(body.trusted!==undefined) user.trustedNumber=String(body.trusted);
  if(body.trustedNumber!==undefined) user.trustedNumber=String(body.trustedNumber);
  if(body.transport) user.transport=String(body.transport);
  await user.save();
  return json({ok:true,user:publicUser(user)});
}
