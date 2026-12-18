-- Guest accounts: visitors get a Supabase anonymous user when they start the
-- questionnaire, so the plan and logs are stored under their own id with the
-- existing owner-only RLS. When a guest saves an email and password the same
-- auth.users row is updated; profiles only learned the email on INSERT, so it
-- is copied on UPDATE too. profiles.is_guest lets reports separate guests from
-- members who signed up.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_guest boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.sync_profile_from_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE public.profiles p
     SET is_guest = COALESCE(NEW.is_anonymous, false),
         email = COALESCE(NEW.email, p.email),
         name = CASE
           WHEN COALESCE(p.name, '') IN ('', 'User')
             AND COALESCE(NEW.raw_user_meta_data->>'name', '') <> ''
           THEN LEFT(NEW.raw_user_meta_data->>'name', 80)
           ELSE p.name
         END
   WHERE p.id = NEW.id;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_profile_from_auth_user() FROM PUBLIC, anon, authenticated;

-- Runs after on_auth_user_created (triggers fire in name order), so the profile exists.
DROP TRIGGER IF EXISTS on_auth_user_synced ON auth.users;
CREATE TRIGGER on_auth_user_synced
  AFTER INSERT OR UPDATE OF email, is_anonymous, raw_user_meta_data ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.sync_profile_from_auth_user();

-- Existing rows: every current account signed up with an email.
UPDATE public.profiles SET is_guest = false WHERE is_guest IS DISTINCT FROM false;
