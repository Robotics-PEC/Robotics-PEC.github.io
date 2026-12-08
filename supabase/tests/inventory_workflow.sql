-- Run with psql -v ON_ERROR_STOP=1 against a local database after applying migrations.
BEGIN;

INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
    ('982e174b-c2fb-455a-b1e1-307c7de45401', 'inventory-member-test@pec.edu.in', '{"full_name":"Test Member"}'),
    ('982e174b-c2fb-455a-b1e1-307c7de45402', 'inventory-dev-test@pec.edu.in', '{"full_name":"Test Developer"}');

INSERT INTO public."userRoles" ("userId", "roleId")
SELECT p.id, r.id
FROM public.profiles p CROSS JOIN public.roles r
WHERE p."userId" = '982e174b-c2fb-455a-b1e1-307c7de45402' AND r.slug = 'developer'
ON CONFLICT ("userId") DO UPDATE SET "roleId" = EXCLUDED."roleId";

INSERT INTO public.inventory_items (id, name, total_quantity, available_quantity, price_equivalent, max_quantity_per_request)
VALUES ('982e174b-c2fb-455a-b1e1-307c7de45404', 'Test meter', 5, 5, 250, 4);

DO $$
BEGIN
    IF has_table_privilege('anon', 'public.inventory_items', 'SELECT')
        OR has_table_privilege('authenticated', 'public.inventory_requests', 'INSERT')
        OR has_table_privilege('authenticated', 'public.inventory_requests', 'UPDATE') THEN
        RAISE EXCEPTION 'Inventory table grants exceed intended permissions';
    END IF;
END;
$$;

SET LOCAL ROLE authenticated;
DO $$
DECLARE
    item_id constant uuid := '982e174b-c2fb-455a-b1e1-307c7de45404';
    today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
    first_request public.inventory_requests;
    second_request public.inventory_requests;
BEGIN
    PERFORM set_config('request.jwt.claim.sub', '982e174b-c2fb-455a-b1e1-307c7de45401', true);
    first_request := public.submit_inventory_request(item_id, 2, today + 1, true, 'Test Member', 'Good', 250);
    second_request := public.submit_inventory_request(item_id, 4, today + 1, true, 'Test Member', 'Good', 250);
    IF first_request.status <> 'pending' OR first_request.item_condition_snapshot <> 'Good'
        OR first_request.unit_price_snapshot IS DISTINCT FROM 250::numeric THEN
        RAISE EXCEPTION 'Borrow request did not capture the accepted terms';
    END IF;

    BEGIN
        PERFORM public.submit_inventory_request(item_id, 2, today + 8, true, 'Test Member', 'Good', 250);
        RAISE EXCEPTION 'Expected the return date limit to be enforced';
    EXCEPTION WHEN raise_exception THEN
        IF SQLERRM <> 'Choose a return date within the borrowing window.' THEN RAISE; END IF;
    END;
    BEGIN
        PERFORM public.list_inventory_requests(NULL);
        RAISE EXCEPTION 'Expected staff-only queue';
    EXCEPTION WHEN raise_exception THEN
        IF SQLERRM <> 'Access denied.' THEN RAISE; END IF;
    END;

    PERFORM set_config('request.jwt.claim.sub', '982e174b-c2fb-455a-b1e1-307c7de45402', true);
    PERFORM public.approve_inventory_request(first_request.id, NULL);
    IF (SELECT available_quantity FROM public.inventory_items WHERE id = item_id) IS DISTINCT FROM 3 THEN
        RAISE EXCEPTION 'Approval did not reserve stock';
    END IF;
    BEGIN
        PERFORM public.approve_inventory_request(second_request.id, NULL);
        RAISE EXCEPTION 'Expected approval to fail for depleted stock';
    EXCEPTION WHEN raise_exception THEN
        IF SQLERRM <> 'Insufficient borrowable stock.' THEN RAISE; END IF;
    END;

    PERFORM public.reject_inventory_request(second_request.id, 'Insufficient stock');
    IF (SELECT available_quantity FROM public.inventory_items WHERE id = item_id) IS DISTINCT FROM 3 THEN
        RAISE EXCEPTION 'Rejection changed stock';
    END IF;

    UPDATE public.inventory_items SET archived_at = now() WHERE id = item_id;
    PERFORM public.mark_inventory_returned(first_request.id, 'Fair');
    IF (SELECT available_quantity FROM public.inventory_items WHERE id = item_id) IS DISTINCT FROM 5 THEN
        RAISE EXCEPTION 'Return did not restore stock';
    END IF;
    IF (SELECT returned_condition FROM public.inventory_requests WHERE id = first_request.id) IS DISTINCT FROM 'Fair' THEN
        RAISE EXCEPTION 'Return did not record the inspection';
    END IF;

    PERFORM set_config('request.jwt.claim.sub', '982e174b-c2fb-455a-b1e1-307c7de45401', true);
    IF NOT EXISTS (SELECT FROM public.inventory_items WHERE id = item_id)
        OR NOT EXISTS (SELECT FROM public.inventory_requests WHERE id = first_request.id AND status = 'returned') THEN
        RAISE EXCEPTION 'Archiving hid the borrower history';
    END IF;
END;
$$;

ROLLBACK;
