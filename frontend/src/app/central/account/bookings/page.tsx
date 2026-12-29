import { redirect } from "next/navigation";

// The bookings list is the Traveller Dashboard itself.
export default function Page() {
  redirect("/account");
}
