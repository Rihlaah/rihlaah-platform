-- ============================================
-- Fase C - Dynamisch Herstel van ALLE RLS Policies met Array Support
-- ============================================
-- ⚠️ BELANGRIJK: Dit script maakt ALLE policies opnieuw aan die role gebruiken
-- Alle role checks zijn aangepast voor array support:
--   users.role = 'admin'  →  users.role && ARRAY['admin']::text[]
--   users.role = 'organisator'  →  users.role && ARRAY['organisator']::text[]
--   users.role = 'guide'  →  users.role && ARRAY['guide']::text[]
--   users.role = 'pilgrim'  →  users.role && ARRAY['pilgrim']::text[]

-- ============================================
-- ACTIVITEITEN Policies
-- ============================================

CREATE POLICY "Admin users can view all activities" ON public.activiteiten
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Admin users can insert activities for any trip" ON public.activiteiten
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Admin users can update activities for any trip" ON public.activiteiten
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Admin users can delete activities for any trip" ON public.activiteiten
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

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
-- GROUP_PILGRIMS Policies
-- ============================================

CREATE POLICY "Admins can do everything with group pilgrim assignments" ON public.group_pilgrims
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Admins can manage all group pilgrims" ON public.group_pilgrims
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Organisators can view group pilgrim assignments" ON public.group_pilgrims
FOR SELECT
USING (
  group_id IN (
    SELECT g.id FROM groups g
    JOIN trips t ON g.trip_id = t.id
    WHERE t.organisatie_id IN (
      SELECT users.organisatie_id FROM users
      WHERE users.auth_user_id = auth.uid() 
      AND users.role && ARRAY['organisator']::text[]
    )
  )
);

CREATE POLICY "Organisators can view group pilgrims for their trips" ON public.group_pilgrims
FOR SELECT
USING (
  group_id IN (
    SELECT groups.id FROM groups
    WHERE groups.trip_id IN (
      SELECT trips.id FROM trips
      WHERE trips.organisatie_id IN (
        SELECT users.organisatie_id FROM users
        WHERE users.auth_user_id = auth.uid() 
        AND users.role && ARRAY['organisator']::text[]
      )
    )
  )
);

CREATE POLICY "Organisators can create group pilgrim assignments" ON public.group_pilgrims
FOR INSERT
WITH CHECK (
  group_id IN (
    SELECT g.id FROM groups g
    JOIN trips t ON g.trip_id = t.id
    WHERE t.organisatie_id IN (
      SELECT users.organisatie_id FROM users
      WHERE users.auth_user_id = auth.uid() 
      AND users.role && ARRAY['organisator']::text[]
    )
  )
);

CREATE POLICY "Organisators can update group pilgrim assignments" ON public.group_pilgrims
FOR UPDATE
USING (
  group_id IN (
    SELECT g.id FROM groups g
    JOIN trips t ON g.trip_id = t.id
    WHERE t.organisatie_id IN (
      SELECT users.organisatie_id FROM users
      WHERE users.auth_user_id = auth.uid() 
      AND users.role && ARRAY['organisator']::text[]
    )
  )
);

CREATE POLICY "Organisators can delete group pilgrim assignments" ON public.group_pilgrims
FOR DELETE
USING (
  group_id IN (
    SELECT g.id FROM groups g
    JOIN trips t ON g.trip_id = t.id
    WHERE t.organisatie_id IN (
      SELECT users.organisatie_id FROM users
      WHERE users.auth_user_id = auth.uid() 
      AND users.role && ARRAY['organisator']::text[]
    )
  )
);

-- ============================================
-- GROUPS Policies
-- ============================================

CREATE POLICY "Admins can do everything with groups" ON public.groups
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Admins can manage all groups" ON public.groups
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Organisators can view groups for their trips" ON public.groups
FOR SELECT
USING (
  trip_id IN (
    SELECT t.id FROM trips t
    WHERE t.organisatie_id IN (
      SELECT users.organisatie_id FROM users
      WHERE users.auth_user_id = auth.uid() 
      AND users.role && ARRAY['organisator']::text[]
    )
  )
);

CREATE POLICY "Organisators can create groups for their trips" ON public.groups
FOR INSERT
WITH CHECK (
  trip_id IN (
    SELECT t.id FROM trips t
    WHERE t.organisatie_id IN (
      SELECT users.organisatie_id FROM users
      WHERE users.auth_user_id = auth.uid() 
      AND users.role && ARRAY['organisator']::text[]
    )
  )
);

