import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migration = readFileSync(new URL("../supabase/migrations/202612270001_participant_and_segment_deletion.sql", import.meta.url), "utf8");
const participantAction = readFileSync(new URL("../src/app/admin/participants/actions.ts", import.meta.url), "utf8");
const festivalAction = readFileSync(new URL("../src/app/admin/actions.ts", import.meta.url), "utf8");
const festivalForm = readFileSync(new URL("../src/app/admin/_components/cms-editor-form.tsx", import.meta.url), "utf8");

test("participant deletion keeps super-admin authorization and clears only linked pending records", () => {
  assert.match(migration, /current_admin_role\(\) is distinct from 'super_admin'::public\.app_role/);
  assert.match(migration, /delete from public\.pending_festival_registrations where finalized_id=p_id/);
  assert.match(migration, /linked_pending_verification_records/);
  assert.match(migration, /grant execute on function public\.delete_festival_participant\(uuid\) to authenticated/);
  assert.match(participantAction, /console\.error\("\[admin\.participants\.delete\] Database deletion failed"/);
  assert.match(participantAction, /safeDatabaseDiagnostic/);
});

test("segment removal requires a keep/delete decision when registrations exist", () => {
  assert.match(festivalAction, /segmentRemovalDecision/);
  assert.match(festivalAction, /segmentRemoval: affected/);
  assert.match(festivalAction, /remove_festival_segments/);
  assert.match(festivalAction, /existingData\.segments/);
  assert.match(festivalAction, /p_segment_slugs:removedSegmentSlugs/);
  assert.match(festivalAction, /identity\.role !== "super_admin"/);
  assert.match(festivalForm, /Remove segment and keep registrations/);
  assert.match(festivalForm, /Delete registrations and segment/);
  assert.match(migration, /current_admin_role\(\) is distinct from 'super_admin'::public\.app_role/);
  assert.match(migration, /p_segment_slugs text\[\] default/);
  assert.match(migration, /r\.segment_slug=any\(coalesce\(p_segment_slugs/);
});
