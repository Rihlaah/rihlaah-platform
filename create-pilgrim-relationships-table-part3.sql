-- Part 3: Admin policies and indexes
-- Admin users can view all relationships
CREATE POLICY "Admin users can view all relationships" ON public.pilgrim_relationships
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

-- Admin users can insert relationships for any pilgrim
CREATE POLICY "Admin users can insert relationships for any pilgrim" ON public.pilgrim_relationships
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

-- Admin users can update relationships for any pilgrim
CREATE POLICY "Admin users can update relationships for any pilgrim" ON public.pilgrim_relationships
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

-- Admin users can delete relationships for any pilgrim
CREATE POLICY "Admin users can delete relationships for any pilgrim" ON public.pilgrim_relationships
    FOR DELETE USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin'
        )
    );

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_pilgrim_relationships_pilgrim_id ON public.pilgrim_relationships(pilgrim_id);
CREATE INDEX IF NOT EXISTS idx_pilgrim_relationships_related_pilgrim_id ON public.pilgrim_relationships(related_pilgrim_id);
CREATE INDEX IF NOT EXISTS idx_pilgrim_relationships_trip_id ON public.pilgrim_relationships(trip_id);
CREATE INDEX IF NOT EXISTS idx_pilgrim_relationships_booking_number ON public.pilgrim_relationships(booking_number);

-- Create trigger for updated_at
CREATE TRIGGER update_pilgrim_relationships_updated_at
    BEFORE UPDATE ON public.pilgrim_relationships
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