CREATE POLICY "Organisators can update groups for their trips" ON public.groups
FOR UPDATE
USING (
  trip_id IN (
    SELECT t.id FROM trips t
    WHERE t.organisatie_id IN (
      SELECT users.organisatie_id FROM users
      WHERE users.auth_user_id = auth.uid() 
      AND users.role && ARRAY['organisator']::text[]
    )
  )
);

CREATE POLICY "Organisators can delete groups for their trips" ON public.groups
FOR DELETE
USING (
  trip_id IN (
    SELECT t.id FROM trips t
    WHERE t.organisatie_id IN (
      SELECT users.organisatie_id FROM users
      WHERE users.auth_user_id = auth.uid() 
      AND users.role && ARRAY['organisator']::text[]
    )
  )
);

-- ============================================
-- GUIDE_DOCUMENTS Policies
-- ============================================

CREATE POLICY "Admins can manage all guide documents table" ON public.guide_documents
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM users u
    WHERE u.id = auth.uid() 
    AND u.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Organisators can view guide documents" ON public.guide_documents
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM guides g
    JOIN users u ON u.organisatie_id = g.organisatie_id
    WHERE u.auth_user_id = auth.uid()
    AND u.role && ARRAY['organisator']::text[]
    AND u.status = 'actief'
    AND g.id = guide_documents.guide_id
  )
);

CREATE POLICY "Organisators can view guide documents table" ON public.guide_documents
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM guides g
    JOIN organisaties o ON g.organisatie_id = o.id
    JOIN users u ON u.organisatie_id = o.id
    WHERE u.id = auth.uid()
    AND u.role && ARRAY['organisator']::text[]
    AND g.id = guide_documents.guide_id
  )
);

CREATE POLICY "Organisators can insert guide documents table" ON public.guide_documents
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM guides g
    JOIN organisaties o ON g.organisatie_id = o.id
    JOIN users u ON u.organisatie_id = o.id
    WHERE u.id = auth.uid()
    AND u.role && ARRAY['organisator']::text[]
    AND g.id = guide_documents.guide_id
  )
);

CREATE POLICY "Organisators can update guide documents table" ON public.guide_documents
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM guides g
    JOIN organisaties o ON g.organisatie_id = o.id
    JOIN users u ON u.organisatie_id = o.id
    WHERE u.id = auth.uid()
    AND u.role && ARRAY['organisator']::text[]
    AND g.id = guide_documents.guide_id
  )
);

CREATE POLICY "Organisators can delete guide documents table" ON public.guide_documents
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM guides g
    JOIN organisaties o ON g.organisatie_id = o.id
    JOIN users u ON u.organisatie_id = o.id
    WHERE u.id = auth.uid()
    AND u.role && ARRAY['organisator']::text[]
    AND g.id = guide_documents.guide_id
  )
);

CREATE POLICY "Organisators can manage guide documents" ON public.guide_documents
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM guides g
    JOIN users u ON u.organisatie_id = g.organisatie_id
    WHERE u.auth_user_id = auth.uid()
    AND u.role && ARRAY['organisator']::text[]
    AND u.status = 'actief'
    AND g.id = guide_documents.guide_id
  )
);

-- ============================================
-- GUIDE_TRAVELS Policies
-- ============================================

CREATE POLICY "Organisators can view guide travels" ON public.guide_travels
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM guides g
    JOIN users u ON u.organisatie_id = g.organisatie_id
    WHERE u.auth_user_id = auth.uid()
    AND u.role && ARRAY['organisator']::text[]
    AND u.status = 'actief'
    AND g.id = guide_travels.guide_id
  )
);

CREATE POLICY "Organisators can manage guide travels" ON public.guide_travels
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM guides g
    JOIN users u ON u.organisatie_id = g.organisatie_id
    WHERE u.auth_user_id = auth.uid()
    AND u.role && ARRAY['organisator']::text[]
    AND u.status = 'actief'
    AND g.id = guide_travels.guide_id
  )
);

-- ============================================
-- GUIDES Policies (de policy die de error veroorzaakte)
-- ============================================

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
-- ORGANISATIES Policies
-- ============================================

