
-- =========================================================
-- BEMVIVER
-- MIGRACAO 001 - ESTRUTURA INICIAL DO BANCO DE DADOS
-- PostgreSQL / Supabase
-- =========================================================

-- 1. PERFIS DE USUARIOS
-- Os dados de autenticacao ficam no Supabase Auth.
-- Esta tabela guarda somente dados complementares.

CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'client'
        CHECK (role IN ('client', 'professional')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. PERFIS PROFISSIONAIS

CREATE TABLE IF NOT EXISTS public.professional_profiles (
    id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,

    business_name TEXT NOT NULL,
    bio TEXT NOT NULL,
    category TEXT NOT NULL,
    city TEXT NOT NULL,
    state CHAR(2) NOT NULL,

    service_mode TEXT NOT NULL
        CHECK (service_mode IN ('domicile', 'clinic', 'both')),

    whatsapp TEXT,

    status TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'published', 'suspended')),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. SERVICOS OFERECIDOS PELOS PROFISSIONAIS

CREATE TABLE IF NOT EXISTS public.professional_services (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    professional_id UUID NOT NULL
        REFERENCES public.professional_profiles(id) ON DELETE CASCADE,

    name TEXT NOT NULL,
    description TEXT,
    price NUMERIC(10,2) NOT NULL CHECK (price >= 0),
    duration_minutes INTEGER CHECK (duration_minutes > 0),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. FORMACAO E QUALIFICACOES PROFISSIONAIS

CREATE TABLE IF NOT EXISTS public.professional_educations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    professional_id UUID NOT NULL
        REFERENCES public.professional_profiles(id) ON DELETE CASCADE,

    course_title TEXT NOT NULL,
    institution TEXT,
    workload TEXT,
    description TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. FOTOS DO PERFIL PROFISSIONAL
-- Os arquivos das imagens serão armazenados no Supabase Storage.
-- Esta tabela guarda somente os metadados e caminhos dos arquivos.

CREATE TABLE IF NOT EXISTS public.professional_photos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    professional_id UUID NOT NULL
        REFERENCES public.professional_profiles(id) ON DELETE CASCADE,

    storage_path TEXT NOT NULL,
    alt_text TEXT,
    is_cover BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order INTEGER NOT NULL DEFAULT 0,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (professional_id, storage_path)
);

-- 6. INDICES PARA MELHORAR AS CONSULTAS

CREATE INDEX IF NOT EXISTS idx_professionals_location
ON public.professional_profiles (state, city);

CREATE INDEX IF NOT EXISTS idx_professionals_category
ON public.professional_profiles (category);

CREATE INDEX IF NOT EXISTS idx_professionals_status
ON public.professional_profiles (status);

CREATE INDEX IF NOT EXISTS idx_services_professional
ON public.professional_services (professional_id);

CREATE INDEX IF NOT EXISTS idx_educations_professional
ON public.professional_educations (professional_id);

CREATE INDEX IF NOT EXISTS idx_photos_professional
ON public.professional_photos (professional_id);

-- 7. ATUALIZACAO AUTOMATICA DE updated_at

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_updated_at
ON public.profiles;

CREATE TRIGGER profiles_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS professional_profiles_updated_at
ON public.professional_profiles;

CREATE TRIGGER professional_profiles_updated_at
BEFORE UPDATE ON public.professional_profiles
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS professional_services_updated_at
ON public.professional_services;

CREATE TRIGGER professional_services_updated_at
BEFORE UPDATE ON public.professional_services
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

-- 8. IMPEDIR ALTERACAO DO TIPO DE CONTA PELO PROPRIO USUARIO

CREATE OR REPLACE FUNCTION public.prevent_profile_role_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
        RAISE EXCEPTION 'O tipo de conta nao pode ser alterado diretamente.';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profile_role
ON public.profiles;

CREATE TRIGGER protect_profile_role
BEFORE UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.prevent_profile_role_change();

-- 9. CRIAR PERFIL AUTOMATICAMENTE QUANDO UMA CONTA FOR CADASTRADA

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    selected_role TEXT;
BEGIN
    selected_role := COALESCE(
        NEW.raw_user_meta_data ->> 'role',
        'client'
    );

    IF selected_role NOT IN ('client', 'professional') THEN
        selected_role := 'client';
    END IF;

    INSERT INTO public.profiles (
        id,
        display_name,
        role
    )
    VALUES (
        NEW.id,
        COALESCE(
            NEW.raw_user_meta_data ->> 'full_name',
            NEW.raw_user_meta_data ->> 'name',
            ''
        ),
        selected_role
    );

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created
ON auth.users;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user();

