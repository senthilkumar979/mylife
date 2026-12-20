import { localDb } from "@/lib/local/db";
import type { LocalRecord } from "@/lib/local/db";
const collections=["routines","routineSchedules","routineCompletions","routineDayMarks","books","readingSessions","bookJournalEntries","quickCaptures","expenseCategories","expenseTransactions","budgets","quickTasks","todayPriorities","wisdomEntries","personalMilestones","dailyReflections"] as const;
type CollectionName=typeof collections[number];
function todayLocalDate(){const parts=new Intl.DateTimeFormat("en-CA",{year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());return parts;}
export async function createPortableExport():Promise<Record<string,unknown>> {
 const records=await localDb.records.where("scope").equals("personal").toArray();
 const data:Record<string,unknown>={preferences:{},attachments:[]};
 for(const name of collections)data[name]=records.filter(r=>r.kind==="portable"&&r.data.collection===name).map(r=>r.data.value);
 const iso=(value:unknown)=>typeof value==="string"?value:new Date(typeof value==="number"?value:Date.now()).toISOString();
 const localDate=todayLocalDate();
 const routines=records.filter(r=>r.kind==="routine");
 data.routines=routines.map(r=>({id:r.remoteId,name:String(r.data.name??"Routine"),description:null,category:null,dailyTarget:1,isActive:true,startDate:null,endDate:null,createdAt:iso(r.data.createdAt),updatedAt:iso(r.data.updatedAt??r.updatedAt)}));
 const completionMap=new Map((data.routineCompletions as Array<Record<string,unknown>>).map(item=>[String(item.id),item] as const));
 for(const r of routines.filter(item=>item.data.completed===true)){const id=`${r.remoteId}:${localDate}`;completionMap.set(id,{id,routineId:r.remoteId,localDate,completedAt:iso(r.data.updatedAt??r.updatedAt),note:null,createdAt:iso(r.data.createdAt)});}
 data.routineCompletions=[...completionMap.values()];
 data.quickTasks=records.filter(r=>r.kind==="task").map(r=>({id:r.remoteId,title:String(r.data.title??"Task"),description:typeof r.data.description==="string"?r.data.description:null,dueDate:typeof r.data.dueDate==="string"?r.data.dueDate:null,priority:r.data.priority==="high"||r.data.priority==="low"?r.data.priority:"normal",isCompleted:r.data.isCompleted===true,completedAt:typeof r.data.completedAt==="string"?r.data.completedAt:null,createdAt:iso(r.data.createdAt),updatedAt:iso(r.data.updatedAt??r.updatedAt)}));
 data.quickCaptures=records.filter(r=>r.kind==="capture").map(r=>({id:r.remoteId,content:String(r.data.content??""),type:r.data.type==="thought"||r.data.type==="quote"||r.data.type==="task"||r.data.type==="bookNote"?r.data.type:"idea",capturedAt:iso(r.data.capturedAt??r.updatedAt),status:r.data.status==="processed"||r.data.status==="archived"?r.data.status:"inbox",convertedTaskId:typeof r.data.convertedTaskId==="string"?r.data.convertedTaskId:null,convertedKind:r.data.convertedKind==="task"||r.data.convertedKind==="note"||r.data.convertedKind==="readingIdea"?r.data.convertedKind:null}));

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