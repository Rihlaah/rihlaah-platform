-- ============================================
-- Fase C - Herstel RLS Policies met Array Support
-- ============================================
-- Dit script maakt alle policies opnieuw aan, aangepast voor array support
-- Voer dit uit NADAT de database migratie is uitgevoerd

-- ⚠️ BELANGRIJK: Alle role checks zijn aangepast van:
--   users.role = 'admin'  →  users.role && ARRAY['admin']::text[]
--   users.role = 'organisator'  →  users.role && ARRAY['organisator']::text[]

-- ============================================
-- ACTIVITEITEN Policies
-- ============================================

-- Admin users can view all activities
CREATE POLICY "Admin users can view all activities" ON public.activiteiten
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

-- Admin users can insert activities for any trip
CREATE POLICY "Admin users can insert activities for any trip" ON public.activiteiten
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

-- Admin users can update activities for any trip
CREATE POLICY "Admin users can update activities for any trip" ON public.activiteiten
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

-- Admin users can delete activities for any trip
CREATE POLICY "Admin users can delete activities for any trip" ON public.activiteiten
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

-- Admins can manage all activities
CREATE POLICY "Admins can manage all activities" ON public.activiteiten
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
    AND users.status = 'active'
  )
);

-- Organisators can view activities for their trips
CREATE POLICY "Organisators can view activities for their trips" ON public.activiteiten
FOR SELECT
USING (
  reis_id IN (
    SELECT trips.id FROM trips
    WHERE trips.organisatie_id IN (
      SELECT users.organisatie_id FROM users
      WHERE users.auth_user_id = auth.uid() 
      AND users.role && ARRAY['organisator']::text[]
    )
  )
);

-- Organisators can insert activities for their trips
CREATE POLICY "Organisators can insert activities for their trips" ON public.activiteiten
FOR INSERT
WITH CHECK (
  reis_id IN (
    SELECT trips.id FROM trips
    WHERE trips.organisatie_id IN (
      SELECT users.organisatie_id FROM users
      WHERE users.auth_user_id = auth.uid() 
      AND users.role && ARRAY['organisator']::text[]
    )
  )
);

-- Organisators can update activities for their trips
CREATE POLICY "Organisators can update activities for their trips" ON public.activiteiten
FOR UPDATE
USING (
  reis_id IN (
    SELECT trips.id FROM trips
    WHERE trips.organisatie_id IN (
      SELECT users.organisatie_id FROM users
      WHERE users.auth_user_id = auth.uid() 
      AND users.role && ARRAY['organisator']::text[]
    )
  )
);

-- Organisators can delete activities for their trips
CREATE POLICY "Organisators can delete activities for their trips" ON public.activiteiten
FOR DELETE
USING (
  reis_id IN (
    SELECT trips.id FROM trips
    WHERE trips.organisatie_id IN (
      SELECT users.organisatie_id FROM users
      WHERE users.auth_user_id = auth.uid() 
      AND users.role && ARRAY['organisator']::text[]
    )
  )
);

-- Organisators can manage activities for their trips
CREATE POLICY "Organisators can manage activities for their trips" ON public.activiteiten
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM trips t
    JOIN users u ON u.organisatie_id = t.organisatie_id
    WHERE t.id = activiteiten.reis_id
    AND u.auth_user_id = auth.uid()
    AND u.role && ARRAY['organisator']::text[]
    AND u.status = 'active'
  )
);

-- ============================================
-- GUIDES Policies (de policy die de error veroorzaakte)
-- ============================================

-- Admins can manage all guides
CREATE POLICY "Admins can manage all guides" ON public.guides
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
    AND users.status = 'actief'
  )
);

-- Organisators can view their own guides
CREATE POLICY "Organisators can view their own guides" ON public.guides
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['organisator']::text[]
    AND users.status = 'actief'
    AND users.organisatie_id = guides.organisatie_id
  )
);

-- Organisators can view their guides
CREATE POLICY "Organisators can view their guides" ON public.guides
FOR SELECT
USING (
  organisatie_id IN (
    SELECT users.organisatie_id FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['organisator']::text[]
    AND users.status = 'actief'
  )
);

-- Organisators can insert their guides
CREATE POLICY "Organisators can insert their guides" ON public.guides
FOR INSERT
WITH CHECK (
  organisatie_id IN (
    SELECT users.organisatie_id FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['organisator']::text[]
    AND users.status = 'actief'
  )
);

-- Organisators can create guides in their organisation
CREATE POLICY "Organisators can create guides in their organisation" ON public.guides
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['organisator']::text[]
    AND users.status = 'actief'
    AND users.organisatie_id = guides.organisatie_id
  )
);

-- Organisators can update their guides
CREATE POLICY "Organisators can update their guides" ON public.guides
FOR UPDATE
USING (
  organisatie_id IN (
    SELECT users.organisatie_id FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['organisator']::text[]
    AND users.status = 'actief'
  )
);

-- Organisators can update guides in their organisation
CREATE POLICY "Organisators can update guides in their organisation" ON public.guides
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['organisator']::text[]
    AND users.status = 'actief'
    AND users.organisatie_id = guides.organisatie_id
  )
);

-- Organisators can delete their guides
CREATE POLICY "Organisators can delete their guides" ON public.guides
FOR DELETE
USING (
  organisatie_id IN (
    SELECT users.organisatie_id FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['organisator']::text[]
    AND users.status = 'actief'
  )
);

-- Organisators can delete guides in their organisation
CREATE POLICY "Organisators can delete guides in their organisation" ON public.guides
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['organisator']::text[]
    AND users.status = 'actief'
    AND users.organisatie_id = guides.organisatie_id
  )
);

-- ============================================
-- NOTE: Er zijn nog veel meer policies (activiteiten, groups, pilgrims, trips, etc.)
-- Dit script bevat alleen de belangrijkste. 
-- Voor een volledig script moeten alle policies worden aangepast.
-- ============================================

-- Verificatie: Check of policies zijn aangemaakt
SELECT 
    schemaname,
    tablename,
    policyname,
    cmd
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('guides', 'activiteiten')
ORDER BY tablename, policyname;

