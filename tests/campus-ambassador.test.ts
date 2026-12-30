import assert from "node:assert/strict";
import test from "node:test";
import {
  caApplicationSchema,caAwardAssignmentSchema,caReferenceSchema,caReviewSchema,caSettingsSchema,
  caReferralCounts,canManageCampusAmbassadors,festivalCaSettings,pendingMemberCaReferral,publishedCaAwardResults,validCaPhotoInput,validCaReferral,
} from "../src/lib/campus-ambassador";

const validApplication={
  name:"Applicant Name",email:" APP@example.com ",phone:"01712345678",
  institution:"Example College",facebookUrl:"https://www.facebook.com/example",
  previousAmbassador:"no",willingToPromote:"yes",
  motivation:"I want to help students participate in science events.",
};

test("CA application requires the form answers and normalizes email",()=>{
  const parsed=caApplicationSchema.parse(validApplication);
  assert.equal(parsed.email,"app@example.com");
  for(const field of ["name","email","phone","institution","facebookUrl","previousAmbassador","willingToPromote","motivation"]){
    assert.equal(caApplicationSchema.safeParse({...validApplication,[field]:""}).success,false,field);
  }
  assert.equal(caApplicationSchema.safeParse({...validApplication,facebookUrl:"https://example.com/profile"}).success,false);
});

test("CA photo inputs reject missing, oversized and unsupported files",()=>{
  assert.equal(validCaPhotoInput(null),false);
  assert.equal(validCaPhotoInput({size:0,type:"image/png"}),false);
  assert.equal(validCaPhotoInput({size:1024*1024+1,type:"image/png"}),false);
  assert.equal(validCaPhotoInput({size:100,type:"application/pdf"}),false);
  assert.equal(validCaPhotoInput({size:1024*1024,type:"image/jpeg"}),true);
});

test("only existing admin editing roles may manage applications and view photos",()=>{
  for(const role of ["editor","executive_admin","super_admin"])
    assert.equal(canManageCampusAmbassadors(role),true,role);
  for(const role of [null,"contributor","visitor",""])
    assert.equal(canManageCampusAmbassadors(role),false,String(role));
});

test("CA referral must be approved for the same festival",()=>{
  const application={festival_id:"festival-a",status:"approved",email_verified_at:"2026-12-30T00:00:00Z"};
  assert.equal(validCaReferral(application,"festival-a"),true);
  assert.equal(validCaReferral({...application,email_verified_at:null},"festival-a"),false);
  assert.equal(validCaReferral({...application,status:"pending"},"festival-a"),false);
  assert.equal(validCaReferral(application,"festival-b"),false);
  assert.equal(validCaReferral(null,"festival-a"),false);
  assert.equal(caReferenceSchema.safeParse("ca-012345abcdef").success,true);
  assert.equal(caReferenceSchema.parse("ca-12345678"),"CA-12345678");
  assert.equal(caReferenceSchema.safeParse("CA-1234567").success,false);
  assert.equal(caReferenceSchema.safeParse("admin@gmail.com").success,false);
  assert.equal(pendingMemberCaReferral("approved-ca-id",0),"approved-ca-id");
  assert.equal(pendingMemberCaReferral("approved-ca-id",1),null);
  assert.equal(pendingMemberCaReferral(null,0),null);
});

test("CA review statuses and festival reward configuration are constrained",()=>{
  assert.equal(caReviewSchema.safeParse({id:"123e4567-e89b-42d3-a456-426614174000",status:"approved",note:"Reviewed"}).success,true);
  assert.equal(caReviewSchema.safeParse({id:"123e4567-e89b-42d3-a456-426614174000",status:"awarded",note:""}).success,false);
  assert.equal(caSettingsSchema.safeParse({published:true,open:true,heading:"Campus Ambassadors",rewards:[{name:"Club badge",availability:"20",eligibility:"Approved applicants",active:true}]}).success,true);
  assert.equal(caSettingsSchema.safeParse({heading:"",rewards:[]}).success,false);
});

test("an unconfigured festival still has a closed CA section",()=>{
  assert.equal(festivalCaSettings(undefined).heading,"Campus Ambassador");
  assert.equal(festivalCaSettings(undefined).open,false);
  assert.equal(festivalCaSettings({open:true,heading:"CA Team"}).open,true);
});

test("CA award decisions require a valid award name when present",()=>{
  const id="123e4567-e89b-42d3-a456-426614174000";
  assert.equal(caAwardAssignmentSchema.safeParse({id,award:"Best Campus Ambassador",published:true}).success,true);
  assert.equal(caAwardAssignmentSchema.safeParse({id,award:"Honorary Mention",published:false}).success,true);
  assert.equal(caAwardAssignmentSchema.safeParse({id,award:"",published:false}).success,true);
  assert.equal(caAwardAssignmentSchema.safeParse({id,award:"x",published:true}).success,false);
});

test("only published CA awards join the festival results",()=>{
  const rows=[
    {award:"Best Campus Ambassador",recipient:"Approved CA",institution:"College A",status:"published"},
    {award:"Honorary Mention",recipient:"Draft CA",institution:"College B",status:"draft"},
  ];
  assert.deepEqual(publishedCaAwardResults(rows).map(row=>row.recipient),["Approved CA"]);
  assert.equal(publishedCaAwardResults(rows)[0].segment,"Campus Ambassador");
});

test("CA referral totals count unique real confirmed participants",()=>{
  const rows=[
    {id:"1",ca_application_id:"ca-1",participant_key:"person-1",status:"registered",is_test:false},
    {id:"2",ca_application_id:"ca-1",participant_key:"person-1",status:"registered",is_test:false},
    {id:"3",ca_application_id:"ca-1",participant_key:"person-2",status:"registered",is_test:false},
    {id:"4",ca_application_id:"ca-1",participant_key:"person-3",status:"cancelled",is_test:false},
    {id:"5",ca_application_id:"ca-1",participant_key:"person-4",status:"registered",is_test:true},
    {id:"6",ca_application_id:"ca-2",participant_key:"person-1",status:"registered",is_test:false},
  ];
  assert.equal(caReferralCounts(rows).get("ca-1"),2);
  assert.equal(caReferralCounts(rows).get("ca-2"),1);
});
