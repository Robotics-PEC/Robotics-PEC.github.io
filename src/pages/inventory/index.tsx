import {
    InventoryLayout,
    InventoryMessage,
} from "@/components/inventory/InventoryLayout";
import { MemberInventory } from "@/components/inventory/MemberInventory";
import { useAuthRole } from "@/lib/useAuthRole";

export default function InventoryPage() {
    const { userId, loading } = useAuthRole();
    return (
        <InventoryLayout
            title="Inventory"
            description="Browse lab equipment and track your borrow requests."
        >
            {loading ? (
                <InventoryMessage>Loading inventory…</InventoryMessage>
            ) : userId ? (
                <MemberInventory key={userId} userId={userId} />
            ) : (
                <InventoryMessage login="/login?redirect=%2Finventory">
                    Log in to browse equipment.
                </InventoryMessage>
            )}
        </InventoryLayout>
    );
}
