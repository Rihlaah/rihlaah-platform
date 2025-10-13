-- Create table for storing unassigned pilgrim reasons
CREATE TABLE IF NOT EXISTS unassigned_pilgrim_reasons (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    pilgrim_id UUID NOT NULL REFERENCES pilgrims(id) ON DELETE CASCADE,
    accommodation_id UUID NOT NULL REFERENCES accommodations(id) ON DELETE CASCADE,
    reason TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES users(id),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add indexes for better performance
CREATE INDEX IF NOT EXISTS idx_unassigned_pilgrim_reasons_pilgrim_id ON unassigned_pilgrim_reasons(pilgrim_id);
CREATE INDEX IF NOT EXISTS idx_unassigned_pilgrim_reasons_accommodation_id ON unassigned_pilgrim_reasons(accommodation_id);
CREATE INDEX IF NOT EXISTS idx_unassigned_pilgrim_reasons_created_at ON unassigned_pilgrim_reasons(created_at);

-- Add RLS policies
ALTER TABLE unassigned_pilgrim_reasons ENABLE ROW LEVEL SECURITY;

-- Policy for organizers to read/write their own data
CREATE POLICY "Organizers can manage unassigned pilgrim reasons for their accommodations" ON unassigned_pilgrim_reasons
    FOR ALL USING (
        accommodation_id IN (
            SELECT a.id FROM accommodations a
            JOIN trips t ON a.trip_id = t.id
            WHERE t.organisator_id = auth.uid()
        )
    );

-- Grant permissions
GRANT ALL ON unassigned_pilgrim_reasons TO authenticated;
GRANT ALL ON unassigned_pilgrim_reasons TO service_role;
