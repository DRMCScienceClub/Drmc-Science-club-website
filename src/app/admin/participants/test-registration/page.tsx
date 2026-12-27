import {requireRole} from "@/lib/auth";
import {AdminShell} from "../../_components/admin-shell";
import {loadFestivals} from "../../registration-sheets/source";
import {TestRegistrationForm} from "./form";
export default async function TestRegistrationPage(){
  const identity=await requireRole(["editor","super_admin"],"/admin/participants/test-registration");
  return <AdminShell identity={identity} active="participants"><TestRegistrationForm festivals={await loadFestivals()}/></AdminShell>;
}
