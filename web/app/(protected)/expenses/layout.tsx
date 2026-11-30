import { requireAdmin } from "@/lib/auth";

/**
 * Expenses is admin-only, like Invoices: the segment layout gates every
 * /expenses route on the server, so hiding the nav link is not the only
 * barrier.
 */
export default async function ExpensesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAdmin();
  return <>{children}</>;
}