CREATE POLICY "Admins can view all organisaties" ON public.organisaties
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Admins can insert organisaties" ON public.organisaties
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Admins can update organisaties" ON public.organisaties
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Admins can delete organisaties" ON public.organisaties
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Organisators can view their own organisation" ON public.organisaties
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['organisator']::text[]
    AND users.organisatie_id = organisaties.id
  )
);

CREATE POLICY "Organisators can update their own organisation" ON public.organisaties
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['organisator']::text[]
    AND users.organisatie_id = organisaties.id
  )
);

-- ============================================
-- ORGANIZATION_SUBSCRIPTIONS Policies
-- ============================================

CREATE POLICY "Users can view organization subscriptions" ON public.organization_subscriptions
FOR SELECT
USING (
  (
    EXISTS (
      SELECT 1 FROM users
      WHERE users.auth_user_id = auth.uid() 
      AND users.role && ARRAY['admin']::text[]
      AND users.status = 'actief'
    )
  ) OR (
    EXISTS (
      SELECT 1 FROM users
      WHERE users.auth_user_id = auth.uid() 
      AND users.organisatie_id = organization_subscriptions.organisatie_id
      AND users.status = 'actief'
    )
  )
);

CREATE POLICY "Admins can manage organization subscriptions" ON public.organization_subscriptions
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
    AND users.status = 'actief'
  )
);

-- ============================================
-- PILGRIM_NOTES Policies
-- ============================================

CREATE POLICY "Admin users can view all notes" ON public.pilgrim_notes
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Admin users can insert notes for any pilgrim" ON public.pilgrim_notes
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Admin users can update notes for any pilgrim" ON public.pilgrim_notes
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Admin users can delete notes for any pilgrim" ON public.pilgrim_notes
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Organisators can view notes for their pilgrims" ON public.pilgrim_notes
FOR SELECT
USING (
  pilgrim_id IN (
    SELECT pilgrims.id FROM pilgrims
    WHERE pilgrims.organisatie_id IN (
      SELECT users.organisatie_id FROM users
      WHERE users.auth_user_id = auth.uid() 
      AND users.role && ARRAY['organisator']::text[]
    )
  )
);

CREATE POLICY "Organisators can insert notes for their pilgrims" ON public.pilgrim_notes
FOR INSERT
WITH CHECK (
  pilgrim_id IN (
    SELECT pilgrims.id FROM pilgrims
    WHERE pilgrims.organisatie_id IN (
      SELECT users.organisatie_id FROM users
      WHERE users.auth_user_id = auth.uid() 
      AND users.role && ARRAY['organisator']::text[]
    )
  )
);

CREATE POLICY "Organisators can update notes for their pilgrims" ON public.pilgrim_notes
FOR UPDATE
USING (
  pilgrim_id IN (
    SELECT pilgrims.id FROM pilgrims
    WHERE pilgrims.organisatie_id IN (
      SELECT users.organisatie_id FROM users
      WHERE users.auth_user_id = auth.uid() 
      AND users.role && ARRAY['organisator']::text[]
    )
  )
);

CREATE POLICY "Organisators can delete notes for their pilgrims" ON public.pilgrim_notes
FOR DELETE
USING (
  pilgrim_id IN (
    SELECT pilgrims.id FROM pilgrims
    WHERE pilgrims.organisatie_id IN (
      SELECT users.organisatie_id FROM users
      WHERE users.auth_user_id = auth.uid() 
      AND users.role && ARRAY['organisator']::text[]
    )
  )
);

-- ============================================
-- PILGRIM_RELATIONSHIPS Policies
-- ============================================

CREATE POLICY "Admin users can view all relationships" ON public.pilgrim_relationships
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Admin users can insert relationships for any pilgrim" ON public.pilgrim_relationships
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Admin users can update relationships for any pilgrim" ON public.pilgrim_relationships
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Admin users can delete relationships for any pilgrim" ON public.pilgrim_relationships
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Organisators can view relationships for their pilgrims" ON public.pilgrim_relationships
FOR SELECT
USING (
  pilgrim_id IN (
    SELECT pilgrims.id FROM pilgrims
    WHERE pilgrims.organisatie_id IN (
      SELECT users.organisatie_id FROM users
      WHERE users.auth_user_id = auth.uid() 
      AND users.role && ARRAY['organisator']::text[]
    )
  )
);

