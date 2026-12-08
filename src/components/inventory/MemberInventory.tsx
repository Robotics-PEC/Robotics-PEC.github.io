import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Package, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
    fetchInventoryItems,
    fetchUserBorrowRequests,
} from "@/lib/supabase/actions/inventory.actions";
import { inventoryStatus, isOverdue } from "@/lib/inventory/presentation";
import type { InventoryItem } from "@/types/inventory";
import { InventoryMessage } from "./InventoryLayout";
import { BorrowDialog } from "./BorrowDialog";

export function MemberInventory({ userId }: { userId: string }) {
    const [search, setSearch] = useState("");
    const [category, setCategory] = useState("");
    const [selected, setSelected] = useState<InventoryItem | null>(null);
    const catalog = useQuery({
        queryKey: ["inventory", userId, "catalog"],
        queryFn: () => fetchInventoryItems(),
    });
    const items = catalog.data ?? [];
    const categories = [...new Set(items.map((item) => item.category))].sort();
    const term = search.trim().toLowerCase();
    const visible = items.filter(
        (item) =>
            (!category || item.category === category) &&
            [item.name, item.category, item.description].some((value) =>
                value?.toLowerCase().includes(term),
            ),
    );

    return (
        <Tabs defaultValue="catalog">
            <TabsList>
                <TabsTrigger value="catalog">Catalog</TabsTrigger>
                <TabsTrigger value="loans">My loans</TabsTrigger>
            </TabsList>
            <TabsContent value="catalog" className="space-y-4">
                <div className="flex flex-wrap gap-3">
                    <div className="relative w-full sm:max-w-sm">
                        <Search
                            aria-hidden="true"
                            className="absolute left-3 top-3 h-4 w-4 text-muted-foreground"
                        />
                        <Input
                            type="search"
                            aria-label="Search inventory"
                            placeholder="Search equipment"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            className="pl-9"
                        />
                    </div>
                    <Select
                        value={category || "all"}
                        onValueChange={(value) =>
                            setCategory(value === "all" ? "" : value.slice(9))
                        }
                    >
                        <SelectTrigger
                            aria-label="Filter by category"
                            className="w-full sm:w-52"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All categories</SelectItem>
                            {categories.map((name) => (
                                <SelectItem
                                    key={name}
                                    value={"category:" + name}
                                >
                                    {name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                {catalog.isPending && (
                    <InventoryMessage>Loading catalog…</InventoryMessage>
                )}
                {catalog.isError && (
                    <InventoryMessage retry={() => void catalog.refetch()}>
                        Could not load the catalog.
                    </InventoryMessage>
                )}
                {catalog.isSuccess && visible.length === 0 && (
                    <InventoryMessage>
                        {items.length
                            ? "No items match these filters."
                            : "The catalog is empty."}
                    </InventoryMessage>
                )}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {visible.map((item) => (
                        <button
                            type="button"
                            key={item.id}
                            onClick={() => setSelected(item)}
                            aria-haspopup="dialog"
                            className="group h-full rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            <Card className="h-full overflow-hidden transition-colors group-hover:border-primary/50">
                                <div className="flex h-36 items-center justify-center bg-muted text-muted-foreground">
                                    {item.image_url ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={item.image_url}
                                            alt=""
                                            loading="lazy"
                                            referrerPolicy="no-referrer"
                                            className="h-full w-full object-contain"
                                        />
                                    ) : (
                                        <Package
                                            aria-hidden="true"
                                            className="h-8 w-8"
                                        />
                                    )}
                                </div>
                                <CardHeader className="space-y-1">
                                    <p className="text-xs text-muted-foreground">
                                        {item.category}
                                    </p>
                                    <CardTitle className="break-words text-lg">
                                        {item.name}
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="flex flex-wrap items-center gap-2">
                                    <Badge variant="outline">
                                        {item.condition}
                                    </Badge>
                                    <Badge
                                        variant={
                                            item.available_quantity
                                                ? "secondary"
                                                : "outline"
                                        }
                                    >
                                        {item.available_quantity
                                            ? item.available_quantity +
                                              " of " +
                                              item.total_quantity +
                                              " available"
                                            : "Out of stock"}
                                    </Badge>
                                </CardContent>
                            </Card>
                        </button>
                    ))}
                </div>
                {selected && (
                    <BorrowDialog
                        key={selected.id}
                        item={selected}
                        onClose={() => setSelected(null)}
                    />
                )}
            </TabsContent>
            <TabsContent value="loans">
                <MemberLoans userId={userId} />
            </TabsContent>
        </Tabs>
    );
}

function MemberLoans({ userId }: { userId: string }) {
    const requests = useQuery({
        queryKey: ["inventory", userId, "loans"],
        queryFn: () => fetchUserBorrowRequests(userId),
    });

    if (requests.isPending)
        return <InventoryMessage>Loading your loans…</InventoryMessage>;
    if (requests.isError)
        return (
            <InventoryMessage retry={() => void requests.refetch()}>
                Could not load your loans.
            </InventoryMessage>
        );
    if (!requests.data.length)
        return (
            <InventoryMessage>
                You haven’t requested any equipment yet.
            </InventoryMessage>
        );

    return (
        <ul className="space-y-3">
            {requests.data.map((request) => (
                <li key={request.id}>
                    <Card>
                        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
                            <CardTitle className="text-base">
                                {request.item?.name ?? "Inventory item"}
                            </CardTitle>
                            <Badge variant="secondary">
                                {inventoryStatus[request.status]}
                            </Badge>
                        </CardHeader>
                        <CardContent className="space-y-1 text-sm text-muted-foreground">
                            <p>
                                Quantity {request.quantity} · Requested{" "}
                                {request.start_date} · Due{" "}
                                {request.expected_return_date}
                            </p>
                            {request.status === "approved" &&
                                isOverdue(request.expected_return_date) && (
                                    <p className="font-medium text-destructive">
                                        Overdue
                                    </p>
                                )}
                            {request.actual_return_date && (
                                <p>
                                    Returned {request.actual_return_date}
                                    {request.returned_condition &&
                                        " · " + request.returned_condition}
                                </p>
                            )}
                            {request.rejection_reason && (
                                <p>Reason: {request.rejection_reason}</p>
                            )}
                        </CardContent>
                    </Card>
                </li>
            ))}
        </ul>
    );
}
