import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default function ExpensesIndex() {
  redirect("/expenses/dashboard");
}
