import { pilgrimService } from '@/lib/database';

interface PilgrimUpdateInput {
  [key: string]: unknown;
  email?: string;
}

export async function updatePilgrim(pilgrimId: string, body: PilgrimUpdateInput): Promise<unknown> {
  const { email: _email, ...updateData } = body;
  return pilgrimService.update(pilgrimId, updateData);
}
