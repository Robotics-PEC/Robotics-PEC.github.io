-- Separate interview access from operational permissions.
INSERT INTO public.roles (name, slug, description, "isSystem")
VALUES ('Developer', 'developer', 'Interview, developer controls and inventory management.', true)
ON CONFLICT (slug) DO NOTHING;

CREATE FUNCTION public.is_interview_panel_role(role_slug text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
    SELECT coalesce(role_slug ~* '^(panel(-[0-9]+|-members?)?|panelists?|recruitment-panel)$', false);
$$;

CREATE FUNCTION public.get_current_app_role()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT r.slug
    FROM public.profiles p
    JOIN public."userRoles" ur ON ur."userId" = p.id
    JOIN public.roles r ON r.id = ur."roleId"
    WHERE p."userId" = auth.uid();
$$;

CREATE FUNCTION public.is_admin_or_developer()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT coalesce(public.get_current_app_role() IN ('admin', 'developer'), false);
$$;

CREATE FUNCTION public.is_non_admin_staff()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT coalesce(r.slug = 'developer', false) OR public.is_interview_panel_role(r.slug)
    FROM (SELECT public.get_current_app_role() AS slug) r;
$$;

REVOKE EXECUTE ON FUNCTION public.is_interview_panel_role(text), public.get_current_app_role(),
    public.is_admin_or_developer(), public.is_non_admin_staff() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_interview_panel_role(text), public.get_current_app_role(),
    public.is_admin_or_developer(), public.is_non_admin_staff() TO authenticated;

-- The panelists table describes rooms, not account membership. Switch the
-- existing role assignment using profiles.id, and keep the auth user intact.
DO $$
DECLARE
    target_name text;
    profile_ids uuid[];
    developer_id uuid := (SELECT id FROM public.roles WHERE slug = 'developer');
BEGIN
    FOREACH target_name IN ARRAY ARRAY[
        'kartavya bang', 'manav kohli', 'dhairya sood', 'shreyas vij', 'sanchit kumar'
    ] LOOP
        SELECT array_agg(p.id) INTO profile_ids
        FROM public.profiles p
        JOIN auth.users a ON a.id = p."userId"
        WHERE lower(a.email) LIKE '%@pec.edu.in'
          AND (
              lower(regexp_replace(btrim(p."fullName"), '\s+', ' ', 'g')) = target_name
              OR lower(regexp_replace(btrim(a.raw_user_meta_data->>'full_name'), '\s+', ' ', 'g')) = target_name
              OR (target_name = 'manav kohli' AND lower(a.email) = 'manavkohli.bt24ele@pec.edu.in')
          );

        IF coalesce(cardinality(profile_ids), 0) <> 1 THEN
            RAISE WARNING 'Developer assignment skipped for %: expected exactly one matching PEC account', target_name;
            CONTINUE;
        END IF;

        UPDATE public."userRoles" ur
        SET "roleId" = developer_id
        FROM public.roles assigned_role
        WHERE ur."userId" = profile_ids[1]
          AND assigned_role.id = ur."roleId"
          AND public.is_interview_panel_role(assigned_role.slug);

        IF NOT FOUND AND NOT EXISTS (
            SELECT FROM public."userRoles"
            WHERE "userId" = profile_ids[1] AND "roleId" = developer_id
        ) THEN
            RAISE WARNING 'Developer assignment skipped for %: account does not hold a panel role', target_name;
        END IF;
    END LOOP;
END;
$$;

-- Keep public flag reads and existing administrator policies.
DROP POLICY "Allow admin and panel write" ON public."featureFlags";
CREATE POLICY "Allow admins and developers to manage flags" ON public."featureFlags"
    TO authenticated
    USING (public.is_admin_or_developer())
    WITH CHECK (public.is_admin_or_developer());

-- The older CMS policies grant writes to any authenticated account. Preserve
-- their existing behavior for other roles while denying these two staff roles.
DO $$
DECLARE
    cms_table text;
    operation text;
BEGIN
    FOREACH cms_table IN ARRAY ARRAY['activities', 'blogs', 'events', 'hero', 'projects', 'resources', 'team']
    LOOP
        FOREACH operation IN ARRAY ARRAY['INSERT', 'UPDATE', 'DELETE'] LOOP
            -- Blog submission is an existing member-facing feature.
            CONTINUE WHEN cms_table = 'blogs' AND operation = 'INSERT';

            EXECUTE format(
                'CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR %s TO authenticated %s',
                'Preserve CMS boundary for staff ' || lower(operation), cms_table, operation,
                CASE operation
                    WHEN 'INSERT' THEN 'WITH CHECK (NOT public.is_non_admin_staff())'
                    WHEN 'DELETE' THEN 'USING (NOT public.is_non_admin_staff())'
                    ELSE 'USING (NOT public.is_non_admin_staff()) WITH CHECK (NOT public.is_non_admin_staff())'
                END
            );
        END LOOP;
    END LOOP;
END;
$$;

CREATE FUNCTION public.publish_applicant_statuses(p_accepted uuid[], p_rejected uuid[])
RETURNS int LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    updated_count int;
BEGIN
    IF NOT public.is_admin_or_developer() THEN RAISE EXCEPTION 'Access denied.'; END IF;
    IF p_accepted && p_rejected THEN RAISE EXCEPTION 'An applicant cannot have two results.'; END IF;

    UPDATE public.applicants
    SET status = CASE WHEN id = ANY(p_accepted) THEN 'ACCEPTED' ELSE 'REJECTED' END
    WHERE id = ANY(p_accepted) OR id = ANY(p_rejected);
    GET DIAGNOSTICS updated_count = ROW_COUNT;
    RETURN updated_count;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.publish_applicant_statuses(uuid[], uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_applicant_statuses(uuid[], uuid[]) TO authenticated;

DROP POLICY "Read active catalog and items in own loan history" ON public.inventory_items;
DROP POLICY "Allow admin or panel to insert inventory items" ON public.inventory_items;
DROP POLICY "Allow admin or panel to update inventory items" ON public.inventory_items;
DROP POLICY "Allow users to view own requests or admin/panel to view all" ON public.inventory_requests;

CREATE POLICY "Read inventory catalog and past loans" ON public.inventory_items
    FOR SELECT TO authenticated USING (
        NOT public.is_interview_panel_role(public.get_current_app_role())
        AND (archived_at IS NULL OR public.is_admin_or_developer() OR EXISTS (
            SELECT FROM public.inventory_requests r
            JOIN public.profiles p ON p.id = r.profile_id
            WHERE r.item_id = inventory_items.id AND p."userId" = auth.uid()
        ))
    );

CREATE POLICY "Admins and developers can add inventory items" ON public.inventory_items
    FOR INSERT TO authenticated WITH CHECK (public.is_admin_or_developer());
CREATE POLICY "Admins and developers can edit inventory items" ON public.inventory_items
    FOR UPDATE TO authenticated USING (public.is_admin_or_developer())
    WITH CHECK (public.is_admin_or_developer());
CREATE POLICY "Read own loans or manage all loans" ON public.inventory_requests
    FOR SELECT TO authenticated USING (
        public.is_admin_or_developer() OR (
            NOT public.is_interview_panel_role(public.get_current_app_role())
            AND profile_id IN (SELECT p.id FROM public.profiles p WHERE p."userId" = auth.uid())
        )
    );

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
    IF public.is_interview_panel_role(public.get_current_app_role()) THEN
        RAISE EXCEPTION 'Access denied.';
    END IF;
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

CREATE OR REPLACE FUNCTION public.approve_inventory_request(p_request_id uuid, p_reviewer_profile_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    request public.inventory_requests;
    item public.inventory_items;
    reviewer uuid;
BEGIN
    IF NOT public.is_admin_or_developer() THEN RAISE EXCEPTION 'Access denied.'; END IF;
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

CREATE OR REPLACE FUNCTION public.reject_inventory_request(p_request_id uuid, p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF NOT public.is_admin_or_developer() THEN RAISE EXCEPTION 'Access denied.'; END IF;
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
    IF NOT public.is_admin_or_developer() THEN RAISE EXCEPTION 'Access denied.'; END IF;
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

CREATE OR REPLACE FUNCTION public.list_inventory_requests(p_status text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF NOT public.is_admin_or_developer() THEN RAISE EXCEPTION 'Access denied.'; END IF;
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
