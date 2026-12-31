import { Menu } from "lucide-react";
import Link from "next/link";
import { logOut } from "./actions";

// A native popover closes on Escape or a click outside, and tells screen readers whether it is open.
export function AccountMenu({ email, canExport }: { email: string; canExport: boolean }) {
  return (
    <>
      <button type="button" className="icon-button menu-button" popoverTarget="account-menu">
        <Menu aria-hidden="true" />
        <span>Account</span>
      </button>
      <div id="account-menu" className="menu" popover="auto">
        <p>{email}</p>
        <Link href="/import">Import CSV</Link>
        {canExport && <a href="/export">Export CSV</a>}
        <form action={logOut}>
          <button type="submit">Log out</button>
        </form>
      </div>
    </>
  );
}
