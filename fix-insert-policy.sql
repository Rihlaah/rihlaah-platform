-- Fix the INSERT policy that's missing WITH CHECK clause

-- Drop the problematic INSERT policy
DROP POLICY IF EXISTS "Allow authenticated users to insert users" ON public.users;

-- Recreate it with proper WITH CHECK clause
CREATE POLICY "Allow authenticated users to insert users" ON public.users
FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- Verify the policy is now correct
SELECT policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies 
WHERE tablename = 'users' AND cmd = 'INSERT';
