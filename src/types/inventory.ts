export const ITEM_CONDITIONS = [
    "Brand New",
    "Good",
    "Fair",
    "Damaged/Maintenance",
] as const;
export type ItemCondition = (typeof ITEM_CONDITIONS)[number];

export type RequestStatus =
    "pending" | "approved" | "rejected" | "returned" | "cancelled";

export interface InventoryItem {
    id: string;
    name: string;
    description: string | null;
    category: string;
    total_quantity: number;
    available_quantity: number;
    condition: ItemCondition;
    price_equivalent: number;
    handling_instructions: string | null;
    max_borrow_days: number;
    max_quantity_per_request: number;
    image_url: string | null;
    archived_at?: string | null;
    created_at: string;
    updated_at: string;
}

export type InventoryItemInput = Omit<
    InventoryItem,
    "id" | "created_at" | "updated_at" | "archived_at"
>;

export interface InventoryRequest {
    id: string;
    item_id: string;
    profile_id: string;
    quantity: number;
    item_condition_snapshot: string;
    unit_price_snapshot: number | null;
    returned_condition: ItemCondition | null;
    start_date: string;
    expected_return_date: string;
    actual_return_date: string | null;
    status: RequestStatus;
    liability_consent_agreed: boolean;
    consent_signature_text: string;
    rejection_reason: string | null;
    reviewer_profile_id: string | null;
    created_at: string;
    updated_at: string;
    // Joined fields
    item?: InventoryItem;
    profile?: {
        id: string;
        email: string | null;
        fullName: string | null;
        sid: string | null;
    };
}

export interface BorrowRequestInput {
    item_id: string;
    quantity: number;
    item_condition_snapshot: string;
    unit_price_snapshot: number;
    expected_return_date: string;
    liability_consent_agreed: boolean;
    consent_signature_text: string;
}
