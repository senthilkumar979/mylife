import { localDb } from "@/lib/local/db";
import type { LocalRecord } from "@/lib/local/db";
const collections=["routines","routineSchedules","routineCompletions","routineDayMarks","books","readingSessions","bookJournalEntries","quickCaptures","expenseCategories","expenseTransactions","budgets","quickTasks","todayPriorities","wisdomEntries","personalMilestones","dailyReflections"] as const;
type CollectionName=typeof collections[number];
export async function createPortableExport():Promise<Record<string,unknown>> {
 const records=await localDb.records.where("scope").equals("personal").toArray();
 const data:Record<string,unknown>={preferences:{},attachments:[]};
 for(const name of collections)data[name]=records.filter(r=>r.kind==="portable"&&r.data.collection===name).map(r=>r.data.value);
 for(const r of records.filter(x=>x.kind!=="portable")) {
   const name=r.kind==="routine"?"routines":r.kind==="task"?"quickTasks":"quickCaptures";
   (data[name] as unknown[]).push(r.data);
 }
 return {format:"mylife-export",formatVersion:1,exportedAt:new Date().toISOString(),appVersion:"pwa-0.2.0",databaseSchemaVersion:13,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,data};
}
export async function importPortableExport(value:unknown,save:(input:{id:string;kind:LocalRecord["kind"];scope:"personal";data:Record<string,unknown>})=>Promise<unknown>):Promise<number>{
 if(!value||typeof value!=="object")throw new Error("Invalid MyLife export.");
 const doc=value as Record<string,unknown>,data=doc.data as Record<string,unknown>|undefined;
 if(doc.format!=="mylife-export"||doc.formatVersion!==1||!data||typeof data!=="object")throw new Error("This is not a supported MyLife export v1 file.");
 let imported=0;
 for(const name of collections){
   const list=data[name];if(!Array.isArray(list))throw new Error(`Export is missing ${name}.`);
   for(const item of list){
     if(!item||typeof item!=="object")throw new Error(`Invalid record in ${name}.`);
     const value=item as Record<string,unknown>;
     const stableId=typeof value.id==="string"?value.id:name==="routineDayMarks"?`${String(value.routineId)}:${String(value.localDate)}`:name==="todayPriorities"?`${String(value.taskId)}:${String(value.localDate)}`:name==="dailyReflections"?String(value.localDate):"";
     if(!stableId)throw new Error(`Record in ${name} has no stable identifier.`);
     const kind:LocalRecord["kind"]=name==="routines"?"routine":name==="quickTasks"?"task":name==="quickCaptures"?"capture":"portable";
     await save({id:stableId,kind,scope:"personal",data:kind==="portable"?{collection:name,value}:value});imported++;
   }
 }
 return imported;
}