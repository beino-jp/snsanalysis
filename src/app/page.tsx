import { requireAuth } from "@/server/auth";
import { redirect } from "next/navigation";
export const dynamic="force-dynamic";
export default async function Page() {
  try{await requireAuth();}catch{redirect('/login');}
  redirect('/analyze');
}
