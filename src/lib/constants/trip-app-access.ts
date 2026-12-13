// Card #701: one trip setting ends the app access of its pilgrims and guides
// (trips.auto_deactivate_pilgrims_days_after_trip). The nightly jobs in
// rihlaah-backend apply it; a person with another current or upcoming trip
// keeps access.
export const APP_ACCESS_LABEL = 'App-toegang stopt (dagen na reis)';

export const APP_ACCESS_HINT =
  'Pelgrims en gidsen van deze reis kunnen zoveel dagen na de terugkeer niet meer inloggen in de app, tenzij ze nog een andere lopende of komende reis hebben.';
