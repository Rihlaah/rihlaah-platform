import { pilgrimService } from '@/lib/database';

interface PilgrimUpdateInput {
  [key: string]: unknown;
  email?: string;
  auth_user_id?: unknown;
}

export async function updatePilgrim(pilgrimId: string, body: PilgrimUpdateInput): Promise<unknown> {
  const { email: _email, auth_user_id: _authUserId, ...updateData } = body;
  return pilgrimService.update(pilgrimId, updateData);
}