-- 10. ATIVAR ROW LEVEL SECURITY (RLS)

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.professional_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.professional_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.professional_educations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.professional_photos ENABLE ROW LEVEL SECURITY;

-- 11. POLITICAS DE SEGURANCA: PERFIS

DROP POLICY IF EXISTS "Users can view own profile"
ON public.profiles;

CREATE POLICY "Users can view own profile"
ON public.profiles
FOR SELECT
TO authenticated
USING (auth.uid() = id);

DROP POLICY IF EXISTS "Public can view published professional names"
ON public.profiles;

CREATE POLICY "Public can view published professional names"
ON public.profiles
FOR SELECT
TO anon, authenticated
USING (
    role = 'professional'
    AND EXISTS (
        SELECT 1
        FROM public.professional_profiles pp
        WHERE pp.id = profiles.id
        AND pp.status = 'published'
    )
);

DROP POLICY IF EXISTS "Users can update own profile"
ON public.profiles;

CREATE POLICY "Users can update own profile"
ON public.profiles
FOR UPDATE
TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

-- 12. POLITICAS DE SEGURANCA: PERFIS PROFISSIONAIS

DROP POLICY IF EXISTS "Public can view published professionals"
ON public.professional_profiles;

CREATE POLICY "Public can view published professionals"
ON public.professional_profiles
FOR SELECT
TO anon, authenticated
USING (status = 'published');

DROP POLICY IF EXISTS "Professionals can view own profile"
ON public.professional_profiles;

CREATE POLICY "Professionals can view own profile"
ON public.professional_profiles
FOR SELECT
TO authenticated
USING (auth.uid() = id);

DROP POLICY IF EXISTS "Professionals can create own profile"
ON public.professional_profiles;

CREATE POLICY "Professionals can create own profile"
ON public.professional_profiles
FOR INSERT
TO authenticated
WITH CHECK (
    auth.uid() = id
    AND EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
        AND p.role = 'professional'
    )
);

DROP POLICY IF EXISTS "Professionals can update own profile"
ON public.professional_profiles;

CREATE POLICY "Professionals can update own profile"
ON public.professional_profiles
FOR UPDATE
TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

-- 13. POLITICAS DE SERVICOS

DROP POLICY IF EXISTS "Public can view published services"
ON public.professional_services;

CREATE POLICY "Public can view published services"
ON public.professional_services
FOR SELECT
TO anon, authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.professional_profiles pp
        WHERE pp.id = professional_services.professional_id
        AND pp.status = 'published'
    )
);

DROP POLICY IF EXISTS "Professionals can manage own services"
ON public.professional_services;

CREATE POLICY "Professionals can manage own services"
ON public.professional_services
FOR ALL
TO authenticated
USING (
    auth.uid() = professional_id
)
WITH CHECK (
    auth.uid() = professional_id
    AND EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
        AND p.role = 'professional'
    )
);

-- 14. POLITICAS DE FORMACAO

DROP POLICY IF EXISTS "Public can view published education"
ON public.professional_educations;

CREATE POLICY "Public can view published education"
ON public.professional_educations
FOR SELECT
TO anon, authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.professional_profiles pp
        WHERE pp.id = professional_educations.professional_id
        AND pp.status = 'published'
    )
);

DROP POLICY IF EXISTS "Professionals can manage own education"
ON public.professional_educations;

CREATE POLICY "Professionals can manage own education"
ON public.professional_educations
FOR ALL
TO authenticated
USING (auth.uid() = professional_id)
WITH CHECK (
    auth.uid() = professional_id
    AND EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
        AND p.role = 'professional'
    )
);

-- 15. POLITICAS DE FOTOS

DROP POLICY IF EXISTS "Public can view published photos"
ON public.professional_photos;

CREATE POLICY "Public can view published photos"
ON public.professional_photos
FOR SELECT
TO anon, authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.professional_profiles pp
        WHERE pp.id = professional_photos.professional_id
        AND pp.status = 'published'
    )
);

DROP POLICY IF EXISTS "Professionals can manage own photos"
ON public.professional_photos;

CREATE POLICY "Professionals can manage own photos"
ON public.professional_photos
FOR ALL
TO authenticated
USING (auth.uid() = professional_id)
WITH CHECK (
    auth.uid() = professional_id
    AND EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
        AND p.role = 'professional'
    )
);

-- =========================================================
-- FIM DA MIGRACAO 001
-- =========================================================