CREATE POLICY "Organisators can insert relationships for their pilgrims" ON public.pilgrim_relationships
FOR INSERT
WITH CHECK (
  pilgrim_id IN (
    SELECT pilgrims.id FROM pilgrims
    WHERE pilgrims.organisatie_id IN (
      SELECT users.organisatie_id FROM users
      WHERE users.auth_user_id = auth.uid() 
      AND users.role && ARRAY['organisator']::text[]
    )
  )
);

CREATE POLICY "Organisators can update relationships for their pilgrims" ON public.pilgrim_relationships
FOR UPDATE
USING (
  pilgrim_id IN (
    SELECT pilgrims.id FROM pilgrims
    WHERE pilgrims.organisatie_id IN (
      SELECT users.organisatie_id FROM users
      WHERE users.auth_user_id = auth.uid() 
      AND users.role && ARRAY['organisator']::text[]
    )
  )
);

CREATE POLICY "Organisators can delete relationships for their pilgrims" ON public.pilgrim_relationships
FOR DELETE
USING (
  pilgrim_id IN (
    SELECT pilgrims.id FROM pilgrims
    WHERE pilgrims.organisatie_id IN (
      SELECT users.organisatie_id FROM users
      WHERE users.auth_user_id = auth.uid() 
      AND users.role && ARRAY['organisator']::text[]
    )
  )
);

-- ============================================
-- PILGRIMS Policies
-- ============================================

CREATE POLICY "Admins can manage all pilgrims" ON public.pilgrims
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
    AND users.status = 'active'
  )
);

CREATE POLICY "Organisators can view their organisation's pilgrims" ON public.pilgrims
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['organisator']::text[]
    AND users.organisatie_id = pilgrims.organisatie_id
  )
);

CREATE POLICY "Organisators can create pilgrims for their organisation" ON public.pilgrims
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['organisator']::text[]
    AND users.organisatie_id = pilgrims.organisatie_id
  )
);

CREATE POLICY "Organisators can update their organisation's pilgrims" ON public.pilgrims
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['organisator']::text[]
    AND users.organisatie_id = pilgrims.organisatie_id
  )
);

CREATE POLICY "Organisators can delete their organisation's pilgrims" ON public.pilgrims
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['organisator']::text[]
    AND users.organisatie_id = pilgrims.organisatie_id
  )
);

CREATE POLICY "Organisators can manage pilgrims in their organization" ON public.pilgrims
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM users u
    WHERE u.auth_user_id = auth.uid() 
    AND u.role && ARRAY['organisator']::text[]
    AND u.status = 'active'
    AND u.organisatie_id = pilgrims.organisatie_id
  )
);

-- ============================================
-- ROOM_ASSIGNMENTS Policies
-- ============================================

CREATE POLICY "Admins can view all room assignments" ON public.room_assignments
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM users u
    WHERE u.auth_user_id = auth.uid() 
    AND u.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Admins can manage all room assignments" ON public.room_assignments
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM users u
    WHERE u.auth_user_id = auth.uid() 
    AND u.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Organisators can view room assignments for their trips" ON public.room_assignments
FOR SELECT
USING (
  room_availability_id IN (
    SELECT ra.id FROM room_availability ra
    JOIN trip_accommodations ta ON ra.accommodation_id = ta.id
    JOIN trips t ON ta.trip_id = t.id
    JOIN users u ON t.organisatie_id = u.organisatie_id
    WHERE u.auth_user_id = auth.uid()
    AND u.role && ARRAY['organisator']::text[]
  )
);

CREATE POLICY "Organisators can insert room assignments for their trips" ON public.room_assignments
FOR INSERT
WITH CHECK (
  room_availability_id IN (
    SELECT ra.id FROM room_availability ra
    JOIN trip_accommodations ta ON ra.accommodation_id = ta.id
    JOIN trips t ON ta.trip_id = t.id
    JOIN users u ON t.organisatie_id = u.organisatie_id
    WHERE u.auth_user_id = auth.uid()
    AND u.role && ARRAY['organisator']::text[]
  )
);

CREATE POLICY "Organisators can update room assignments for their trips" ON public.room_assignments
FOR UPDATE
USING (
  room_availability_id IN (
    SELECT ra.id FROM room_availability ra
    JOIN trip_accommodations ta ON ra.accommodation_id = ta.id
    JOIN trips t ON ta.trip_id = t.id
    JOIN users u ON t.organisatie_id = u.organisatie_id
    WHERE u.auth_user_id = auth.uid()
    AND u.role && ARRAY['organisator']::text[]
  )
);

