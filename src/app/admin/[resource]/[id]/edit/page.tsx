import { notFound } from "next/navigation";
import { z } from "zod";
import { AdminShell } from "@/app/admin/_components/admin-shell";
import { AdminPageHeader } from "@/app/admin/_components/admin-page-header";
import { CmsEditorForm } from "@/app/admin/_components/cms-editor-form";
import { requireAdmin } from "@/lib/auth";
import { getCmsRecord, listPublishedMediaChoices } from "@/lib/cms/admin-repository";
import { getCmsResource } from "@/lib/cms/resources";

export const dynamic = "force-dynamic";

export default async function EditCmsRecordPage({ params }: { params: Promise<{ resource: string; id: string }> }) {
  const { resource: resourceKey, id } = await params;
  const resource = getCmsResource(resourceKey);
  if (!resource || !z.uuid().safeParse(id).success) notFound();
  const identity = await requireAdmin(`/admin/${resource.key}/${id}/edit`);
  const [record, media] = await Promise.all([
    getCmsRecord(resource, id),
    listPublishedMediaChoices(),
  ]);
  if (!record) notFound();

  return (
    <AdminShell identity={identity} active={resource.key}>
      <div className="mx-auto max-w-[1380px]">
        <AdminPageHeader eyebrow={resource.label} title={`Edit ${resource.singular}`} description={`Update “${record.title}” using the visual content sections below. Existing metadata is preserved until you change or remove it.`} />
        <CmsEditorForm resource={resource} record={record} role={identity.role} media={media} />
      </div>
    </AdminShell>
  );
}
