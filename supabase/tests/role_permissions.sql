-- Run against a local database after the developer-role migration. Fixtures roll back.
BEGIN;
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
    ('b052083b-fb13-46c9-81b8-a5bb03284401', 'role-panel-test@pec.edu.in', '{"full_name":"Test Panelist"}'),
    ('b052083b-fb13-46c9-81b8-a5bb03284402', 'role-dev-test@pec.edu.in', '{"full_name":"Test Developer"}'),
    ('b052083b-fb13-46c9-81b8-a5bb03284403', 'role-admin-test@pec.edu.in', '{"full_name":"Test Admin"}');

INSERT INTO public.roles (name, slug) VALUES ('Test Panel', 'panel-99999'), ('Admin', 'admin')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public."userRoles" ("userId", "roleId")
SELECT p.id, r.id FROM public.profiles p
JOIN (VALUES
    ('b052083b-fb13-46c9-81b8-a5bb03284401'::uuid, 'panel-99999'),
    ('b052083b-fb13-46c9-81b8-a5bb03284402'::uuid, 'developer'),
    ('b052083b-fb13-46c9-81b8-a5bb03284403'::uuid, 'admin')
) AS fixture(auth_id, slug) ON fixture.auth_id = p."userId"
JOIN public.roles r ON r.slug = fixture.slug
ON CONFLICT ("userId") DO UPDATE SET "roleId" = EXCLUDED."roleId";

INSERT INTO public.inventory_items (id, name, total_quantity, available_quantity, price_equivalent)
VALUES ('b052083b-fb13-46c9-81b8-a5bb03284404', 'Role test item', 2, 2, 100);
INSERT INTO public."featureFlags" (id, name, "isEnabled")
VALUES ('b052083b-fb13-46c9-81b8-a5bb03284405', 'role-test-flag', false);
INSERT INTO public.applicants (id, name, sid)
VALUES ('b052083b-fb13-46c9-81b8-a5bb03284406', 'Role test applicant', '00099901');

SET LOCAL ROLE authenticated;
DO $$
DECLARE
    flag_id constant uuid := 'b052083b-fb13-46c9-81b8-a5bb03284405';
    item_id constant uuid := 'b052083b-fb13-46c9-81b8-a5bb03284404';
    applicant_id constant uuid := 'b052083b-fb13-46c9-81b8-a5bb03284406';
    today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
    dev_request public.inventory_requests;
    admin_request public.inventory_requests;
BEGIN
    PERFORM set_config('request.jwt.claim.sub', 'b052083b-fb13-46c9-81b8-a5bb03284401', true);
    IF public.is_admin_or_developer() OR NOT public.is_interview_panel_role(public.get_current_app_role()) THEN
        RAISE EXCEPTION 'Panel permissions mismatch';
    END IF;
    IF NOT EXISTS (SELECT FROM public.inventory_items WHERE id = item_id) THEN
        RAISE EXCEPTION 'Panel role cannot see the student inventory';
    END IF;
    dev_request := public.submit_inventory_request(item_id, 1, today + 1, true, 'Test Panelist', 'Good', 100);
    admin_request := public.submit_inventory_request(item_id, 1, today + 1, true, 'Test Panelist', 'Good', 100);
    IF NOT EXISTS (SELECT FROM public.inventory_requests WHERE id = dev_request.id AND status = 'pending') THEN
        RAISE EXCEPTION 'Panel role cannot submit and view a student loan request';
    END IF;
    BEGIN
        PERFORM public.approve_inventory_request(dev_request.id, NULL);
        RAISE EXCEPTION 'Panel role can approve a loan';
    EXCEPTION WHEN raise_exception THEN
        IF SQLERRM <> 'Access denied.' THEN RAISE; END IF;
    END;
    UPDATE public."featureFlags" SET "isEnabled" = true WHERE id = flag_id;
    IF FOUND THEN RAISE EXCEPTION 'Panel role can change feature flags'; END IF;
    UPDATE public.applicants SET remarks = 'Reviewed' WHERE id = applicant_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Panel cannot review applicants'; END IF;
    BEGIN
        PERFORM public.list_inventory_requests(NULL);
        RAISE EXCEPTION 'Panel role can read the inventory queue';
    EXCEPTION WHEN raise_exception THEN
        IF SQLERRM <> 'Access denied.' THEN RAISE; END IF;
    END;
    BEGIN
        PERFORM public.publish_applicant_statuses(ARRAY[]::uuid[], ARRAY[]::uuid[]);
        RAISE EXCEPTION 'Panel role can bulk publish results';
    EXCEPTION WHEN raise_exception THEN
        IF SQLERRM <> 'Access denied.' THEN RAISE; END IF;
    END;

    PERFORM set_config('request.jwt.claim.sub', 'b052083b-fb13-46c9-81b8-a5bb03284402', true);
    IF public.get_current_app_role() <> 'developer' OR NOT public.is_admin_or_developer()
        OR public."hasRole"(auth.uid(), 'admin') THEN
        RAISE EXCEPTION 'Developer role mismatch';
    END IF;
    UPDATE public.inventory_items SET name = 'Developer edit' WHERE id = item_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Developer cannot manage inventory'; END IF;
    PERFORM public.approve_inventory_request(dev_request.id, NULL);
    IF (SELECT status FROM public.inventory_requests WHERE id = dev_request.id) IS DISTINCT FROM 'approved' THEN
        RAISE EXCEPTION 'Developer cannot approve a loan';
    END IF;
    UPDATE public."featureFlags" SET "isEnabled" = true WHERE id = flag_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Developer cannot modify feature flags'; END IF;
    IF public.publish_applicant_statuses(ARRAY[applicant_id], ARRAY[]::uuid[]) <> 1 THEN
        RAISE EXCEPTION 'Developer could not publish a result';
    END IF;
    IF (SELECT status FROM public.applicants WHERE id = applicant_id) IS DISTINCT FROM 'ACCEPTED' THEN
        RAISE EXCEPTION 'Published result was not saved';
    END IF;
    BEGIN
        INSERT INTO public.projects (id) VALUES (gen_random_uuid());
        RAISE EXCEPTION 'Developer can write to the CMS';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;

    PERFORM set_config('request.jwt.claim.sub', 'b052083b-fb13-46c9-81b8-a5bb03284403', true);
    IF NOT public.is_admin_or_developer() OR public.is_non_admin_staff() THEN
        RAISE EXCEPTION 'Existing admin access changed';
    END IF;
    UPDATE public.inventory_items SET name = 'Admin edit' WHERE id = item_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Admin cannot manage inventory'; END IF;
    PERFORM public.approve_inventory_request(admin_request.id, NULL);
    IF (SELECT status FROM public.inventory_requests WHERE id = admin_request.id) IS DISTINCT FROM 'approved' THEN
        RAISE EXCEPTION 'Admin cannot approve a loan';
    END IF;
END;
$$;
ROLLBACK;
