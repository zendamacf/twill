import type { Metadata } from "next";
import { lastSizes, listBrands, listTags } from "@/lib/queries";
import { requireUser } from "@/lib/session";
import { ItemPage } from "../item-page";
import { NewItemForm } from "./new-item-form";

export const metadata: Metadata = { title: "Add item · Twill" };

export default async function NewItem({ searchParams }: { searchParams: Promise<{ brand?: string | string[] }> }) {
  const user = await requireUser();
  const { brand } = await searchParams;

  const [brands, tags, sizes] = await Promise.all([listBrands(user.id), listTags(user.id), lastSizes(user.id)]);

  return (
    <ItemPage>
      <NewItemForm brand={typeof brand === "string" ? brand : ""} brands={brands} tags={tags} lastSizes={sizes} />
    </ItemPage>
  );
}
