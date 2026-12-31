import type { Metadata } from "next";
import { listBrands } from "@/lib/queries";
import { requireUser } from "@/lib/session";
import { ItemForm } from "../item-form";
import { ItemPage } from "../item-page";

export const metadata: Metadata = { title: "Add item · Twill" };

export default async function NewItem({ searchParams }: { searchParams: Promise<{ brand?: string | string[] }> }) {
  const user = await requireUser();
  const { brand } = await searchParams;

  return (
    <ItemPage>
      <ItemForm brand={typeof brand === "string" ? brand : ""} brands={await listBrands(user.id)} />
    </ItemPage>
  );
}
