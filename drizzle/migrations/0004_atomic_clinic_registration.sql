CREATE OR REPLACE FUNCTION public.create_clinic_registration(_user_id uuid, _email text, _registration jsonb)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _clinic_id uuid := (_registration->>'registrationId')::uuid;
  _owner uuid;
BEGIN
  IF _user_id IS NULL OR _email IS NULL OR _clinic_id IS NULL THEN
    RAISE EXCEPTION 'A valid account and registration are required';
  END IF;
  INSERT INTO public.clinics (id, name, country, city, clinic_type, status, created_by)
  VALUES (_clinic_id, btrim(_registration->>'clinicName'), btrim(_registration->>'country'), btrim(_registration->>'city'), _registration->>'clinicType', 'pending', _user_id)
  ON CONFLICT (id) DO NOTHING;
  SELECT created_by INTO _owner FROM public.clinics WHERE id = _clinic_id;
  IF _owner IS DISTINCT FROM _user_id THEN
    RAISE EXCEPTION 'This registration belongs to another account';
  END IF;
  INSERT INTO public.clinic_members (clinic_id, user_id, role, full_name, email)
  VALUES (_clinic_id, _user_id, 'admin', btrim(_registration->>'adminName'), lower(btrim(_email)))
  ON CONFLICT (clinic_id, user_id) DO NOTHING;
  RETURN _clinic_id;
END;
$$;
REVOKE ALL ON FUNCTION public.create_clinic_registration(uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_clinic_registration(uuid, text, jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.register_my_clinic(_registration jsonb)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _user_id uuid := auth.uid();
  _email text;
BEGIN
  IF _user_id IS NULL THEN RAISE EXCEPTION 'Sign in to register your clinic'; END IF;
  SELECT email INTO _email FROM auth.users WHERE id = _user_id AND email_confirmed_at IS NOT NULL;
  IF _email IS NULL THEN RAISE EXCEPTION 'Confirm your email before registering a clinic'; END IF;
  RETURN public.create_clinic_registration(_user_id, _email, _registration);
END;
$$;
REVOKE ALL ON FUNCTION public.register_my_clinic(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_my_clinic(jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.complete_clinic_signup()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF jsonb_typeof(NEW.raw_user_meta_data->'clinic_registration') = 'object' THEN
    PERFORM public.create_clinic_registration(NEW.id, NEW.email, NEW.raw_user_meta_data->'clinic_registration');
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.complete_clinic_signup() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER complete_clinic_signup_on_account_creation
AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.complete_clinic_signup();
CREATE TRIGGER complete_clinic_signup_on_email_confirmation
AFTER UPDATE OF email_confirmed_at ON auth.users FOR EACH ROW
WHEN (OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL)
EXECUTE FUNCTION public.complete_clinic_signup();