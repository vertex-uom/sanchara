import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { AvailabilitySkeleton, BlockDetails, getBlockAction } from "@/features/availability";
import { getCompanyProperties } from "@/features/properties";
import { can } from "@/lib/auth/permissions";
import { getCurrentStaff } from "@/lib/auth/staff";

export const metadata = { title: "Date block" };

type BlockProps = Pick<PageProps<"/backoffice/p/[propertyId]/availability/blocks/[blockId]">, "params">;

// One date block, opened by its id.
export default function Page({ params }: PageProps<"/backoffice/p/[propertyId]/availability/blocks/[blockId]">) {
  return (
    <main id="main-content" tabIndex={-1} className="flex flex-col gap-5 px-4 py-5 outline-none sm:px-6 lg:px-8 lg:py-6">
      <Suspense fallback={<AvailabilitySkeleton />}>
        <Block params={params} />
      </Suspense>
    </main>
  );
}

async function Block({ params }: BlockProps) {
  const [{ propertyId, blockId }, user, properties] = await Promise.all([params, getCurrentStaff(), getCompanyProperties(), connection()]);
  if (!can(user, "blocks.manage")) redirect("/forbidden");
  const property = properties.find((item) => item.id === propertyId);
  if (!property) notFound();
  const result = await getBlockAction(propertyId, blockId);
  if (!result.ok && result.error.status === 404) notFound();
  if (!result.ok) throw new Error(result.error.message);

  return (
    <>
      <PageHeader
        title="Date block"
        place={{ name: property.name, location: `${property.town}, ${property.country}` }}
        titleClassName="font-bold text-brand-tropical"
      />
      <BlockDetails block={result.data} propertyId={propertyId} createdByName={user.fullName} />
    </>
  );
}
