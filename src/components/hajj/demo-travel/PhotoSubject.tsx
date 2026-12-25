'use client';

// Whose photo a slot makes: the reader's own, or that of a fellow traveller.

import { createContext, useContext } from 'react';

/** True around the photos of a fellow traveller; without it the photo tool speaks to the reader. */
export const TravellerPhoto = createContext(false);

export const useIsTravellerPhoto = () => useContext(TravellerPhoto);
