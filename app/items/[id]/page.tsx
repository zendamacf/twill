import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getItem, listBrands, listTags } from "@/lib/queries";
import { requireUser } from "@/lib/session";
import { ItemForm } from "../item-form";
import { ItemPage } from "../item-page";

export const metadata: Metadata = { title: "Edit item · Twill" };

export default async function EditItem({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const [item, brands, tags] = await Promise.all([
    getItem(user.id, (await params).id),
    listBrands(user.id),
    listTags(user.id),
  ]);
  if (!item) notFound();

  return (
    <ItemPage>
      {/* The key starts the form afresh for each item. */}
      <ItemForm key={item.id} item={item} brands={brands} tags={tags} />
    </ItemPage>
  );
}
