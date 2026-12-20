import {afterAll,beforeAll,beforeEach,describe,it} from "vitest";
import {readFile} from "node:fs/promises";
import {initializeTestEnvironment,assertFails,assertSucceeds,type RulesTestEnvironment} from "@firebase/rules-unit-testing";
import {doc,getDoc,setDoc,Timestamp} from "firebase/firestore";

let env:RulesTestEnvironment;
beforeAll(async()=>{
 const rules=await readFile(new URL("../../../firestore.rules",import.meta.url),"utf8");
 env=await initializeTestEnvironment({projectId:"demo-mylife",firestore:{rules}});
});
beforeEach(async()=>{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async context=>{
  const db=context.firestore();
  await setDoc(doc(db,"families/familyA"),{name:"Test family",memberCount:2});
  await setDoc(doc(db,"families/familyA/members/memberA"),{displayName:"Member A",role:"owner",status:"active"});
  await setDoc(doc(db,"families/familyA/members/memberB"),{displayName:"Member B",role:"member",status:"active"});
  await setDoc(doc(db,"users/deviceA"),{memberId:"memberA",familyId:"familyA",role:"owner",displayName:"Member A"});
  await setDoc(doc(db,"users/deviceB"),{memberId:"memberB",familyId:"familyA",role:"member",displayName:"Member B"});
  await setDoc(doc(db,"families/familyB/members/memberC"),{displayName:"Member C",role:"owner",status:"active"});
  await setDoc(doc(db,"users/deviceC"),{memberId:"memberC",familyId:"familyB",role:"owner",displayName:"Member C"});
 });
});
afterAll(async()=>{await env.cleanup();});
function record(id:string,scope:"personal"|"family",ownerId:string,familyId:string,version=1){
 return{id,kind:"task",scope,ownerId,familyId,data:{title:"Test task"},version,updatedAt:Timestamp.now(),updatedAtMs:Date.now(),deletedAt:null};
}
describe("Firestore ownership rules",()=>{
 it("allows a member to read their own private records",async()=>{
  const db=env.authenticatedContext("deviceA").firestore();
  await assertSucceeds(setDoc(doc(db,"members/memberA/records/taskA"),record("taskA","personal","memberA","familyA")));
  await assertSucceeds(getDoc(doc(db,"members/memberA/records/taskA")));
 });
 it("denies another family member access to private records",async()=>{
  const db=env.authenticatedContext("deviceB").firestore();
  await assertFails(getDoc(doc(db,"members/memberA/records/privateA")));
  await assertFails(setDoc(doc(db,"members/memberA/records/privateB"),record("privateB","personal","memberA","familyA")));
 });
 it("allows both family members to read and create shared records",async()=>{
  const owner=env.authenticatedContext("deviceA").firestore();
  const member=env.authenticatedContext("deviceB").firestore();
  await assertSucceeds(setDoc(doc(owner,"families/familyA/records/sharedA"),record("sharedA","family","memberA","familyA")));
  await assertSucceeds(getDoc(doc(member,"families/familyA/records/sharedA")));
  await assertSucceeds(setDoc(doc(member,"families/familyA/records/sharedB"),record("sharedB","family","memberB","familyA")));
 });
 it("denies a different family from reading shared records",async()=>{
  const owner=env.authenticatedContext("deviceA").firestore();
  const outsider=env.authenticatedContext("deviceC").firestore();
  await assertSucceeds(setDoc(doc(owner,"families/familyA/records/sharedA"),record("sharedA","family","memberA","familyA")));
  await assertFails(getDoc(doc(outsider,"families/familyA/records/sharedA")));
 });
 it("requires record versions to increase on update",async()=>{
  const db=env.authenticatedContext("deviceA").firestore();
  const ref=doc(db,"members/memberA/records/taskA");
  await assertSucceeds(setDoc(ref,record("taskA","personal","memberA","familyA",1)));
  await assertFails(setDoc(ref,record("taskA","personal","memberA","familyA",1)));
  await assertSucceeds(setDoc(ref,record("taskA","personal","memberA","familyA",2)));
 });
 it("prevents clients from changing server-owned identity mappings",async()=>{
  const db=env.authenticatedContext("deviceA").firestore();
  await assertFails(setDoc(doc(db,"users/deviceA"),{memberId:"memberC",familyId:"familyB"}));
 });
});
