-- Borrowing is a student feature. Management still requires Admin or Developer.
ALTER POLICY "Read inventory catalog and past loans" ON public.inventory_items
    USING (archived_at IS NULL OR public.is_admin_or_developer() OR EXISTS (
        SELECT FROM public.inventory_requests r
        JOIN public.profiles p ON p.id = r.profile_id
        WHERE r.item_id = inventory_items.id AND p."userId" = auth.uid()
    ));

ALTER POLICY "Read own loans or manage all loans" ON public.inventory_requests
    USING (public.is_admin_or_developer() OR profile_id IN (
        SELECT p.id FROM public.profiles p WHERE p."userId" = auth.uid()
    ));

CREATE OR REPLACE FUNCTION public.submit_inventory_request(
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
