import { collection, doc, onSnapshot, runTransaction, serverTimestamp, type Unsubscribe } from "firebase/firestore";
import type { UserProfile } from "@/types/domain";
import { getFirestoreDb } from "@/lib/firebase/config";
import { localDb, type LocalRecord } from "@/lib/local/db";
export interface RecordInput { id?:string; kind:"routine"|"task"|"capture"|"portable"; scope:"personal"|"family"; data:Record<string,unknown>; }
function collectionPath(profile:UserProfile,scope:"personal"|"family"){return scope==="personal"?`members/${profile.memberId}/records`:`families/${profile.familyId}/records`;}
function localKey(scope:string,remoteId:string){return `${scope}:${remoteId}`;}
export async function saveRecord(profile:UserProfile,input:RecordInput):Promise<LocalRecord>{
 const remoteId=input.id??crypto.randomUUID(),now=Date.now(),key=localKey(input.scope,remoteId);
 const existing=await localDb.records.get(key);
 const local:LocalRecord={id:key,remoteId,kind:input.kind,scope:input.scope,ownerId:profile.memberId,familyId:profile.familyId,updatedAt:now,version:existing?.version??0,data:{...input.data,id:remoteId},syncState:"pending"};
 await localDb.records.put(local);
 try{
  const db=getFirestoreDb(),ref=doc(db,collectionPath(profile,input.scope),remoteId);
  const committed=await runTransaction(db,async tx=>{
   const snapshot=await tx.get(ref),remote=snapshot.exists()?snapshot.data():null;
   if(remote&&Number(remote.updatedAtMs??0)>now)return {...remote,__remoteWon:true} as Record<string,unknown>;
   const nextVersion=Number(remote?.version??0)+1;
   tx.set(ref,{id:remoteId,kind:input.kind,scope:input.scope,ownerId:profile.memberId,familyId:profile.familyId,data:local.data,version:nextVersion,updatedAt:serverTimestamp(),updatedAtMs:now,deletedAt:null});
   return {__remoteWon:false,version:nextVersion,updatedAtMs:now};
  });
  if(committed.__remoteWon===true){
   const remoteRecord:LocalRecord={...local,kind:(committed.kind as LocalRecord["kind"])??local.kind,ownerId:String(committed.ownerId??profile.memberId),familyId:profile.familyId,updatedAt:Number(committed.updatedAtMs??now),version:Number(committed.version??local.version),data:(committed.data as Record<string,unknown>)??local.data,deletedAt:committed.deletedAt?Date.now():undefined,syncState:"synced"};
   await localDb.records.put(remoteRecord);return remoteRecord;
  }
  const saved={...local,version:Number(committed.version??local.version),updatedAt:Number(committed.updatedAtMs??now),syncState:"synced" as const};
  await localDb.records.put(saved);return saved;
 }catch{const pending={...local,syncState:"pending" as const};await localDb.records.put(pending);return pending;}
}
export function subscribeToRecords(profile:UserProfile,onChange:(records:LocalRecord[])=>void,onError:(error:Error)=>void):Unsubscribe{
 const db=getFirestoreDb();let personal:LocalRecord[]=[],family:LocalRecord[]=[],personalReady=false,familyReady=false;
 const publish=async()=>{
  if(!personalReady||!familyReady)return;
  const all=[...personal,...family],remoteIds=new Set(all.map(item=>item.id));
  for(const remote of all){const local=await localDb.records.get(remote.id);if(!local||local.syncState!=="pending"||local.updatedAt<=remote.updatedAt)await localDb.records.put(remote);}
  const cached=await localDb.records.where("familyId").equals(profile.familyId).toArray();
  for(const local of cached){if(local.syncState==="synced"&&!local.deletedAt&&!remoteIds.has(local.id))await localDb.records.delete(local.id);}
  onChange((await localDb.records.where("familyId").equals(profile.familyId).toArray()).filter(item=>!item.deletedAt));
 };
 const convert=(scope:"personal"|"family",docId:string,data:Record<string,unknown>):LocalRecord=>({id:localKey(scope,docId),remoteId:docId,kind:(data.kind as LocalRecord["kind"])??"portable",scope,ownerId:String(data.ownerId??profile.memberId),familyId:profile.familyId,updatedAt:Number(data.updatedAtMs??Date.now()),version:Number(data.version??1),data:(data.data as Record<string,unknown>)??{},syncState:"synced"});
 const a=onSnapshot(collection(db,collectionPath(profile,"personal")),snap=>{personal=snap.docs.filter(d=>!d.data().deletedAt).map(d=>convert("personal",d.id,d.data()));personalReady=true;void publish().catch(e=>onError(e as Error));},onError);
 const b=onSnapshot(collection(db,collectionPath(profile,"family")),snap=>{family=snap.docs.filter(d=>!d.data().deletedAt).map(d=>convert("family",d.id,d.data()));familyReady=true;void publish().catch(e=>onError(e as Error));},onError);
 return()=>{a();b();};
}
export async function loadLocalRecords(profile:UserProfile){return localDb.records.where("familyId").equals(profile.familyId).toArray();}
export async function flushPending(profile:UserProfile):Promise<void>{
 const pending=await localDb.records.where("syncState").equals("pending").toArray();
 for(const item of pending){
  if(item.familyId!==profile.familyId)continue;
  try{
   if(item.deletedAt){const ref=doc(getFirestoreDb(),collectionPath(profile,item.scope),item.remoteId);await runTransaction(getFirestoreDb(),async tx=>{const snap=await tx.get(ref);if(snap.exists())tx.update(ref,{deletedAt:serverTimestamp(),updatedAtMs:item.deletedAt,version:Number(snap.data().version??0)+1});});await localDb.records.delete(item.id);}
   else await saveRecord(profile,{id:item.remoteId,kind:item.kind,scope:item.scope,data:item.data});
  }catch{return;}
 }
}
export async function removeRecord(profile:UserProfile,item:LocalRecord):Promise<void>{
 const now=Date.now(),tombstone={...item,deletedAt:now,syncState:"pending" as const};
 await localDb.records.put(tombstone);
 try{
  const db=getFirestoreDb(),ref=doc(db,collectionPath(profile,item.scope),item.remoteId);
  await runTransaction(db,async tx=>{const snap=await tx.get(ref);if(snap.exists())tx.update(ref,{deletedAt:serverTimestamp(),updatedAtMs:now,version:Number(snap.data().version??0)+1});});
  await localDb.records.delete(item.id);
 }catch{/* tombstone remains queued for the next successful sync */}
}