CREATE POLICY "Organisators can delete room assignments for their trips" ON public.room_assignments
FOR DELETE
USING (
  room_availability_id IN (
    SELECT ra.id FROM room_availability ra
    JOIN trip_accommodations ta ON ra.accommodation_id = ta.id
    JOIN trips t ON ta.trip_id = t.id
    JOIN users u ON t.organisatie_id = u.organisatie_id
    WHERE u.auth_user_id = auth.uid()
    AND u.role && ARRAY['organisator']::text[]
  )
);

-- ============================================
-- ROOM_AVAILABILITY Policies
-- ============================================

CREATE POLICY "Admins can view all room availability" ON public.room_availability
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM users u
    WHERE u.auth_user_id = auth.uid() 
    AND u.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Admins can manage all room availability" ON public.room_availability
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM users u
    WHERE u.auth_user_id = auth.uid() 
    AND u.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Organisators can view room availability for their trips" ON public.room_availability
FOR SELECT
USING (
  accommodation_id IN (
    SELECT ta.id FROM trip_accommodations ta
    JOIN trips t ON ta.trip_id = t.id
    JOIN users u ON t.organisatie_id = u.organisatie_id
    WHERE u.auth_user_id = auth.uid()
    AND u.role && ARRAY['organisator']::text[]
  )
);

CREATE POLICY "Organisators can insert room availability for their trips" ON public.room_availability
FOR INSERT
WITH CHECK (
  accommodation_id IN (
    SELECT ta.id FROM trip_accommodations ta
    JOIN trips t ON ta.trip_id = t.id
    JOIN users u ON t.organisatie_id = u.organisatie_id
    WHERE u.auth_user_id = auth.uid()
    AND u.role && ARRAY['organisator']::text[]
  )
);

CREATE POLICY "Organisators can update room availability for their trips" ON public.room_availability
FOR UPDATE
USING (
  accommodation_id IN (
    SELECT ta.id FROM trip_accommodations ta
    JOIN trips t ON ta.trip_id = t.id
    JOIN users u ON t.organisatie_id = u.organisatie_id
    WHERE u.auth_user_id = auth.uid()
    AND u.role && ARRAY['organisator']::text[]
  )
);

CREATE POLICY "Organisators can delete room availability for their trips" ON public.room_availability
FOR DELETE
USING (
  accommodation_id IN (
    SELECT ta.id FROM trip_accommodations ta
    JOIN trips t ON ta.trip_id = t.id
    JOIN users u ON t.organisatie_id = u.organisatie_id
    WHERE u.auth_user_id = auth.uid()
    AND u.role && ARRAY['organisator']::text[]
  )
);

-- ============================================
-- ROOM_TYPE_COUNTS Policies
-- ============================================

CREATE POLICY "Admins can view all room type counts" ON public.room_type_counts
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM users u
    WHERE u.auth_user_id = auth.uid() 
    AND u.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Admins can manage all room type counts" ON public.room_type_counts
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM users u
    WHERE u.auth_user_id = auth.uid() 
    AND u.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Organisators can view room type counts for their trips" ON public.room_type_counts
FOR SELECT
USING (
  accommodation_id IN (
    SELECT ta.id FROM trip_accommodations ta
    JOIN trips t ON ta.trip_id = t.id
    JOIN users u ON t.organisatie_id = u.organisatie_id
    WHERE u.auth_user_id = auth.uid()
    AND u.role && ARRAY['organisator']::text[]
  )
);

CREATE POLICY "Organisators can insert room type counts for their trips" ON public.room_type_counts
FOR INSERT
WITH CHECK (
  accommodation_id IN (
    SELECT ta.id FROM trip_accommodations ta
    JOIN trips t ON ta.trip_id = t.id
    JOIN users u ON t.organisatie_id = u.organisatie_id
    WHERE u.auth_user_id = auth.uid()
    AND u.role && ARRAY['organisator']::text[]
  )
);

