export type DataScope="personal"|"family";
export interface UserProfile { memberId:string; familyId:string; role:"owner"|"member"; displayName:string; }
export interface MemberProfile { id:string; displayName:string; role:"owner"|"member"; createdAt:string; }
export interface DeviceRegistration { id:string; memberId:string; familyId:string; label:string; platform:"ios"|"macos"|"other"; createdAt:string; lastSeenAt:string; }
export interface SyncEnvelope<T extends Record<string,unknown>> { id:string; ownerId:string; scope:DataScope; familyId?:string; version:number; updatedAt:string; deletedAt?:string; data:T; }