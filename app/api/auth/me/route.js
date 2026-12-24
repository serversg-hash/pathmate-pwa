import { requireUser, publicUser, json, err } from '@/lib/auth';
export const runtime='nodejs';
export async function GET(req){
  const user=await requireUser(req);
  if(!user) return err('Login lazmi hai',401);
  return json({ok:true,user:publicUser(user)});
}
