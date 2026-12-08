import { client } from "../supabase";
import type {
    InventoryItem,
    InventoryItemInput,
    InventoryRequest,
    BorrowRequestInput,
} from "@/types/inventory";

/* ----------------------------------------------------------------- Items CRUD */

export async function fetchInventoryItems(
    includeArchived = false,
): Promise<InventoryItem[]> {
    let query = client
        .from("inventory_items")
        .select("*")
        .order("name", { ascending: true });
    if (!includeArchived) query = query.is("archived_at", null);
    const { data, error } = await query;

    if (error) {
        throw new Error(error.message);
    }

    return (data as InventoryItem[]) ?? [];
}

export async function fetchInventoryItemById(
    id: string,
): Promise<InventoryItem | null> {
    const { data, error } = await client
        .from("inventory_items")
        .select("*")
        .eq("id", id)
        .single();

    if (error) {
        throw new Error(error.message);
    }

    return data as InventoryItem;
}

export async function createInventoryItem(
    item: InventoryItemInput,
): Promise<InventoryItem> {
    const { data, error } = await client
        .from("inventory_items")
        .insert([item])
        .select()
        .single();

    if (error) {
        throw new Error(error.message);
    }

    return data as InventoryItem;
}

export async function updateInventoryItem(
    id: string,
    item: Partial<InventoryItemInput>,
    original: Pick<InventoryItem, "updated_at">,
): Promise<InventoryItem> {
    const { data, error } = await client
        .from("inventory_items")
        .update({ ...item, updated_at: new Date().toISOString() })
        .eq("id", id)
        .eq("updated_at", original.updated_at)
        .select()
        .maybeSingle();

    if (error) {
        throw new Error(error.message);
    }

    if (!data)
        throw new Error(
            "This item changed. Reopen it to edit the current details.",
        );
    return data as InventoryItem;
}

export async function archiveInventoryItem(id: string): Promise<void> {
    const { error } = await client
        .from("inventory_items")
        .update({
            archived_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select("id")
        .single();
    if (error) throw new Error(error.message);
}

export async function submitBorrowRequest(
    input: BorrowRequestInput,
): Promise<InventoryRequest> {
    const { data, error } = await client.rpc("submit_inventory_request", {
        p_item_id: input.item_id,
        p_quantity: input.quantity,
        p_expected_return_date: input.expected_return_date,
        p_liability_agreed: input.liability_consent_agreed,
        p_signature: input.consent_signature_text,
        p_condition: input.item_condition_snapshot,
        p_unit_price: input.unit_price_snapshot,
    });
    if (error) throw new Error(error.message);
    return data as InventoryRequest;
}

export async function fetchUserBorrowRequests(
    userId: string,
): Promise<InventoryRequest[]> {
    const { data: profile, error: profileError } = await client
        .from("profiles")
        .select("id")
        .eq("userId", userId)
        .single();
    if (profileError) throw new Error(profileError.message);

    const { data, error } = await client
        .from("inventory_requests")
        .select("*, item:inventory_items(*)")
        .eq("profile_id", profile.id)
        .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data as InventoryRequest[]) ?? [];
}

export async function fetchAllBorrowRequests(): Promise<InventoryRequest[]> {
    const { data, error } = await client.rpc("list_inventory_requests", {
        p_status: null,
    });
    if (error) throw new Error(error.message);
    return (data as InventoryRequest[]) ?? [];
}

export async function approveBorrowRequest(requestId: string): Promise<void> {
    const { error } = await client.rpc("approve_inventory_request", {
        p_request_id: requestId,
        p_reviewer_profile_id: null,
    });
    if (error) throw new Error(error.message);
}

export async function rejectBorrowRequest(
    requestId: string,
    reason: string,
): Promise<void> {
    const { error } = await client.rpc("reject_inventory_request", {
        p_request_id: requestId,
        p_reason: reason,
    });
    if (error) throw new Error(error.message);
}

export async function markItemReturned(
    requestId: string,
    returnedCondition: string,
): Promise<void> {
    const { error } = await client.rpc("mark_inventory_returned", {
        p_request_id: requestId,
        p_returned_condition: returnedCondition,
    });
    if (error) throw new Error(error.message);
}
