/**
 * The guides placed in one room (card #680), embedded through the table's own foreign keys:
 * room_guide_assignments.room_availability_id and room_guide_assignments.guide_id. Never embed the
 * guides many-to-many (guides!room_guide_assignments): the table is a junction between
 * room_availability and guides, so PostgREST answers 300 (PGRST201) when the path is ambiguous.
 */
export const ROOM_GUIDE_ASSIGNMENTS_EMBED =
  'guide_assignments:room_guide_assignments(id, guide_id, assigned_at, guide:guides(id, first_name, last_name, gender))';
