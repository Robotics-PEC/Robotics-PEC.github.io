import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatInventoryMoney } from "@/lib/inventory/presentation";
import {
    archiveInventoryItem,
    createInventoryItem,
    fetchInventoryItems,
    updateInventoryItem,
} from "@/lib/supabase/actions/inventory.actions";
import {
    ITEM_CONDITIONS,
    type InventoryItem,
    type InventoryItemInput,
    type ItemCondition,
} from "@/types/inventory";
import { InventoryMessage } from "../InventoryLayout";

export function CatalogManager({ userId }: { userId: string }) {
    const [editing, setEditing] = useState<InventoryItem | "new" | null>(null);
    const [archiving, setArchiving] = useState<InventoryItem | null>(null);
    const [showArchived, setShowArchived] = useState(false);
    const catalog = useQuery({
        queryKey: ["inventory", userId, "manager-catalog"],
        queryFn: () => fetchInventoryItems(true),
    });
    const visible = (catalog.data ?? []).filter(
        (item) => showArchived || !item.archived_at,
    );
    const queryClient = useQueryClient();
    const archive = useMutation({
        mutationFn: archiveInventoryItem,
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ["inventory"] });
            toast.success("Item archived");
            setArchiving(null);
        },
    });

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-sm">
                    <input
                        type="checkbox"
                        className="accent-primary"
                        checked={showArchived}
                        onChange={(event) =>
                            setShowArchived(event.target.checked)
                        }
                    />
                    Show archived items
                </label>
                <Button onClick={() => setEditing("new")}>Add item</Button>
            </div>
            {catalog.isPending && (
                <InventoryMessage>Loading items…</InventoryMessage>
            )}
            {catalog.isError && (
                <InventoryMessage retry={() => void catalog.refetch()}>
                    Could not load items.
                </InventoryMessage>
            )}
            {catalog.isSuccess && !visible.length && (
                <InventoryMessage>No items to display.</InventoryMessage>
            )}
            <ul className="space-y-3">
                {visible.map((item) => (
                    <li key={item.id}>
                        <Card>
                            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
                                <CardTitle className="break-words text-lg">
                                    {item.name}
                                </CardTitle>
                                <Badge variant="outline">
                                    {item.archived_at
                                        ? "Archived"
                                        : item.condition}
                                </Badge>
                            </CardHeader>
                            <CardContent className="flex flex-wrap items-center justify-between gap-3">
                                <p className="text-sm text-muted-foreground">
                                    {item.category} · {item.available_quantity}{" "}
                                    of {item.total_quantity} available ·{" "}
                                    {formatInventoryMoney(
                                        item.price_equivalent,
                                    )}{" "}
                                    per unit
                                </p>
                                {!item.archived_at && (
                                    <div className="flex flex-wrap gap-2">
                                        <Button
                                            variant="outline"
                                            onClick={() => setEditing(item)}
                                        >
                                            Edit
                                        </Button>
                                        <Button
                                            variant="outline"
                                            onClick={() => {
                                                archive.reset();
                                                setArchiving(item);
                                            }}
                                        >
                                            Archive
                                        </Button>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </li>
                ))}
            </ul>
            {editing && (
                <ItemEditor
                    item={editing === "new" ? undefined : editing}
                    onClose={() => setEditing(null)}
                />
            )}
            {archiving && (
                <Dialog
                    open
                    onOpenChange={(open) => {
                        if (!open && !archive.isPending) setArchiving(null);
                    }}
                >
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Archive {archiving.name}?</DialogTitle>
                            <DialogDescription>
                                This removes the item from the member catalog.
                                Loan history and active returns remain
                                available.
                            </DialogDescription>
                        </DialogHeader>
                        {archive.isError && (
                            <p
                                role="alert"
                                className="text-sm text-destructive"
                            >
                                {archive.error.message}
                            </p>
                        )}
                        <DialogFooter>
                            <Button
                                variant="outline"
                                onClick={() => setArchiving(null)}
                                disabled={archive.isPending}
                            >
                                Cancel
                            </Button>
                            <Button
                                variant="destructive"
                                onClick={() => archive.mutate(archiving.id)}
                                disabled={archive.isPending}
                            >
                                {archive.isPending
                                    ? "Archiving…"
                                    : "Archive item"}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}
        </div>
    );
}

function ItemEditor({
    item,
    onClose,
}: {
    item?: InventoryItem;
    onClose: () => void;
}) {
    const [condition, setCondition] = useState<ItemCondition>(
        item?.condition ?? "Good",
    );
    const [error, setError] = useState("");
    const queryClient = useQueryClient();
    const save = useMutation({
        mutationFn: (input: InventoryItemInput) =>
            item
                ? updateInventoryItem(item.id, input, item)
                : createInventoryItem(input),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ["inventory"] });
            toast.success(item ? "Item updated" : "Item added");
            onClose();
        },
        onError: (failure) => setError(failure.message),
    });

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (save.isPending) return;
        const form = new FormData(event.currentTarget);
        const field = (key: string) => String(form.get(key) ?? "").trim();
        const input: InventoryItemInput = {
            name: field("name"),
            category: field("category"),
            description: field("description") || null,
            handling_instructions: field("handling_instructions") || null,
            image_url: field("image_url") || null,
            condition,
            total_quantity: Number(field("total_quantity")),
            available_quantity: Number(field("available_quantity")),
            price_equivalent: Number(field("price_equivalent")),
            max_borrow_days: Number(field("max_borrow_days")),
            max_quantity_per_request: Number(field("max_quantity_per_request")),
        };
        if (
            !input.name ||
            !input.category ||
            input.available_quantity > input.total_quantity
        ) {
            setError(
                "Enter a name and category. Available stock must fit within total stock.",
            );
            return;
        }
        if (input.image_url && !/^https?:\/\//i.test(input.image_url)) {
            setError(
                "Enter an image URL that starts with https:// or http://.",
            );
            return;
        }
        setError("");
        save.mutate(input);
    }

    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && !save.isPending) onClose();
            }}
        >
            <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle>{item ? "Edit item" : "Add item"}</DialogTitle>
                    <DialogDescription>
                        Set catalog details, stock and borrowing limits.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-4">
                    <fieldset
                        disabled={save.isPending}
                        className="grid gap-4 sm:grid-cols-2"
                    >
                        <EditorField
                            name="name"
                            label="Item name"
                            value={item?.name}
                            required
                            maxLength={120}
                        />
                        <EditorField
                            name="category"
                            label="Category"
                            value={item?.category}
                            required
                            maxLength={80}
                        />
                        <EditorField
                            name="total_quantity"
                            label="Total quantity"
                            type="number"
                            value={item?.total_quantity ?? 0}
                            min={0}
                            required
                        />
                        <EditorField
                            name="available_quantity"
                            label="Available quantity"
                            type="number"
                            value={item?.available_quantity ?? 0}
                            min={0}
                            required
                        />
                        <div className="space-y-2">
                            <Label htmlFor="item-condition">Condition</Label>
                            <Select
                                value={condition}
                                onValueChange={(value) =>
                                    setCondition(value as ItemCondition)
                                }
                                disabled={save.isPending}
                            >
                                <SelectTrigger id="item-condition">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {ITEM_CONDITIONS.map((value) => (
                                        <SelectItem key={value} value={value}>
                                            {value}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <EditorField
                            name="price_equivalent"
                            label="Replacement value (INR)"
                            type="number"
                            value={item?.price_equivalent ?? 0}
                            min={0}
                            max={99999999.99}
                            step="0.01"
                            required
                        />
                        <EditorField
                            name="max_borrow_days"
                            label="Max loan days"
                            type="number"
                            min={1}
                            value={item?.max_borrow_days ?? 7}
                            required
                        />
                        <EditorField
                            name="max_quantity_per_request"
                            label="Max units per request"
                            type="number"
                            min={1}
                            value={item?.max_quantity_per_request ?? 1}
                            required
                        />
                        <div className="space-y-2 sm:col-span-2">
                            <Label htmlFor="item-description">
                                Description
                            </Label>
                            <Textarea
                                id="item-description"
                                name="description"
                                defaultValue={item?.description ?? ""}
                                maxLength={2000}
                            />
                        </div>
                        <div className="space-y-2 sm:col-span-2">
                            <Label htmlFor="item-handling">
                                Handling instructions
                            </Label>
                            <Textarea
                                id="item-handling"
                                name="handling_instructions"
                                defaultValue={item?.handling_instructions ?? ""}
                                maxLength={2000}
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <EditorField
                                name="image_url"
                                label="Image URL (optional)"
                                type="url"
                                value={item?.image_url ?? ""}
                                maxLength={2048}
                            />
                        </div>
                    </fieldset>
                    {error && (
                        <p role="alert" className="text-sm text-destructive">
                            {error}
                        </p>
                    )}
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                            disabled={save.isPending}
                        >
                            Cancel
                        </Button>
                        <Button type="submit" disabled={save.isPending}>
                            {save.isPending ? "Saving…" : "Save item"}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function EditorField({
    name,
    label,
    value,
    ...props
}: {
    name: string;
    label: string;
    value?: string | number;
    type?: "number" | "url";
    min?: number;
    max?: number;
    maxLength?: number;
    step?: string;
    required?: boolean;
}) {
    return (
        <div className="space-y-2">
            <Label htmlFor={"item-" + name}>{label}</Label>
            <Input
                id={"item-" + name}
                name={name}
                defaultValue={value}
                {...props}
            />
        </div>
    );
}
