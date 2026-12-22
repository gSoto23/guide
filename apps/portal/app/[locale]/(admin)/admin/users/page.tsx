import { setRequestLocale } from "next-intl/server";
import { StaffUsersPage } from "@/components/admin/staff-users-page";

/** «Usuarios» (spec 039, design D1): the administrators, changed only by the master. */
export default async function UsersRoute({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <StaffUsersPage locale={locale} />;
}
