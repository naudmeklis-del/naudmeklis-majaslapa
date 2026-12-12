// Supabase Edge Function: naudmeklis-push. Verify JWT OFF.
// Lietotāja JWT pārbauda auth.getUser. Cron izmanto atsevišķu nejaušu atslēgu.
import { createClient } from "npm:@supabase/supabase-js@2.90.1";
import webPush from "npm:web-push@3.6.7";

const cors = {
  "Access-Control-Allow-Origin":"https://naudmeklis.com",
  "Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods":"POST, OPTIONS"
};
const reply = (value:unknown,status=200) => Response.json(value,{status,headers:cors});
const db = createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  {auth:{persistSession:false,autoRefreshToken:false}});

function allowed(endpoint:string) {
  try {
    const u = new URL(endpoint);
    return u.href===endpoint && endpoint.length<2048 && u.protocol==="https:" &&
      !u.port && !u.username && !u.password && !u.hash &&
      (["fcm.googleapis.com","updates.push.services.mozilla.com","web.push.apple.com"].includes(u.hostname)
       || u.hostname.endsWith(".notify.windows.com") || u.hostname.endsWith(".push.apple.com"));
  } catch { return false; }
}
async function config() {
  const {data,error} = await db.from("nm_push_config").select("*").eq("id",1).single();
  if (error) throw error;
  return data;
}
async function deliver(row:any,vapid:any) {
  const done = () => db.from("nm_deliveries").delete().eq("id",row.id);
  if (!row.valid || !allowed(row.endpoint)) return await done();
  const rad = Math.PI/180;
  const h = Math.sin((row.lat-row.x)*rad/2)**2 +
    Math.cos(row.x*rad)*Math.cos(row.lat*rad)*Math.sin((row.lon-row.y)*rad/2)**2;
  const km = 12742*Math.asin(Math.sqrt(Math.min(1,h)));
  if (row.km && !(km<=row.km)) return await done();
  const body = row.category + (row.km ? " · " + (km<1 ? "līdz 1" : Math.round(km)) + " km no izvēlētās vietas" : "");
  const req = webPush.generateRequestDetails({endpoint:row.endpoint,keys:row.keys},
    JSON.stringify({id:row.gig,body}),{TTL:1800,vapidDetails:{...vapid,subject:"mailto:naudmeklis@gmail.com"}});
  const headers = new Headers(req.headers);
  headers.delete("Content-Length");
  const res = await fetch(row.endpoint,{method:"POST",headers,body:req.body,redirect:"error",signal:AbortSignal.timeout(7000)});
  await res.body?.cancel();
  if (res.status===404 || res.status===410) return await db.from("nm_devices").delete().eq("id",row.device).eq("endpoint",row.endpoint);
  if (res.ok || res.status===400 || res.status===413) return await done();
  throw Error("Piegāde jāatkārto");
}
Deno.serve(async req => {
  if(req.method==="OPTIONS") return new Response(null,{headers:cors});
  if(req.method!=="POST") return reply({},405);
  try {
    const job = req.headers.get("x-nm-job");
    if (job) {
      const cfg = await config();
      if(job!==cfg.token || !cfg.vapid) return reply({},403);
      const {data,error} = await db.rpc("nm_claim");
      if(error) throw error;
      let failed=0;
      for(let i=0;i<data.length;i+=10) {
        const batch=await Promise.allSettled(data.slice(i,i+10).map((r:any)=>deliver(r,cfg.vapid)));
        failed+=batch.filter(r=>r.status==="rejected").length;
      }
      return reply({processed:data.length,failed});
    }
    const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if(!token) return reply({},401);
    const {data:{user},error} = await db.auth.getUser(token);
    if(error || !user) return reply({},401);
    const {action,subscription,prefs} = await req.json();
    if(action==="key") {
      let cfg=await config();
      if(!cfg.vapid) {
        const set=await db.from("nm_push_config").update({vapid:webPush.generateVAPIDKeys()}).eq("id",1).is("vapid",null);
        if(set.error) throw set.error;
        cfg=await config();
      }
      return reply({key:cfg.vapid.publicKey});
    }
    const endpoint=subscription?.endpoint;
    if(!allowed(endpoint)) return reply({},400);
    if(action==="remove") {
      const del=await db.from("nm_devices").delete().eq("owner_id",user.id).eq("endpoint",endpoint);
      if(del.error) throw del.error;
      return reply({ok:true});
    }
    const keys=subscription.keys;
    if(action!=="save" || !/^[\w-]{87}$/.test(keys?.p256dh) || !/^[\w-]{22}$/.test(keys?.auth)
       || !Array.isArray(prefs?.categories) || !prefs.categories.length || prefs.categories.length>12
       || !prefs.categories.every((v:unknown)=>typeof v==="string" && v.length<=80)
       || ![0,5,10,25,50,100].includes(prefs.km)) return reply({},400);
    const [lat,lon]=prefs.km ? prefs.point : [null,null];
    if(prefs.km && (!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)) return reply({},400);
    const saved=await db.from("nm_devices").upsert({owner_id:user.id,endpoint,
      keys:{p256dh:keys.p256dh,auth:keys.auth},km:prefs.km,lat,lon,categories:prefs.categories,
      changed:new Date().toISOString()},{onConflict:"endpoint"});
    if(saved.error) throw saved.error;
    return reply({ok:true});
  } catch { return reply({error:"Paziņojumu pakalpojums nav pieejams."},503); }
});
