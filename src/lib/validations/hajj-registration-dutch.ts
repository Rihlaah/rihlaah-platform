import { dutchText } from '@/lib/i18n/dutch-text';

import { createHajjRegistrationSchema } from './hajj-registration.schema';

// Card #703: the Dutch messages of the public Hajj registration, for the server code that answers
// without a visitor language and for the tests that compare with the Dutch text. Not for a browser
// bundle: it would carry every Dutch catalog; a screen passes the translator of its language.

export const DUTCH_VALIDATION = dutchText('hajj.public.validation');

export const hajjRegistrationSchema = createHajjRegistrationSchema(DUTCH_VALIDATION);
