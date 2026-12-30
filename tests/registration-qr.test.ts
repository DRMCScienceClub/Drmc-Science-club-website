import assert from "node:assert/strict";
import test from "node:test";
import QRCode from "qrcode";
import {campusAmbassadorQrUrl,participantQrUrl} from "../src/lib/registration-qr";

test("participant and CA references produce distinct permanent site URLs",()=>{
  const participant=participantQrUrl("PC04S00000017");
  const otherParticipant=participantQrUrl("PC04S00000018");
  const ambassador=campusAmbassadorQrUrl("CA-012345ABCDEF");
  assert.notEqual(participant,otherParticipant);
  assert.notEqual(participant,ambassador);
  assert.equal(new URL(participant).origin,"https://www.drmcsc.org");
  assert.match(participant,/\/q\/PC04S00000017$/);
  assert.match(ambassador,/\/q\/CA-012345ABCDEF$/);
  assert.match(campusAmbassadorQrUrl("CA-12345678"),/\/q\/CA-12345678$/);
  assert.throws(()=>participantQrUrl("invalid"));
  assert.throws(()=>campusAmbassadorQrUrl("CA-invalid"));
});

test("QR images encode distinct references with high error correction",async()=>{
  const first=await QRCode.toDataURL(participantQrUrl("PC04S00000017"),{errorCorrectionLevel:"H",margin:4,width:420});
  const second=await QRCode.toDataURL(participantQrUrl("PC04S00000018"),{errorCorrectionLevel:"H",margin:4,width:420});
  assert.match(first,/^data:image\/png;base64,/);
  assert.notEqual(first,second);
  assert.equal(QRCode.create(campusAmbassadorQrUrl("CA-012345ABCDEF"),{errorCorrectionLevel:"H"}).modules.size,37);
});
