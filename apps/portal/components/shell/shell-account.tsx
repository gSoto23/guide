"use client";

import Link from "next/link";
import { useMeContext } from "@/lib/me-context";
import { Avatar } from "../avatar";
import { WorkspaceSwitcher } from "../workspace-switcher";

/**
 * The workspace switcher in the shell, or a placeholder of the same size while the account loads
 * (feature 017 FR-020). With no workspace there is nothing to switch: the page's empty state
 * offers to create one (spec 041 FR-012).
 */
export function ShellSwitcher() {
  const context = useMeContext();
  if (!context?.me) return <div className="shell-placeholder" aria-hidden="true" />;
  // In a support access the banner names the account; the switcher would offer the staff's own.
  if (context.me.memberships.length === 0 || context.me.support) return null;
  return <WorkspaceSwitcher me={context.me} onChanged={context.refresh} />;
}

/**
 * The account link at the bottom of the sidebar, once the account has loaded; with no workspace
 * «Mi cuenta» is in the menu itself (spec 041 FR-012).
 */
export function ShellAccountLink({ href, hint }: { href: string; hint: string }) {
  const me = useMeContext()?.me;
  if (!me || me.memberships.length === 0) return null;
  return (
    <Link href={href} className="side-account" title={me.user.name || me.user.email}>
      <Avatar name={me.user.name} email={me.user.email} />
      <span>
        {/* An email wraps after the "@", never mid-word (spec 015); inline to spare bundle bytes. */}
        <span className="side-account-name truncate-name">
          {me.user.name || (
            <>
              {me.user.email.split("@")[0]}@<wbr />
              {me.user.email.split("@")[1]}
            </>
          )}
        </span>
        <span className="side-account-hint">{hint}</span>
      </span>
    </Link>
  );
}