CREATE POLICY "Organisators can update room type counts for their trips" ON public.room_type_counts
FOR UPDATE
USING (
  accommodation_id IN (
    SELECT ta.id FROM trip_accommodations ta
    JOIN trips t ON ta.trip_id = t.id
    JOIN users u ON t.organisatie_id = u.organisatie_id
    WHERE u.auth_user_id = auth.uid()
    AND u.role && ARRAY['organisator']::text[]
  )
);

CREATE POLICY "Organisators can delete room type counts for their trips" ON public.room_type_counts
FOR DELETE
USING (
  accommodation_id IN (
    SELECT ta.id FROM trip_accommodations ta
    JOIN trips t ON ta.trip_id = t.id
    JOIN users u ON t.organisatie_id = u.organisatie_id
    WHERE u.auth_user_id = auth.uid()
    AND u.role && ARRAY['organisator']::text[]
  )
);

-- ============================================
-- SUBSCRIPTION_PLANS Policies
-- ============================================

CREATE POLICY "Admins can manage subscription plans" ON public.subscription_plans
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
    AND users.status = 'actief'
  )
);

-- ============================================
-- TRIP_ACCOMMODATIONS Policies
-- ============================================

CREATE POLICY "Organisators can view their organisation's trip accommodations" ON public.trip_accommodations
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM trips
    JOIN users ON users.organisatie_id = trips.organisatie_id
    WHERE trips.id = trip_accommodations.trip_id
    AND users.auth_user_id = auth.uid()
    AND users.role && ARRAY['organisator']::text[]
  )
);

CREATE POLICY "Organisators can create accommodations for their organisation's" ON public.trip_accommodations
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM trips
    JOIN users ON users.organisatie_id = trips.organisatie_id
    WHERE trips.id = trip_accommodations.trip_id
    AND users.auth_user_id = auth.uid()
    AND users.role && ARRAY['organisator']::text[]
  )
);

CREATE POLICY "Organisators can update accommodations for their organisation's" ON public.trip_accommodations
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM trips
    JOIN users ON users.organisatie_id = trips.organisatie_id
    WHERE trips.id = trip_accommodations.trip_id
    AND users.auth_user_id = auth.uid()
    AND users.role && ARRAY['organisator']::text[]
  )
);

CREATE POLICY "Organisators can delete accommodations for their organisation's" ON public.trip_accommodations
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM trips
    JOIN users ON users.organisatie_id = trips.organisatie_id
    WHERE trips.id = trip_accommodations.trip_id
    AND users.auth_user_id = auth.uid()
    AND users.role && ARRAY['organisator']::text[]
  )
);

-- ============================================
-- TRIP_FLIGHTS Policies
-- ============================================

CREATE POLICY "Organisators can view their organisation's trip flights" ON public.trip_flights
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM trips
    JOIN users ON users.organisatie_id = trips.organisatie_id
    WHERE trips.id = trip_flights.trip_id
    AND users.auth_user_id = auth.uid()
    AND users.role && ARRAY['organisator']::text[]
  )
);

CREATE POLICY "Organisators can create flights for their organisation's trips" ON public.trip_flights
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM trips
    JOIN users ON users.organisatie_id = trips.organisatie_id
    WHERE trips.id = trip_flights.trip_id
    AND users.auth_user_id = auth.uid()
    AND users.role && ARRAY['organisator']::text[]
  )
);

CREATE POLICY "Organisators can update flights for their organisation's trips" ON public.trip_flights
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM trips
    JOIN users ON users.organisatie_id = trips.organisatie_id
    WHERE trips.id = trip_flights.trip_id
    AND users.auth_user_id = auth.uid()
    AND users.role && ARRAY['organisator']::text[]
  )
);

CREATE POLICY "Organisators can delete flights for their organisation's trips" ON public.trip_flights
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM trips
    JOIN users ON users.organisatie_id = trips.organisatie_id
    WHERE trips.id = trip_flights.trip_id
    AND users.auth_user_id = auth.uid()
    AND users.role && ARRAY['organisator']::text[]
  )
);

-- ============================================
-- TRIP_SETTINGS Policies
-- ============================================

CREATE POLICY "Admins can manage all trip settings" ON public.trip_settings
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Organisators can view their trip settings" ON public.trip_settings
FOR SELECT
USING (
  organisatie_id IN (
    SELECT users.organisatie_id FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['organisator']::text[]
  )
);

CREATE POLICY "Organisators can create trip settings for their organization" ON public.trip_settings
FOR INSERT
WITH CHECK (
  organisatie_id IN (
    SELECT users.organisatie_id FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['organisator']::text[]
  )
);

