import {
    InventoryLayout,
    InventoryMessage,
} from "@/components/inventory/InventoryLayout";
import { BorrowRequestsManager } from "@/components/inventory/admin/BorrowRequestsManager";
import { CatalogManager } from "@/components/inventory/admin/CatalogManager";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { canAccessAdminInventory } from "@/lib/inventory/validation";
import { useAuthRole } from "@/lib/useAuthRole";

export default function InventoryManagementPage() {
    const { userId, role, loading } = useAuthRole();
    let content;
    if (loading) {
        content = <InventoryMessage>Loading inventory…</InventoryMessage>;
    } else if (!userId) {
        content = (
            <InventoryMessage login="/login?redirect=%2Fadmin%2Finventory">
                Log in to manage inventory.
            </InventoryMessage>
        );
    } else if (!canAccessAdminInventory(role?.slug)) {
        content = (
            <InventoryMessage>
                Only admins and developers can manage inventory.
            </InventoryMessage>
        );
    } else {
        content = (
            <Tabs key={userId} defaultValue="requests">
                <TabsList>
                    <TabsTrigger value="requests">Borrow requests</TabsTrigger>
                    <TabsTrigger value="catalog">Catalog and stock</TabsTrigger>
                </TabsList>
                <TabsContent value="requests">
                    <BorrowRequestsManager userId={userId} />
                </TabsContent>
                <TabsContent value="catalog">
                    <CatalogManager userId={userId} />
                </TabsContent>
            </Tabs>
        );
    }

    return (
        <InventoryLayout
            title="Inventory Management"
            description="Review borrow requests and manage equipment stock."
        >
            {content}
        </InventoryLayout>
    );
}
