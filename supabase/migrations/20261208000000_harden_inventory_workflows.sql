-- Keep loan history when an item is removed from the catalog.
ALTER TABLE public.inventory_items ADD COLUMN archived_at timestamptz;
ALTER TABLE public.inventory_requests
    ADD COLUMN unit_price_snapshot numeric(10, 2),
    ADD COLUMN returned_condition text,
    DROP CONSTRAINT inventory_requests_item_id_fkey,
    ADD CONSTRAINT inventory_requests_item_id_fkey
        FOREIGN KEY (item_id) REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
    DROP CONSTRAINT inventory_requests_profile_id_fkey,
    ADD CONSTRAINT inventory_requests_profile_id_fkey
        FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE RESTRICT;

REVOKE ALL ON public.inventory_requests, public.inventory_items FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.inventory_requests TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.inventory_items TO authenticated;
DROP POLICY "Allow authenticated users to create request for own profile" ON public.inventory_requests;
DROP POLICY "Allow admin or panel to update requests" ON public.inventory_requests;
DROP POLICY "Allow admin or panel to delete inventory items" ON public.inventory_items;
DROP POLICY "Allow authenticated users to view inventory items" ON public.inventory_items;

CREATE POLICY "Read active catalog and items in own loan history"
    ON public.inventory_items FOR SELECT TO authenticated
    USING (archived_at IS NULL OR public.is_admin_or_panel() OR EXISTS (
        SELECT FROM public.inventory_requests r
        JOIN public.profiles p ON p.id = r.profile_id
        WHERE r.item_id = inventory_items.id AND p."userId" = auth.uid()
    ));

CREATE FUNCTION public.submit_inventory_request(
    p_item_id uuid, p_quantity int, p_expected_return_date date,
    p_liability_agreed boolean, p_signature text, p_condition text, p_unit_price numeric
) RETURNS public.inventory_requests
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    borrower uuid;
    item public.inventory_items;
    request public.inventory_requests;
    today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
    SELECT id INTO borrower FROM public.profiles WHERE "userId" = auth.uid();
    IF borrower IS NULL THEN RAISE EXCEPTION 'A member profile is required.'; END IF;

    SELECT * INTO item FROM public.inventory_items WHERE id = p_item_id FOR SHARE;
    IF NOT FOUND OR item.archived_at IS NOT NULL OR item.condition = 'Damaged/Maintenance' THEN
        RAISE EXCEPTION 'This item is unavailable.';
    END IF;

    IF p_quantity IS NULL OR p_quantity < 1 OR p_quantity > item.available_quantity
        OR p_quantity > item.max_quantity_per_request THEN
        RAISE EXCEPTION 'The quantity exceeds available stock or the request limit.';
    END IF;
    IF p_expected_return_date IS NULL OR p_expected_return_date < today
        OR p_expected_return_date > today + item.max_borrow_days THEN
        RAISE EXCEPTION 'Choose a return date within the borrowing window.';
    END IF;
    IF p_liability_agreed IS DISTINCT FROM true OR p_signature IS NULL
        OR char_length(btrim(p_signature)) NOT BETWEEN 3 AND 160 THEN
        RAISE EXCEPTION 'Accept the liability terms and enter a valid signature.';
    END IF;
    IF p_condition IS DISTINCT FROM item.condition OR p_unit_price IS DISTINCT FROM item.price_equivalent THEN
        RAISE EXCEPTION 'The item terms changed. Reopen the item and review them again.';
    END IF;

    INSERT INTO public.inventory_requests (
        item_id, profile_id, quantity, item_condition_snapshot, unit_price_snapshot,
        start_date, expected_return_date, liability_consent_agreed, consent_signature_text
    ) VALUES (
        item.id, borrower, p_quantity, item.condition, item.price_equivalent,
        today, p_expected_return_date, true, btrim(p_signature)
    ) RETURNING * INTO request;
    RETURN request;
END;
$$;

