/** Card #853: the `trips` table of a trip whose organizer enters the number of rooms. */
export const fixedRoomsTrips = {
  select: () => ({
    eq: () => ({
      maybeSingle: () => Promise.resolve({ data: { room_count_mode: 'fixed' }, error: null }),
    }),
  }),
};
