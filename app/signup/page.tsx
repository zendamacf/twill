import { redirect } from "next/navigation";
import { getUser } from "@/lib/session";
import { signUpsOpen } from "@/lib/signups";
import { AuthForm } from "../auth-form";

export default async function SignUpPage() {
  if (await getUser()) redirect("/");
  if (!signUpsOpen()) redirect("/login");
  return <AuthForm mode="signup" />;
}