-- Derive reviewer identity from the session. Keep the original RPC signature.
CREATE OR REPLACE FUNCTION public.approve_inventory_request(p_request_id uuid, p_reviewer_profile_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    request public.inventory_requests;
    item public.inventory_items;
    reviewer uuid;
BEGIN
    IF NOT public.is_admin_or_panel() THEN RAISE EXCEPTION 'Access denied.'; END IF;
    SELECT id INTO reviewer FROM public.profiles WHERE "userId" = auth.uid();

    SELECT * INTO request FROM public.inventory_requests WHERE id = p_request_id FOR UPDATE;
    IF NOT FOUND OR request.status <> 'pending' THEN
        RAISE EXCEPTION 'Only pending requests can be approved.';
    END IF;
    SELECT * INTO item FROM public.inventory_items WHERE id = request.item_id FOR UPDATE;
    IF item.archived_at IS NOT NULL OR item.condition = 'Damaged/Maintenance'
        OR item.available_quantity < request.quantity THEN
        RAISE EXCEPTION 'Insufficient borrowable stock.';
    END IF;
    IF request.expected_return_date < (now() AT TIME ZONE 'Asia/Kolkata')::date THEN
        RAISE EXCEPTION 'The requested return date has passed.';
    END IF;
    IF request.item_condition_snapshot <> item.condition THEN
        RAISE EXCEPTION 'The condition has changed. Ask the member to submit a new request.';
    END IF;

    UPDATE public.inventory_items
    SET available_quantity = available_quantity - request.quantity, updated_at = now()
    WHERE id = item.id;

    UPDATE public.inventory_requests
    SET status = 'approved', reviewer_profile_id = reviewer, updated_at = now()
    WHERE id = request.id;

    RETURN jsonb_build_object('success', true, 'request_id', request.id,
        'remaining_available', item.available_quantity - request.quantity);
END;
$$;

CREATE FUNCTION public.reject_inventory_request(p_request_id uuid, p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF NOT public.is_admin_or_panel() THEN RAISE EXCEPTION 'Access denied.'; END IF;
    IF char_length(p_reason) > 500 THEN RAISE EXCEPTION 'Use at most 500 characters.'; END IF;
    UPDATE public.inventory_requests
    SET status = 'rejected', rejection_reason = nullif(btrim(p_reason), ''),
        reviewer_profile_id = (SELECT id FROM public.profiles WHERE "userId" = auth.uid()),
        updated_at = now()
    WHERE id = p_request_id AND status = 'pending';
    IF NOT FOUND THEN RAISE EXCEPTION 'Only pending requests can be rejected.'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_inventory_returned(p_request_id uuid, p_returned_condition text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    request public.inventory_requests;
BEGIN
    IF NOT public.is_admin_or_panel() THEN RAISE EXCEPTION 'Access denied.'; END IF;
    IF p_returned_condition IS NULL OR p_returned_condition NOT IN ('Brand New', 'Good', 'Fair', 'Damaged/Maintenance') THEN
        RAISE EXCEPTION 'Select a return condition.';
    END IF;
    SELECT * INTO request FROM public.inventory_requests WHERE id = p_request_id FOR UPDATE;
    IF NOT FOUND OR request.status <> 'approved' THEN
        RAISE EXCEPTION 'Only approved loans can be marked returned.';
    END IF;

    UPDATE public.inventory_requests
    SET status = 'returned', returned_condition = p_returned_condition,
        actual_return_date = (now() AT TIME ZONE 'Asia/Kolkata')::date, updated_at = now()
    WHERE id = request.id;

    UPDATE public.inventory_items
    SET available_quantity = available_quantity + request.quantity,
        condition = p_returned_condition, updated_at = now()
    WHERE id = request.item_id;
    RETURN jsonb_build_object('success', true, 'request_id', request.id);
END;
$$;

-- Only managers can read limited borrower details for inventory requests.
CREATE FUNCTION public.list_inventory_requests(p_status text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF NOT public.is_admin_or_panel() THEN RAISE EXCEPTION 'Access denied.'; END IF;
    RETURN coalesce((
        SELECT jsonb_agg(to_jsonb(r) || jsonb_build_object(
            'item', to_jsonb(i),
            'profile', jsonb_build_object('id', p.id, 'email', p.email, 'fullName', p."fullName",
                'sid', (SELECT a.sid FROM public.applicants a WHERE a."userId" = p."userId"
                    ORDER BY a.created_at DESC NULLS LAST, a.id LIMIT 1))
        ) ORDER BY r.created_at DESC)
        FROM public.inventory_requests r
        JOIN public.inventory_items i ON i.id = r.item_id
        JOIN public.profiles p ON p.id = r.profile_id
        WHERE p_status IS NULL OR r.status = p_status
    ), '[]'::jsonb);
END;
$$;

-- Preserve room for all checked-out units when staff adjust catalog stock.
CREATE FUNCTION public.check_inventory_stock_edit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    on_loan bigint;
BEGIN
    IF NEW.total_quantity IS DISTINCT FROM OLD.total_quantity
        OR NEW.available_quantity IS DISTINCT FROM OLD.available_quantity THEN
        SELECT coalesce(sum(quantity), 0) INTO on_loan
        FROM public.inventory_requests WHERE item_id = OLD.id AND status = 'approved';
        IF NEW.available_quantity + on_loan > NEW.total_quantity THEN
            RAISE EXCEPTION 'Total stock must cover available units and units already on loan.';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER check_inventory_stock_edit
BEFORE UPDATE OF total_quantity, available_quantity ON public.inventory_items
FOR EACH ROW EXECUTE FUNCTION public.check_inventory_stock_edit();

REVOKE EXECUTE ON FUNCTION public.check_inventory_stock_edit() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.submit_inventory_request(uuid, int, date, boolean, text, text, numeric),
    public.approve_inventory_request(uuid, uuid), public.reject_inventory_request(uuid, text),
    public.mark_inventory_returned(uuid, text), public.list_inventory_requests(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_inventory_request(uuid, int, date, boolean, text, text, numeric),
    public.approve_inventory_request(uuid, uuid), public.reject_inventory_request(uuid, text),
    public.mark_inventory_returned(uuid, text), public.list_inventory_requests(text) TO authenticated;
