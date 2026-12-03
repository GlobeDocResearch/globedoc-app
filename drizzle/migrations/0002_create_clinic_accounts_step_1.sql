CREATE TABLE public.clinics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 160),
  country TEXT NOT NULL CHECK (char_length(btrim(country)) BETWEEN 1 AND 120),
  city TEXT NOT NULL CHECK (char_length(btrim(city)) BETWEEN 1 AND 120),
  clinic_type TEXT NOT NULL CHECK (clinic_type IN ('clinic', 'hospital', 'other')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_by UUID NOT NULL,
  reviewed_by UUID,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, UPDATE ON public.clinics TO authenticated;
GRANT ALL ON public.clinics TO service_role;

ALTER TABLE public.clinics ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.clinic_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'clinician', 'staff')),
  full_name TEXT NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 1 AND 160),
  email TEXT NOT NULL CHECK (char_length(btrim(email)) BETWEEN 3 AND 255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, user_id)
);

GRANT SELECT ON public.clinic_members TO authenticated;
GRANT ALL ON public.clinic_members TO service_role;

ALTER TABLE public.clinic_members ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.clinic_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  email TEXT NOT NULL CHECK (char_length(btrim(email)) BETWEEN 3 AND 255),
  role TEXT NOT NULL CHECK (role IN ('clinician', 'staff')),
  token_hash TEXT NOT NULL UNIQUE,
  invited_by UUID NOT NULL,
  invited_by_name TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked')),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days'),
  accepted_at TIMESTAMPTZ,
  accepted_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.clinic_invitations TO authenticated;
GRANT ALL ON public.clinic_invitations TO service_role;

ALTER TABLE public.clinic_invitations ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_clinics_status ON public.clinics (status);
CREATE INDEX idx_clinic_members_clinic_id ON public.clinic_members (clinic_id);
CREATE INDEX idx_clinic_members_user_id ON public.clinic_members (user_id);
CREATE INDEX idx_clinic_invitations_clinic_id ON public.clinic_invitations (clinic_id);
CREATE INDEX idx_clinic_invitations_email_lower ON public.clinic_invitations (lower(email));
CREATE UNIQUE INDEX idx_clinic_invitations_pending_unique
  ON public.clinic_invitations (clinic_id, lower(email))
  WHERE status = 'pending';

CREATE OR REPLACE FUNCTION public.is_super_admin(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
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
  SELECT EXISTS (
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
  SELECT EXISTS (
    SELECT 1
    FROM public.clinic_members cm
    WHERE cm.user_id = _user_id
      AND cm.clinic_id = _clinic_id
      AND cm.role = 'admin'
  )
$$;

REVOKE EXECUTE ON FUNCTION public.is_clinic_admin(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_clinic_admin(UUID, UUID) TO authenticated, service_role;

CREATE POLICY "Members and super-admin can view clinics"
ON public.clinics
FOR SELECT
TO authenticated
USING (
  public.is_clinic_member(auth.uid(), id)
  OR public.is_super_admin(auth.uid())
);

CREATE POLICY "Clinic admins and super-admin can update clinics"
ON public.clinics
FOR UPDATE
TO authenticated
USING (
  public.is_clinic_admin(auth.uid(), id)
  OR public.is_super_admin(auth.uid())
)
WITH CHECK (
  public.is_clinic_admin(auth.uid(), id)
  OR public.is_super_admin(auth.uid())
);

CREATE POLICY "Clinic members and super-admin can view clinic members"
ON public.clinic_members
FOR SELECT
TO authenticated
USING (
  public.is_clinic_member(auth.uid(), clinic_id)
  OR public.is_super_admin(auth.uid())
);

CREATE POLICY "Clinic members and super-admin can view clinic invitations"
ON public.clinic_invitations
FOR SELECT
TO authenticated
USING (
  public.is_clinic_member(auth.uid(), clinic_id)
  OR public.is_super_admin(auth.uid())
);

CREATE OR REPLACE FUNCTION public.enforce_clinic_update_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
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

REVOKE EXECUTE ON FUNCTION public.enforce_clinic_update_guard() FROM PUBLIC, anon;

CREATE TRIGGER update_clinics_updated_at
  BEFORE UPDATE ON public.clinics
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER enforce_clinics_update_guard
  BEFORE UPDATE ON public.clinics
  FOR EACH ROW EXECUTE FUNCTION public.enforce_clinic_update_guard();

CREATE TRIGGER update_clinic_members_updated_at
  BEFORE UPDATE ON public.clinic_members
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_clinic_invitations_updated_at
  BEFORE UPDATE ON public.clinic_invitations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();