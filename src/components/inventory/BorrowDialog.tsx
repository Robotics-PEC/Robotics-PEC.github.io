import { useState, type FormEvent } from "react";
import { addDays, format } from "date-fns";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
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
    calculateLiabilityAmount,
    validateBorrowRequest,
} from "@/lib/inventory/validation";
import {
    formatInventoryMoney,
    inventoryToday,
} from "@/lib/inventory/presentation";
import { submitBorrowRequest } from "@/lib/supabase/actions/inventory.actions";
import type { InventoryItem } from "@/types/inventory";

export function BorrowDialog({
    item,
    onClose,
}: {
    item: InventoryItem;
    onClose: () => void;
}) {
    const [date, setDate] = useState<Date>();
    const [quantity, setQuantity] = useState("1");
    const [agreed, setAgreed] = useState(false);
    const [signature, setSignature] = useState("");
    const [error, setError] = useState("");
    const queryClient = useQueryClient();
    const mutation = useMutation({
        mutationFn: submitBorrowRequest,
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ["inventory"] });
            toast.success("Borrow request submitted");
            onClose();
        },
        onError: (failure) => {
            setError(failure.message);
            void queryClient.invalidateQueries({ queryKey: ["inventory"] });
        },
    });
    const today = inventoryToday();
    const lastDay = addDays(today, item.max_borrow_days);
    const maximum = Math.min(
        item.available_quantity,
        item.max_quantity_per_request,
    );
    const unavailable = maximum < 1 || item.condition === "Damaged/Maintenance";
    const amount = calculateLiabilityAmount(
        item.price_equivalent,
        Number(quantity),
    );

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (mutation.isPending || unavailable) return;
        if (!date) {
            setError("Choose a return date.");
            return;
        }
        const result = validateBorrowRequest(item, {
            quantity: Number(quantity),
            startDate: inventoryToday(),
            expectedReturnDate: date,
            liabilityAgreed: agreed,
            signature,
        });
        if (!result.valid) {
            setError(result.error ?? "Check your request details.");
            return;
        }
        setError("");
        mutation.mutate({
            item_id: item.id,
            quantity: Number(quantity),
            expected_return_date: format(date, "yyyy-MM-dd"),
            liability_consent_agreed: agreed,
            consent_signature_text: signature,
            item_condition_snapshot: item.condition,
            unit_price_snapshot: item.price_equivalent,
        });
    }

    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && !mutation.isPending) onClose();
            }}
        >
            <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle>{item.name}</DialogTitle>
                    <DialogDescription>
                        {item.category} · {item.condition} ·{" "}
                        {formatInventoryMoney(item.price_equivalent)} per unit
                    </DialogDescription>
                </DialogHeader>
                {item.description && (
                    <p className="whitespace-pre-wrap text-sm">
                        {item.description}
                    </p>
                )}
                {item.handling_instructions && (
                    <div className="rounded-md bg-muted p-3 text-sm">
                        <p className="font-medium">Handling instructions</p>
                        <p className="whitespace-pre-wrap">
                            {item.handling_instructions}
                        </p>
                    </div>
                )}
                {unavailable ? (
                    <p className="text-sm text-muted-foreground">
                        This item is unavailable for borrowing.
                    </p>
                ) : (
                    <form onSubmit={submit} className="space-y-4">
                        <fieldset
                            disabled={mutation.isPending}
                            className="space-y-4"
                        >
                            <div className="space-y-2">
                                <Label htmlFor="borrow-quantity">
                                    Quantity (up to {maximum})
                                </Label>
                                <Input
                                    id="borrow-quantity"
                                    type="number"
                                    min={1}
                                    max={maximum}
                                    step={1}
                                    required
                                    value={quantity}
                                    onChange={(event) => {
                                        setQuantity(event.target.value);
                                        setAgreed(false);
                                    }}
                                />
                            </div>
                            <fieldset className="space-y-2">
                                <legend className="text-sm font-medium">
                                    Return date
                                </legend>
                                <p
                                    className="text-sm text-muted-foreground"
                                    aria-live="polite"
                                >
                                    {date
                                        ? format(date, "PPP")
                                        : "Choose a date within " +
                                          item.max_borrow_days +
                                          " days."}
                                </p>
                                <Calendar
                                    mode="single"
                                    selected={date}
                                    onSelect={setDate}
                                    defaultMonth={today}
                                    fromDate={today}
                                    toDate={lastDay}
                                    disabled={[
                                        { before: today },
                                        { after: lastDay },
                                    ]}
                                    className="w-fit rounded-md border"
                                />
                            </fieldset>
                            <div className="space-y-3 rounded-md border p-4 text-sm">
                                <p className="font-medium">
                                    Liability agreement
                                </p>
                                <label className="flex items-start gap-2">
                                    <input
                                        className="mt-1 accent-primary"
                                        type="checkbox"
                                        checked={agreed}
                                        onChange={(event) =>
                                            setAgreed(event.target.checked)
                                        }
                                        required
                                    />
                                    <span>
                                        I agree to follow the handling
                                        instructions and return the equipment in
                                        the stated condition. I accept liability
                                        for repair or replacement up to{" "}
                                        {formatInventoryMoney(amount)}.
                                    </span>
                                </label>
                                <Label htmlFor="borrow-signature">
                                    Type your full name or SID to sign
                                </Label>
                                <Input
                                    id="borrow-signature"
                                    required
                                    minLength={3}
                                    maxLength={160}
                                    value={signature}
                                    onChange={(event) =>
                                        setSignature(event.target.value)
                                    }
                                />
                            </div>
                        </fieldset>
                        {error && (
                            <p
                                role="alert"
                                className="text-sm text-destructive"
                            >
                                {error}
                            </p>
                        )}
                        <DialogFooter>
                            <Button type="submit" disabled={mutation.isPending}>
                                {mutation.isPending
                                    ? "Submitting…"
                                    : "Submit request"}
                            </Button>
                        </DialogFooter>
                    </form>
                )}
            </DialogContent>
        </Dialog>
    );
}