CREATE POLICY "Organisators can update their trip settings" ON public.trip_settings
FOR UPDATE
USING (
  organisatie_id IN (
    SELECT users.organisatie_id FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['organisator']::text[]
  )
);

-- ============================================
-- TRIP_TRANSPORT Policies
-- ============================================

CREATE POLICY "Organisators can view their organisation's trip transport" ON public.trip_transport
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM trips
    JOIN users ON users.organisatie_id = trips.organisatie_id
    WHERE trips.id = trip_transport.trip_id
    AND users.auth_user_id = auth.uid()
    AND users.role && ARRAY['organisator']::text[]
  )
);

CREATE POLICY "Organisators can create transport for their organisation's trip" ON public.trip_transport
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM trips
    JOIN users ON users.organisatie_id = trips.organisatie_id
    WHERE trips.id = trip_transport.trip_id
    AND users.auth_user_id = auth.uid()
    AND users.role && ARRAY['organisator']::text[]
  )
);

CREATE POLICY "Organisators can update transport for their organisation's trip" ON public.trip_transport
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM trips
    JOIN users ON users.organisatie_id = trips.organisatie_id
    WHERE trips.id = trip_transport.trip_id
    AND users.auth_user_id = auth.uid()
    AND users.role && ARRAY['organisator']::text[]
  )
);

CREATE POLICY "Organisators can delete transport for their organisation's trip" ON public.trip_transport
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM trips
    JOIN users ON users.organisatie_id = trips.organisatie_id
    WHERE trips.id = trip_transport.trip_id
    AND users.auth_user_id = auth.uid()
    AND users.role && ARRAY['organisator']::text[]
  )
);

-- ============================================
-- TRIPS Policies
-- ============================================

CREATE POLICY "Admins can manage all trips" ON public.trips
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['admin']::text[]
    AND users.status = 'active'
  )
);

CREATE POLICY "Organisators can view their organisation's trips" ON public.trips
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.organisatie_id = trips.organisatie_id
    AND users.role && ARRAY['organisator']::text[]
  )
);

CREATE POLICY "Organisators can manage their organization trips" ON public.trips
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.role && ARRAY['organisator']::text[]
    AND users.status = 'active'
    AND users.organisatie_id = trips.organisatie_id
  )
);

CREATE POLICY "Organisators can update their organisation's trips" ON public.trips
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.organisatie_id = trips.organisatie_id
    AND users.role && ARRAY['organisator']::text[]
  )
);

CREATE POLICY "Organisators can delete their organisation's trips" ON public.trips
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.auth_user_id = auth.uid() 
    AND users.organisatie_id = trips.organisatie_id
    AND users.role && ARRAY['organisator']::text[]
  )
);

-- ============================================
-- UNASSIGNED_PILGRIM_REASONS Policies
-- ============================================

CREATE POLICY "Admins can manage all unassigned pilgrim reasons" ON public.unassigned_pilgrim_reasons
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM users u
    WHERE u.id = auth.uid() 
    AND u.role && ARRAY['admin']::text[]
  )
);

CREATE POLICY "Organizers can manage unassigned pilgrim reasons for their acco" ON public.unassigned_pilgrim_reasons
FOR ALL
USING (
  accommodation_id IN (
    SELECT ta.id FROM trip_accommodations ta
    JOIN trips t ON ta.trip_id = t.id
    JOIN users u ON t.organisatie_id = u.organisatie_id
    WHERE u.id = auth.uid()
    AND u.role && ARRAY['organisator']::text[]
  )
);

-- ============================================
-- Verificatie: Check of policies zijn aangemaakt
-- ============================================
SELECT 
    schemaname,
    tablename,
    policyname,
    cmd
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN (
    'activiteiten', 'group_pilgrims', 'groups', 'guide_documents', 
    'guide_travels', 'guides', 'organisaties', 'organization_subscriptions',
    'pilgrim_notes', 'pilgrim_relationships', 'pilgrims', 'room_assignments',
    'room_availability', 'room_type_counts', 'subscription_plans',
    'trip_accommodations', 'trip_flights', 'trip_settings', 'trip_transport',
    'trips', 'unassigned_pilgrim_reasons'
  )
ORDER BY tablename, policyname;

