import type { Metadata } from "next";
import { lastSizes, listBrands } from "@/lib/queries";
import { requireUser } from "@/lib/session";
import { ItemPage } from "../item-page";
import { NewItemForm } from "./new-item-form";

export const metadata: Metadata = { title: "Add item · Twill" };

export default async function NewItem({ searchParams }: { searchParams: Promise<{ brand?: string | string[] }> }) {
  const user = await requireUser();
  const { brand } = await searchParams;

  const [brands, sizes] = await Promise.all([listBrands(user.id), lastSizes(user.id)]);

  return (
    <ItemPage>
      <NewItemForm brand={typeof brand === "string" ? brand : ""} brands={brands} lastSizes={sizes} />
    </ItemPage>
  );
}
