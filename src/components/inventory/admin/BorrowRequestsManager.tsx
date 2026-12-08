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
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
    formatInventoryMoney,
    inventoryStatus,
    isOverdue,
} from "@/lib/inventory/presentation";
import {
    approveBorrowRequest,
    fetchAllBorrowRequests,
    markItemReturned,
    rejectBorrowRequest,
} from "@/lib/supabase/actions/inventory.actions";
import {
    ITEM_CONDITIONS,
    type InventoryRequest,
    type RequestStatus,
} from "@/types/inventory";
import { InventoryMessage } from "../InventoryLayout";

type Review = {
    request: InventoryRequest;
    action: "approve" | "reject" | "return";
};
const reviewLabels = {
    approve: "Approve request",
    reject: "Reject request",
    return: "Mark returned",
};
const successLabels = {
    approve: "Request approved",
    reject: "Request rejected",
    return: "Return recorded",
};

export function BorrowRequestsManager({ userId }: { userId: string }) {
    const [status, setStatus] = useState<RequestStatus | "all">("pending");
    const [review, setReview] = useState<Review | null>(null);
    const requests = useQuery({
        queryKey: ["inventory", userId, "manager-requests"],
        queryFn: fetchAllBorrowRequests,
    });
    const visible = (requests.data ?? []).filter(
        (request) => status === "all" || request.status === status,
    );

    return (
        <div className="space-y-4">
            <Select
                value={status}
                onValueChange={(value) => setStatus(value as typeof status)}
            >
                <SelectTrigger
                    aria-label="Filter requests by status"
                    className="w-full sm:w-52"
                >
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">All requests</SelectItem>
                    {Object.entries(inventoryStatus).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                            {label}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
            {requests.isPending && (
                <InventoryMessage>Loading requests…</InventoryMessage>
            )}
            {requests.isError && (
                <InventoryMessage retry={() => void requests.refetch()}>
                    Could not load requests.
                </InventoryMessage>
            )}
            {requests.isSuccess && !visible.length && (
                <InventoryMessage>
                    No requests match this status.
                </InventoryMessage>
            )}
            <ul className="space-y-3">
                {visible.map((request) => (
                    <li key={request.id}>
                        <Card>
                            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
                                <CardTitle className="break-words text-lg">
                                    {request.item?.name ?? "Inventory item"}
                                </CardTitle>
                                <div className="flex flex-wrap gap-2">
                                    <Badge variant="secondary">
                                        {inventoryStatus[request.status]}
                                    </Badge>
                                    {request.status === "approved" &&
                                        isOverdue(
                                            request.expected_return_date,
                                        ) && (
                                            <Badge variant="destructive">
                                                Overdue
                                            </Badge>
                                        )}
                                </div>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <dl className="grid gap-3 break-words text-sm sm:grid-cols-2 lg:grid-cols-3">
                                    <div>
                                        <dt className="text-muted-foreground">
                                            Borrower
                                        </dt>
                                        <dd>
                                            {request.profile?.fullName ||
                                                "Unnamed member"}
                                        </dd>
                                        {request.profile?.email && (
                                            <dd>{request.profile.email}</dd>
                                        )}
                                        {request.profile?.sid && (
                                            <dd>SID {request.profile.sid}</dd>
                                        )}
                                    </div>
                                    <div>
                                        <dt className="text-muted-foreground">
                                            Quantity and dates
                                        </dt>
                                        <dd>
                                            {request.quantity} units · Requested{" "}
                                            {request.start_date}
                                        </dd>
                                        <dd>
                                            Due {request.expected_return_date}
                                        </dd>
                                        {request.actual_return_date && (
                                            <dd>
                                                Returned{" "}
                                                {request.actual_return_date}
                                            </dd>
                                        )}
                                    </div>
                                    <div>
                                        <dt className="text-muted-foreground">
                                            Condition
                                        </dt>
                                        <dd>
                                            At request:{" "}
                                            {request.item_condition_snapshot}
                                        </dd>
                                        <dd>
                                            Current:{" "}
                                            {request.item?.condition ??
                                                "Unavailable"}
                                        </dd>
                                        {request.returned_condition && (
                                            <dd>
                                                At return:{" "}
                                                {request.returned_condition}
                                            </dd>
                                        )}
                                    </div>
                                    <div>
                                        <dt className="text-muted-foreground">
                                            Liability agreement
                                        </dt>
                                        <dd>
                                            {request.liability_consent_agreed
                                                ? "Accepted"
                                                : "Missing"}{" "}
                                            · {request.consent_signature_text}
                                        </dd>
                                        {request.unit_price_snapshot !=
                                            null && (
                                            <dd>
                                                {formatInventoryMoney(
                                                    request.unit_price_snapshot *
                                                        request.quantity,
                                                )}{" "}
                                                total
                                            </dd>
                                        )}
                                    </div>
                                    {request.rejection_reason && (
                                        <div>
                                            <dt className="text-muted-foreground">
                                                Rejection reason
                                            </dt>
                                            <dd>{request.rejection_reason}</dd>
                                        </div>
                                    )}
                                </dl>
                                {request.status === "pending" && (
                                    <div className="flex flex-wrap gap-2">
                                        <Button
                                            onClick={() =>
                                                setReview({
                                                    request,
                                                    action: "approve",
                                                })
                                            }
                                        >
                                            Approve
                                        </Button>
                                        <Button
                                            variant="outline"
                                            onClick={() =>
                                                setReview({
                                                    request,
                                                    action: "reject",
                                                })
                                            }
                                        >
                                            Reject
                                        </Button>
                                    </div>
                                )}
                                {request.status === "approved" && (
                                    <Button
                                        onClick={() =>
                                            setReview({
                                                request,
                                                action: "return",
                                            })
                                        }
                                    >
                                        Mark returned
                                    </Button>
                                )}
                            </CardContent>
                        </Card>
                    </li>
                ))}
            </ul>
            {review && (
                <ReviewDialog review={review} onClose={() => setReview(null)} />
            )}
        </div>
    );
}

function ReviewDialog({
    review,
    onClose,
}: {
    review: Review;
    onClose: () => void;
}) {
    const { action, request } = review;
    const [value, setValue] = useState("");
    const queryClient = useQueryClient();
    const mutation = useMutation({
        mutationFn: async () => {
            if (action === "approve") return approveBorrowRequest(request.id);
            if (action === "reject")
                return rejectBorrowRequest(request.id, value);
            return markItemReturned(request.id, value);
        },
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ["inventory"] });
            toast.success(successLabels[action]);
            onClose();
        },
        onError: () => {
            void queryClient.invalidateQueries({ queryKey: ["inventory"] });
        },
    });
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!mutation.isPending && (action !== "return" || value))
            mutation.mutate();
    }

    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && !mutation.isPending) onClose();
            }}
        >
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{reviewLabels[action]}</DialogTitle>
                    <DialogDescription>
                        {request.item?.name ?? "Inventory item"} ·{" "}
                        {request.quantity} units
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-4">
                    {action === "approve" && (
                        <p className="text-sm text-muted-foreground">
                            Approving reserves these units and removes them from
                            available stock.
                        </p>
                    )}
                    {action === "reject" && (
                        <div className="space-y-2">
                            <Label htmlFor="inventory-reason">
                                Reason (optional)
                            </Label>
                            <Textarea
                                id="inventory-reason"
                                maxLength={500}
                                value={value}
                                disabled={mutation.isPending}
                                onChange={(event) =>
                                    setValue(event.target.value)
                                }
                            />
                        </div>
                    )}
                    {action === "return" && (
                        <div className="space-y-2">
                            <Label htmlFor="inventory-condition">
                                Condition on return
                            </Label>
                            <Select
                                value={value}
                                onValueChange={setValue}
                                disabled={mutation.isPending}
                            >
                                <SelectTrigger id="inventory-condition">
                                    <SelectValue placeholder="Select condition" />
                                </SelectTrigger>
                                <SelectContent>
                                    {ITEM_CONDITIONS.map((condition) => (
                                        <SelectItem
                                            key={condition}
                                            value={condition}
                                        >
                                            {condition}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <p className="text-xs text-muted-foreground">
                                The selected condition updates the catalog item.
                            </p>
                        </div>
                    )}
                    {mutation.isError && (
                        <p role="alert" className="text-sm text-destructive">
                            {mutation.error.message}
                        </p>
                    )}
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                            disabled={mutation.isPending}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant={
                                action === "reject" ? "destructive" : "default"
                            }
                            disabled={
                                mutation.isPending ||
                                (action === "return" && !value)
                            }
                        >
                            {mutation.isPending
                                ? "Saving…"
                                : reviewLabels[action]}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
