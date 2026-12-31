import { logOut } from "./actions";

// A native popover closes on Escape or a click outside, and tells screen readers whether it is open.
export function AccountMenu({ email, canExport }: { email: string; canExport: boolean }) {
  return (
    <>
      <button type="button" className="menu-button" popoverTarget="account-menu">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 7H20M4 12H20M4 17H20" />
        </svg>
        <span>Account</span>
      </button>
      <div id="account-menu" className="menu" popover="auto">
        <p>{email}</p>
        {canExport && <a href="/export">Export CSV</a>}
        <form action={logOut}>
          <button type="submit">Log out</button>
        </form>
      </div>
    </>
  );
}
