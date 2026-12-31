import { redirect } from "next/navigation";
import { getUser } from "@/lib/session";
import { AuthForm } from "../auth-form";

export default async function SignUpPage() {
  if (await getUser()) redirect("/");
  if (process.env.ALLOW_SIGNUPS === "false") redirect("/login");
  return <AuthForm mode="signup" />;
}
