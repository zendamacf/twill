import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { ItemPage } from "../items/item-page";
import { ImportForm } from "./import-form";

export const metadata: Metadata = { title: "Import CSV · Twill" };

export default async function Import() {
  await requireUser();

  return (
    <ItemPage>
      <ImportForm />
    </ItemPage>
  );
}
