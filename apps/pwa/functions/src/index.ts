import {createHash,randomBytes,randomInt} from "node:crypto";
import {initializeApp} from "firebase-admin/app";
import {FieldValue,Timestamp,getFirestore} from "firebase-admin/firestore";
import {getMessaging} from "firebase-admin/messaging";
import {HttpsError,onCall,onRequest} from "firebase-functions/v2/https";
import {onSchedule} from "firebase-functions/v2/scheduler";
import {setGlobalOptions} from "firebase-functions/v2";
initializeApp();setGlobalOptions({region:"europe-west1",maxInstances:10});const db=getFirestore();
type Purpose="device"|"member";interface Profile{memberId:string;familyId:string;role:"owner"|"member";displayName:string}
function uidOf(req:{auth?:{uid:string}|null}){if(!req.auth?.uid)throw new HttpsError("unauthenticated","Restore your MyLife session first.");return req.auth.uid}
function digest(value:string){return createHash("sha256").update(value).digest("hex")}
function cleanCode(value:unknown){if(typeof value!=="string")throw new HttpsError("invalid-argument","Enter a pairing code.");const code=value.replace(/[-\s]/g,"").toUpperCase();if(!/^[A-Z0-9]{8}$/.test(code))throw new HttpsError("invalid-argument","Pairing codes contain eight letters or numbers.");return code}
async function getProfile(uid:string):Promise<Profile>{const snap=await db.doc(`users/${uid}`).get();if(!snap.exists)throw new HttpsError("failed-precondition","This device is not paired yet.");return snap.data() as Profile}
function newCode(){const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";return Array.from({length:8},()=>alphabet[randomInt(alphabet.length)]).join("")}

export const createFamily=onCall(async req=>{
 const uid=uidOf(req),displayName=typeof req.data?.displayName==="string"?req.data.displayName.trim().slice(0,60):"",deviceLabel=typeof req.data?.deviceLabel==="string"?req.data.deviceLabel.trim().slice(0,80):"Web device";
 if(!displayName)throw new HttpsError("invalid-argument","Enter your display name.");
 const userRef=db.doc(`users/${uid}`);if((await userRef.get()).exists)throw new HttpsError("already-exists","This browser is already paired.");
 const family=db.collection("families").doc(),member=family.collection("members").doc(uid),now=FieldValue.serverTimestamp();
 await db.runTransaction(async tx=>{tx.create(family,{name:"MyLife family",createdAt:now,createdBy:uid,memberCount:1});tx.create(member,{displayName,role:"owner",createdAt:now,status:"active"});tx.create(userRef,{memberId:uid,familyId:family.id,role:"owner",displayName,createdAt:now});tx.create(family.collection("devices").doc(uid),{memberId:uid,label:deviceLabel,platform:"web",createdAt:now,lastSeenAt:now});});
 return{memberId:uid,familyId:family.id,role:"owner",displayName};
});
export const createPairingCode=onCall(async req=>{
 const uid=uidOf(req),profile=await getProfile(uid),purpose=req.data?.purpose as Purpose;
 if(purpose!=="device"&&purpose!=="member")throw new HttpsError("invalid-argument","Invalid pairing purpose.");
 const family=await db.doc(`families/${profile.familyId}`).get();
 if(purpose==="member"&&Number(family.get("memberCount")??0)>=2)throw new HttpsError("failed-precondition","This family already has two members.");
 const code=newCode(),expiresAt=Timestamp.fromMillis(Date.now()+10*60_000);
 await db.doc(`pairingCodes/${digest(code)}`).create({familyId:profile.familyId,memberId:purpose==="device"?profile.memberId:null,purpose,createdBy:uid,createdAt:FieldValue.serverTimestamp(),expiresAt,consumedAt:null});
 return{code,purpose,expiresAt:expiresAt.toDate().toISOString()};
});
export const redeemPairingCode=onCall(async req=>{
 const uid=uidOf(req),code=cleanCode(req.data?.code),displayName=typeof req.data?.displayName==="string"?req.data.displayName.trim().slice(0,60):"",deviceLabel=typeof req.data?.deviceLabel==="string"?req.data.deviceLabel.trim().slice(0,80):"Web device";
 const userRef=db.doc(`users/${uid}`),codeRef=db.doc(`pairingCodes/${digest(code)}`);let result:Profile|undefined;
 await db.runTransaction(async tx=>{
  const [userSnap,codeSnap]=await Promise.all([tx.get(userRef),tx.get(codeRef)]);
  if(userSnap.exists)throw new HttpsError("already-exists","This browser is already paired.");
  if(!codeSnap.exists)throw new HttpsError("not-found","Pairing code not found.");
  const invite=codeSnap.data()!;const expires=invite.expiresAt as Timestamp;
  if(invite.consumedAt)throw new HttpsError("failed-precondition","This pairing code was already used.");
  if(!expires||expires.toMillis()<=Date.now())throw new HttpsError("deadline-exceeded","Pairing code expired. Generate another.");
  const familyId=String(invite.familyId),family=db.doc(`families/${familyId}`),memberId=invite.purpose==="device"?String(invite.memberId):uid,member=family.collection("members").doc(memberId);
  const memberSnap=await tx.get(member);if(invite.purpose==="device"&&!memberSnap.exists)throw new HttpsError("not-found","Member no longer exists.");
  if(invite.purpose==="member"){
   const familySnap=await tx.get(family);if(Number(familySnap.get("memberCount")??0)>=2)throw new HttpsError("failed-precondition","Family already has two members.");
  }
  const name=invite.purpose==="device"?String(memberSnap.get("displayName")??"MyLife member"):(displayName||"Family member");
  const role=invite.purpose==="device"&&memberSnap.get("role")==="owner"?"owner":"member";
  if(invite.purpose==="member"){tx.create(member,{displayName:name,role,createdAt:FieldValue.serverTimestamp(),status:"active"});tx.update(family,{memberCount:FieldValue.increment(1)});}
  tx.create(userRef,{memberId,familyId,role,displayName:name,createdAt:FieldValue.serverTimestamp()});
  tx.create(family.collection("devices").doc(uid),{memberId,label:deviceLabel,platform:"web",createdAt:FieldValue.serverTimestamp(),lastSeenAt:FieldValue.serverTimestamp()});
  tx.update(codeRef,{consumedAt:FieldValue.serverTimestamp(),consumedBy:uid});result={memberId,familyId,role,displayName:name};
 });
 return result!;
});
export const registerPushToken=onCall(async req=>{
 const uid=uidOf(req),p=await getProfile(uid),token=typeof req.data?.token==="string"?req.data.token:"";
 if(token.length<40||token.length>4096)throw new HttpsError("invalid-argument","Invalid push token.");
 await db.doc(`families/${p.familyId}/devices/${uid}`).set({memberId:p.memberId,label:String(req.data?.deviceLabel??"Web device").slice(0,80),platform:"web",pushToken:token,lastSeenAt:FieldValue.serverTimestamp()},{merge:true});
 return{registered:true};
});
export const scheduleReminder=onCall(async req=>{
 const uid=uidOf(req),p=await getProfile(uid),title=typeof req.data?.title==="string"?req.data.title.trim().slice(0,100):"",body=typeof req.data?.body==="string"?req.data.body.trim().slice(0,240):"",dueAtMs=Number(req.data?.dueAtMs);
 if(!title||!Number.isFinite(dueAtMs)||dueAtMs<Date.now()-60_000||dueAtMs>Date.now()+365*86400_000)throw new HttpsError("invalid-argument","Set a title and a future time within one year.");
 const ref=db.collection("families").doc(p.familyId).collection("reminders").doc();await ref.create({title,body,dueAt:Timestamp.fromMillis(dueAtMs),createdBy:p.memberId,status:"pending",createdAt:FieldValue.serverTimestamp()});return{reminderId:ref.id};
});
export const dispatchDueReminders=onSchedule("every 1 minutes",async()=>{
 const due=await db.collectionGroup("reminders").where("status","==","pending").where("dueAt","<=",Timestamp.now()).limit(100).get();
 for(const reminder of due.docs){
  const familyId=reminder.ref.parent.parent?.id;if(!familyId)continue;
  const devices=await db.collection("families").doc(familyId).collection("devices").get();
  const tokens=devices.docs.map(d=>d.get("pushToken")).filter((v):v is string=>typeof v==="string"&&v.length>0);
  if(tokens.length)await getMessaging().sendEachForMulticast({tokens,notification:{title:String(reminder.get("title")??"MyLife"),body:String(reminder.get("body")??"A reminder is due.")},data:{url:"/"},webpush:{notification:{icon:"/icons/icon-192.png",badge:"/icons/badge-72.png"}}});
  await reminder.ref.update({status:"sent",sentAt:FieldValue.serverTimestamp(),deliveredTo:tokens.length});
 }
});
export const createScriptableToken=onCall(async req=>{
 const uid=uidOf(req),p=await getProfile(uid),token=randomBytes(32).toString("base64url");
 await db.doc(`widgetTokens/${digest(token)}`).create({memberId:p.memberId,familyId:p.familyId,createdAt:FieldValue.serverTimestamp(),expiresAt:Timestamp.fromMillis(Date.now()+90*86400_000),revokedAt:null});
 return{token,expiresInDays:90};
});
export const revokeScriptableToken=onCall(async req=>{
 const uid=uidOf(req),p=await getProfile(uid),token=typeof req.data?.token==="string"?req.data.token:"";
 if(!token)throw new HttpsError("invalid-argument","Token is required.");
 const ref=db.doc(`widgetTokens/${digest(token)}`),snap=await ref.get();
 if(!snap.exists||snap.get("memberId")!==p.memberId)throw new HttpsError("not-found","Token not found.");
 await ref.update({revokedAt:FieldValue.serverTimestamp()});return{revoked:true};
});
export const scriptableRead=onRequest(async(req,res)=>{
 if(req.method!=="GET"){res.status(405).send("Method not allowed");return;}
 const header=req.header("authorization")??"",token=header.startsWith("Bearer ")?header.slice(7):"";
 if(!token||token.length>256){res.status(401).json({error:"unauthorized"});return;}
 const snap=await db.doc(`widgetTokens/${digest(token)}`).get(),expires=snap.get("expiresAt") as Timestamp|undefined;
 if(!snap.exists||snap.get("revokedAt")||!expires||expires.toMillis()<=Date.now()){res.status(401).json({error:"invalid_token"});return;}
 const memberId=String(snap.get("memberId")),familyId=String(snap.get("familyId"));
 const [personal,family]=await Promise.all([db.collection("members").doc(memberId).collection("records").limit(100).get(),db.collection("families").doc(familyId).collection("records").limit(100).get()]);
 const items:Array<Record<string,unknown>>=[...personal.docs,...family.docs].filter(d=>!d.get("deletedAt")).map(d=>({id:d.id,...d.data()} as Record<string,unknown>));
 res.set("Cache-Control","no-store").status(200).json({generatedAt:new Date().toISOString(),routines:items.filter(x=>x.kind==="routine"),tasks:items.filter(x=>x.kind==="task"),captures:items.filter(x=>x.kind==="capture")});
});