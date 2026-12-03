CREATE OR REPLACE FUNCTION public.is_super_admin(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT (coalesce(auth.role(), '') = 'service_role' OR _user_id = auth.uid())
    AND EXISTS (
      SELECT 1
      FROM auth.users u
      WHERE u.id = _user_id
        AND lower(u.email) = 'niklas@globedoc.com'
        AND u.email_confirmed_at IS NOT NULL
    )
$$;

REVOKE EXECUTE ON FUNCTION public.is_super_admin(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_super_admin(UUID) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_clinic_member(_user_id UUID, _clinic_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (coalesce(auth.role(), '') = 'service_role' OR _user_id = auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.clinic_members cm
      WHERE cm.user_id = _user_id
        AND cm.clinic_id = _clinic_id
    )
$$;

REVOKE EXECUTE ON FUNCTION public.is_clinic_member(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_clinic_member(UUID, UUID) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_clinic_admin(_user_id UUID, _clinic_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (coalesce(auth.role(), '') = 'service_role' OR _user_id = auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.clinic_members cm
      WHERE cm.user_id = _user_id
        AND cm.clinic_id = _clinic_id
        AND cm.role = 'admin'
    )
$$;

REVOKE EXECUTE ON FUNCTION public.is_clinic_admin(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_clinic_admin(UUID, UUID) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.enforce_clinic_update_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF coalesce(auth.role(), '') = 'service_role' OR public.is_super_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  IF OLD.status <> 'approved' THEN
    RAISE EXCEPTION 'Only approved clinics can be updated by clinic administrators';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
     OR NEW.created_by IS DISTINCT FROM OLD.created_by
     OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
     OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at THEN
    RAISE EXCEPTION 'Only the super-admin can change clinic approval status';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.enforce_clinic_update_guard() FROM PUBLIC, anon, authenticated;