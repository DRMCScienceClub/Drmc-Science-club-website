import { requireRole } from "@/lib/auth";
import { AdminShell } from "../_components/admin-shell";
import { loadFestivals } from "./source";
import { Configuration } from "./configuration";
export default async function SheetSettings() {
  const identity = await requireRole(["editor","super_admin"], "/admin/registration-sheets");
  const festivals = await loadFestivals();
  return <AdminShell identity={identity} active="festivals"><h1 className="text-3xl font-bold">Blank registration sheets</h1>
    {festivals.length ? <Configuration festivals={festivals}/> : <p>Add a festival and its segments to configure a sheet.</p>}
  </AdminShell>;
}
