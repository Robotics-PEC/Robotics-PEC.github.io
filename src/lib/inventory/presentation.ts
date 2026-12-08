import { format } from "date-fns";
import type { RequestStatus } from "@/types/inventory";

export const inventoryStatus: Record<RequestStatus, string> = {
    pending: "Pending",
    approved: "Approved",
    rejected: "Rejected",
    returned: "Returned",
    cancelled: "Cancelled",
};

const campusDate = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
});
const currency = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
});

export function inventoryToday(): Date {
    const [day, month, year] = campusDate
        .format(new Date())
        .split("/")
        .map(Number);
    return new Date(year, month - 1, day);
}

export function formatInventoryMoney(amount: number): string {
    return currency.format(amount);
}

export function isOverdue(returnDate: string): boolean {
    return returnDate < format(inventoryToday(), "yyyy-MM-dd");
}
