import { redirect } from "next/navigation";
import { getUser } from "@/lib/session";
import { signUpsOpen } from "@/lib/signups";
import { AuthForm } from "../auth-form";

export default async function LoginPage() {
  if (await getUser()) redirect("/");
  return <AuthForm mode="login" showSignUp={signUpsOpen()} />;
}
